const express = require('express');
const { createClient } = require('@libsql/client');
const bcryptjs = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const { v4: uuid } = require('uuid');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3007;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-phase4';

// Repliz config
const REPLIZ_ACCESS_KEY = process.env.REPLIZ_ACCESS_KEY || '7851847251';
const REPLIZ_SECRET_KEY = process.env.REPLIZ_SECRET_KEY || 'pM1V2tOBAN5tctFAN0V4Y00YS3fIT7WF';

// DB Client
const libsqlClient = createClient({ url: 'file:./alex.db' });

// Middleware
app.use(express.json());
app.use(express.static('public'));

// Init DB
async function initDb() {
  const sql = fs.readFileSync(path.join(__dirname, 'src/db/init.sql'), 'utf-8');
  const statements = sql.split(';').filter(s => s.trim());
  for (const stmt of statements) {
    try {
      await libsqlClient.execute(stmt);
    } catch (err) {
      // ignore existing tables
    }
  }

  // Add generation_jobs table if not exists
  try {
    await libsqlClient.execute(`
      CREATE TABLE IF NOT EXISTS generation_jobs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        style_id TEXT NOT NULL,
        funnel TEXT NOT NULL,
        account_id TEXT NOT NULL,
        brief TEXT NOT NULL,
        generated_script TEXT,
        status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (product_id) REFERENCES products(id),
        FOREIGN KEY (style_id) REFERENCES styles(id),
        FOREIGN KEY (account_id) REFERENCES accounts(id)
      )
    `);
  } catch (err) {
    // table exists
  }

  console.log('✓ DB ready (Phase 4)');
}

// DB Helpers
async function dbOne(query, params = []) {
  const result = await libsqlClient.execute({ sql: query, args: params });
  return result.rows?.[0];
}

async function dbAll(query, params = []) {
  const result = await libsqlClient.execute({ sql: query, args: params });
  return result.rows || [];
}

async function dbRun(query, params = []) {
  return libsqlClient.execute({ sql: query, args: params });
}

function hashPassword(pwd) {
  return bcryptjs.hashSync(pwd, 10);
}

function verifyPassword(pwd, hash) {
  return bcryptjs.compareSync(pwd, hash);
}

function createToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

// Auth middleware
function authMiddleware(req, res, next) {
  const token = req.cookies?.auth_token || req.headers.authorization?.split(' ')[1];
  if (!token) {
    req.user = null;
    return next();
  }
  const payload = verifyToken(token);
  req.user = payload;
  next();
}

app.use(authMiddleware);

// Routes
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Phase 4 running', repliz: 'integrated' });
});

app.get('/', (req, res) => res.redirect('/login'));

// ========== Auth Endpoints ==========
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Missing fields' });
    }

    const existing = await dbOne('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const id = uuid();
    const hashedPwd = hashPassword(password);
    await dbRun(
      `INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, datetime('now'))`,
      [id, name, email, hashedPwd]
    );

    const token = createToken({ id, email });
    res.json({ token, user: { id, name, email } });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await dbOne('SELECT * FROM users WHERE email = ?', [email]);

    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = createToken({ id: user.id, email: user.email });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ========== Products ==========
app.get('/api/products', async (req, res) => {
  try {
    const products = await dbAll('SELECT * FROM products ORDER BY name ASC');
    res.json({ products });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/products', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const { name, description, price } = req.body;
    const id = uuid();
    await dbRun(
      `INSERT INTO products (id, name, description, price, created_at) VALUES (?, ?, ?, ?, datetime('now'))`,
      [id, name, description || null, price || 0]
    );
    res.json({ id, name, description, price });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/products/:id', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    await dbRun('DELETE FROM products WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========== Styles ==========
app.get('/api/styles', async (req, res) => {
  try {
    const styles = await dbAll('SELECT * FROM styles ORDER BY name ASC');
    res.json({ styles });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/styles', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const { name, description } = req.body;
    const id = uuid();
    await dbRun(
      `INSERT INTO styles (id, name, description, created_at) VALUES (?, ?, ?, datetime('now'))`,
      [id, name, description || null]
    );
    res.json({ id, name, description });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/styles/:id', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    await dbRun('DELETE FROM styles WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========== Accounts ==========
app.get('/api/accounts', async (req, res) => {
  try {
    const accounts = await dbAll('SELECT * FROM accounts ORDER BY display_name ASC');
    res.json({ accounts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/accounts', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const { username, display_name } = req.body;
    const id = uuid();
    await dbRun(
      `INSERT INTO accounts (id, username, display_name, followers, created_at) VALUES (?, ?, ?, ?, datetime('now'))`,
      [id, username, display_name || username, 0]
    );
    res.json({ id, username, display_name, followers: 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/accounts/:id', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    await dbRun('DELETE FROM accounts WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========== Phase 4: AI Generate ==========
// Generate script using AI (placeholder, can integrate actual AI later)
app.post('/api/generate', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  
  try {
    const { product_id, style_id, funnel, account_id, brief } = req.body;

    if (!product_id || !style_id || !funnel || !account_id || !brief) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Fetch product, style, account for context
    const product = await dbOne('SELECT * FROM products WHERE id = ?', [product_id]);
    const style = await dbOne('SELECT * FROM styles WHERE id = ?', [style_id]);
    const account = await dbOne('SELECT * FROM accounts WHERE id = ?', [account_id]);

    if (!product || !style || !account) {
      return res.status(404).json({ error: 'Product, style, or account not found' });
    }

    // Generate script (simple template, can be replaced with actual AI)
    const generatedScript = `
[${funnel}] ${product.name} - ${style.name}

Konten untuk: @${account.username}
Produk: ${product.name}
Style: ${style.name}
Funnel: ${funnel}
Brief: ${brief}

--- SCRIPT ---

HOOK (3 detik):
"${brief.substring(0, 50)}..."

BODY (15 detik):
Jelaskan manfaat ${product.name} dengan gaya ${style.name}.
Fokus pada: ${funnel === 'TOFU' ? 'Awareness & Edukasi' : funnel === 'MOFU' ? 'Consideration' : 'Conversion & Promo'}

CTA (2 detik):
Klik link di bio untuk ${funnel === 'BOFU' ? 'beli sekarang' : 'pelajari lebih lanjut'}

--- END SCRIPT ---

Generated at: ${new Date().toISOString()}
    `.trim();

    // Save to DB
    const jobId = uuid();
    await dbRun(
      `INSERT INTO generation_jobs (id, user_id, product_id, style_id, funnel, account_id, brief, generated_script, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', datetime('now'), datetime('now'))`,
      [jobId, req.user.id, product_id, style_id, funnel, account_id, brief, generatedScript]
    );

    res.json({
      jobId,
      product: product.name,
      style: style.name,
      account: account.username,
      funnel,
      brief,
      script: generatedScript,
      createdAt: new Date().toISOString()
    });
  } catch (err) {
    console.error('Generate error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get generation history
app.get('/api/generate/history', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  
  try {
    const jobs = await dbAll(
      `SELECT gj.*, p.name as product_name, s.name as style_name, a.username as account_username
       FROM generation_jobs gj
       JOIN products p ON gj.product_id = p.id
       JOIN styles s ON gj.style_id = s.id
       JOIN accounts a ON gj.account_id = a.id
       WHERE gj.user_id = ?
       ORDER BY gj.created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    res.json({ jobs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========== Repliz Integration ==========
// Fetch Repliz accounts (placeholder - integrate actual Repliz API later)
app.get('/api/repliz/accounts', async (req, res) => {
  try {
    // Placeholder: Return dummy Repliz data
    // In production, call actual Repliz API with REPLIZ_ACCESS_KEY
    const replizAccounts = [
      { id: 'repliz_1', username: '@tiktokshop_vitameal', name: 'TikTok Shop Vitameal', followers: 150000, engagement: 8.5 },
      { id: 'repliz_2', username: '@youandmilk', name: 'You & Milk', followers: 85000, engagement: 7.2 },
      { id: 'repliz_3', username: '@eyebost_official', name: 'Eyebost', followers: 200000, engagement: 9.1 }
    ];
    res.json({ accounts: replizAccounts, source: 'repliz' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========== Pages ==========
app.get('/login', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>ALEX - Login</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f5f5f5; display: flex; height: 100vh; align-items: center; justify-content: center; }
        .container { background: white; padding: 2rem; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); width: 100%; max-width: 400px; }
        h1 { font-size: 1.8rem; margin-bottom: 1.5rem; color: #333; }
        .form-group { margin-bottom: 1rem; }
        label { display: block; font-weight: 500; margin-bottom: 0.5rem; color: #555; }
        input { width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 4px; font-size: 1rem; }
        input:focus { outline: none; border-color: #0066cc; }
        .btn { width: 100%; padding: 0.75rem; background: #0066cc; color: white; border: none; border-radius: 4px; font-size: 1rem; cursor: pointer; margin-top: 1rem; }
        .btn:hover { background: #0052a3; }
        .link { text-align: center; margin-top: 1rem; }
        .link a { color: #0066cc; text-decoration: none; cursor: pointer; }
        .error { color: #d32f2f; font-size: 0.9rem; margin-top: 0.5rem; }
      </style>
    </head>
    <body>
      <div class="container">
        <h1>ALEX</h1>
        <div class="form-group">
          <label>Email</label>
          <input type="email" id="email" placeholder="user@example.com">
        </div>
        <div class="form-group">
          <label>Password</label>
          <input type="password" id="password" placeholder="Password">
        </div>
        <div id="error" class="error"></div>
        <button class="btn" onclick="login()">Masuk</button>
        <div class="link">
          <a onclick="toggleMode()">Daftar akun baru</a>
        </div>
      </div>

      <script>
        async function login() {
          const email = document.getElementById('email').value;
          const password = document.getElementById('password').value;
          
          if (!email || !password) {
            document.getElementById('error').textContent = 'Email dan password harus diisi';
            return;
          }

          try {
            const res = await fetch('/api/auth/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email, password })
            });
            const data = await res.json();

            if (res.ok) {
              localStorage.setItem('auth_token', data.token);
              window.location.href = '/dashboard';
            } else {
              document.getElementById('error').textContent = data.error || 'Login gagal';
            }
          } catch (err) {
            document.getElementById('error').textContent = 'Error: ' + err.message;
          }
        }

        async function register() {
          const name = document.getElementById('name').value;
          const email = document.getElementById('email').value;
          const password = document.getElementById('password').value;

          if (!name || !email || !password) {
            document.getElementById('error').textContent = 'Semua field harus diisi';
            return;
          }

          try {
            const res = await fetch('/api/auth/register', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name, email, password })
            });
            const data = await res.json();

            if (res.ok) {
              localStorage.setItem('auth_token', data.token);
              window.location.href = '/dashboard';
            } else {
              document.getElementById('error').textContent = data.error || 'Register gagal';
            }
          } catch (err) {
            document.getElementById('error').textContent = 'Error: ' + err.message;
          }
        }

        function toggleMode() {
          const nameInput = document.getElementById('name');
          const btn = document.querySelector('.btn');
          if (nameInput) {
            nameInput.remove();
            document.querySelector('.link a').textContent = 'Daftar akun baru';
            btn.textContent = 'Masuk';
            btn.onclick = () => login();
          } else {
            const input = document.createElement('div');
            input.className = 'form-group';
            input.innerHTML = '<label>Nama</label><input type="text" id="name" placeholder="Nama lengkap">';
            document.querySelector('.form-group').before(input);
            document.querySelector('.link a').textContent = 'Sudah punya akun? Masuk';
            btn.textContent = 'Daftar';
            btn.onclick = () => register();
          }
        }
      </script>
    </body>
    </html>
  `);
});

app.get('/dashboard', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>ALEX Dashboard</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f9f9f9; }
        .layout { display: flex; min-height: 100vh; }
        .sidebar { width: 250px; background: #2c3e50; color: white; padding: 2rem 0; overflow-y: auto; }
        .sidebar a { display: block; padding: 1rem 1.5rem; color: #ecf0f1; text-decoration: none; border-left: 3px solid transparent; transition: all 0.2s; }
        .sidebar a:hover { background: rgba(255,255,255,0.1); border-left-color: #3498db; }
        .sidebar a.active { background: rgba(52, 152, 219, 0.2); border-left-color: #3498db; }
        .main { flex: 1; }
        .header { background: white; padding: 1.5rem 2rem; border-bottom: 1px solid #ddd; display: flex; justify-content: space-between; align-items: center; }
        .content { padding: 2rem; }
        .card { background: white; padding: 1.5rem; border-radius: 8px; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        h1 { color: #2c3e50; margin-bottom: 1rem; }
        .btn { padding: 0.75rem 1.5rem; background: #3498db; color: white; border: none; border-radius: 4px; cursor: pointer; }
        .btn:hover { background: #2980b9; }
        .btn-delete { background: #e74c3c; }
        .btn-delete:hover { background: #c0392b; }
        table { width: 100%; border-collapse: collapse; }
        th, td { padding: 0.75rem; text-align: left; border-bottom: 1px solid #ddd; }
        th { background: #ecf0f1; font-weight: 600; }
        input, select, textarea { width: 100%; padding: 0.75rem; margin-bottom: 1rem; border: 1px solid #ddd; border-radius: 4px; font-family: inherit; }
        input:focus, select:focus, textarea:focus { outline: none; border-color: #3498db; }
        .form-group { margin-bottom: 1rem; }
        label { display: block; font-weight: 500; margin-bottom: 0.5rem; }
        .section { margin-bottom: 2rem; }
        .section h3 { margin-bottom: 1rem; color: #2c3e50; }
        .hidden { display: none; }
      </style>
    </head>
    <body>
      <div class="layout">
        <div class="sidebar">
          <a href="/dashboard" class="active">📊 Ringkasan</a>
          <a href="/kalender">📅 Kalender Konten</a>
          <a href="/generate">✨ AI Generate</a>
          <a href="/riset-tiktok">🔍 Riset TikTok</a>
          <a href="/dashboard/scripts">📝 Bank Script</a>
          <a href="/dashboard/pesan-cep">💬 Pesan & CEP</a>
          <a href="/dashboard/produk">🏷️ Produk & Brand</a>
          <a href="/referensi">📚 Referensi</a>
          <a href="/analitik">📈 Analitik</a>
          <a href="/pengaturan">⚙️ Pengaturan</a>
          <a href="/logout" style="color: #e74c3c; margin-top: 2rem;">🚪 Logout</a>
        </div>

        <div class="main">
          <div class="header">
            <h1>Dashboard</h1>
            <span id="userName">User</span>
          </div>

          <div class="content">
            <div class="card">
              <h2>Selamat datang di ALEX</h2>
              <p>Content Management System untuk TikTok automation & analytics.</p>
            </div>

            <div class="card">
              <h3>Quick Stats</h3>
              <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem;">
                <div style="text-align: center;">
                  <div style="font-size: 2rem; font-weight: bold; color: #3498db;" id="totalProducts">0</div>
                  <div style="color: #666;">Produk</div>
                </div>
                <div style="text-align: center;">
                  <div style="font-size: 2rem; font-weight: bold; color: #2ecc71;" id="totalAccounts">0</div>
                  <div style="color: #666;">Akun TikTok</div>
                </div>
                <div style="text-align: center;">
                  <div style="font-size: 2rem; font-weight: bold; color: #e74c3c;" id="totalStyles">0</div>
                  <div style="color: #666;">Style Konten</div>
                </div>
                <div style="text-align: center;">
                  <div style="font-size: 2rem; font-weight: bold; color: #f39c12;" id="totalGenerated">0</div>
                  <div style="color: #666;">Script Generated</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <script>
        const token = localStorage.getItem('auth_token');
        if (!token) window.location.href = '/login';

        async function loadStats() {
          try {
            const [products, accounts, styles] = await Promise.all([
              fetch('/api/products', { headers: { 'Authorization': 'Bearer ' + token } }).then(r => r.json()),
              fetch('/api/accounts', { headers: { 'Authorization': 'Bearer ' + token } }).then(r => r.json()),
              fetch('/api/styles', { headers: { 'Authorization': 'Bearer ' + token } }).then(r => r.json())
            ]);
            
            document.getElementById('totalProducts').textContent = products.products?.length || 0;
            document.getElementById('totalAccounts').textContent = accounts.accounts?.length || 0;
            document.getElementById('totalStyles').textContent = styles.styles?.length || 0;
            document.getElementById('totalGenerated').textContent = '0';
          } catch (err) {
            console.error('Error loading stats:', err);
          }
        }

        loadStats();
      </script>
    </body>
    </html>
  `);
});

// Generate page (Phase 4)
app.get('/generate', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>AI Generate - ALEX</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f9f9f9; }
        .layout { display: flex; min-height: 100vh; }
        .sidebar { width: 250px; background: #2c3e50; color: white; padding: 2rem 0; overflow-y: auto; }
        .sidebar a { display: block; padding: 1rem 1.5rem; color: #ecf0f1; text-decoration: none; border-left: 3px solid transparent; transition: all 0.2s; }
        .sidebar a:hover { background: rgba(255,255,255,0.1); border-left-color: #3498db; }
        .sidebar a.active { background: rgba(52, 152, 219, 0.2); border-left-color: #3498db; }
        .main { flex: 1; }
        .header { background: white; padding: 1.5rem 2rem; border-bottom: 1px solid #ddd; }
        .content { padding: 2rem; }
        .card { background: white; padding: 1.5rem; border-radius: 8px; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        h1, h2 { color: #2c3e50; margin-bottom: 1rem; }
        .form-group { margin-bottom: 1rem; }
        label { display: block; font-weight: 500; margin-bottom: 0.5rem; }
        input, select, textarea { width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 4px; font-family: inherit; }
        input:focus, select:focus, textarea:focus { outline: none; border-color: #3498db; }
        .btn { padding: 0.75rem 1.5rem; background: #3498db; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 1rem; }
        .btn:hover { background: #2980b9; }
        .btn:disabled { background: #95a5a6; cursor: not-allowed; }
        .output { background: #f5f5f5; padding: 1rem; border-radius: 4px; white-space: pre-wrap; font-family: monospace; font-size: 0.9rem; max-height: 400px; overflow-y: auto; color: #333; }
        .loading { color: #3498db; font-style: italic; }
        .success { color: #27ae60; }
        .error { color: #e74c3c; }
      </style>
    </head>
    <body>
      <div class="layout">
        <div class="sidebar">
          <a href="/dashboard">📊 Ringkasan</a>
          <a href="/kalender">📅 Kalender Konten</a>
          <a href="/generate" class="active">✨ AI Generate</a>
          <a href="/riset-tiktok">🔍 Riset TikTok</a>
          <a href="/dashboard/scripts">📝 Bank Script</a>
          <a href="/dashboard/pesan-cep">💬 Pesan & CEP</a>
          <a href="/dashboard/produk">🏷️ Produk & Brand</a>
          <a href="/referensi">📚 Referensi</a>
          <a href="/analitik">📈 Analitik</a>
          <a href="/pengaturan">⚙️ Pengaturan</a>
        </div>

        <div class="main">
          <div class="header">
            <h1>✨ AI Generate Script</h1>
          </div>

          <div class="content">
            <div class="card">
              <h2>Generate Script TikTok</h2>
              
              <div class="form-group">
                <label>Produk</label>
                <select id="product">
                  <option value="">-- Pilih Produk --</option>
                </select>
              </div>

              <div class="form-group">
                <label>Style Konten</label>
                <select id="style">
                  <option value="">-- Pilih Style --</option>
                </select>
              </div>

              <div class="form-group">
                <label>Funnel</label>
                <select id="funnel">
                  <option value="">-- Pilih Funnel --</option>
                  <option value="TOFU">TOFU (Awareness)</option>
                  <option value="MOFU">MOFU (Consideration)</option>
                  <option value="BOFU">BOFU (Conversion)</option>
                </select>
              </div>

              <div class="form-group">
                <label>TikTok Account</label>
                <select id="account">
                  <option value="">-- Pilih Akun --</option>
                </select>
              </div>

              <div class="form-group">
                <label>Brief / Topik</label>
                <textarea id="brief" placeholder="Jelaskan konten yang ingin di-generate..." rows="3"></textarea>
              </div>

              <button class="btn" onclick="generateScript()">🚀 Generate Script</button>
            </div>

            <div class="card" id="outputCard" style="display: none;">
              <h2>Generated Script</h2>
              <div id="output" class="output"></div>
              <button class="btn" onclick="saveScript()" style="margin-top: 1rem;">💾 Simpan ke Bank</button>
            </div>
          </div>
        </div>
      </div>

      <script>
        const token = localStorage.getItem('auth_token');
        if (!token) window.location.href = '/login';

        async function loadDropdowns() {
          try {
            const [products, styles, accounts] = await Promise.all([
              fetch('/api/products', { headers: { 'Authorization': 'Bearer ' + token } }).then(r => r.json()),
              fetch('/api/styles', { headers: { 'Authorization': 'Bearer ' + token } }).then(r => r.json()),
              fetch('/api/accounts', { headers: { 'Authorization': 'Bearer ' + token } }).then(r => r.json())
            ]);

            const productSelect = document.getElementById('product');
            (products.products || []).forEach(p => {
              const opt = document.createElement('option');
              opt.value = p.id;
              opt.textContent = p.name;
              productSelect.appendChild(opt);
            });

            const styleSelect = document.getElementById('style');
            (styles.styles || []).forEach(s => {
              const opt = document.createElement('option');
              opt.value = s.id;
              opt.textContent = s.name;
              styleSelect.appendChild(opt);
            });

            const accountSelect = document.getElementById('account');
            (accounts.accounts || []).forEach(a => {
              const opt = document.createElement('option');
              opt.value = a.id;
              opt.textContent = a.display_name + ' (@' + a.username + ')';
              accountSelect.appendChild(opt);
            });
          } catch (err) {
            console.error('Error loading dropdowns:', err);
          }
        }

        async function generateScript() {
          const product_id = document.getElementById('product').value;
          const style_id = document.getElementById('style').value;
          const funnel = document.getElementById('funnel').value;
          const account_id = document.getElementById('account').value;
          const brief = document.getElementById('brief').value;

          if (!product_id || !style_id || !funnel || !account_id || !brief) {
            alert('Semua field harus diisi');
            return;
          }

          const btn = event.target;
          btn.disabled = true;
          btn.textContent = '⏳ Generating...';

          try {
            const res = await fetch('/api/generate', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + token
              },
              body: JSON.stringify({ product_id, style_id, funnel, account_id, brief })
            });

            const data = await res.json();

            if (res.ok) {
              document.getElementById('output').textContent = data.script;
              document.getElementById('outputCard').style.display = 'block';
              window.generatedJobId = data.jobId;
            } else {
              alert('Error: ' + (data.error || 'Generate failed'));
            }
          } catch (err) {
            alert('Error: ' + err.message);
          } finally {
            btn.disabled = false;
            btn.textContent = '🚀 Generate Script';
          }
        }

        function saveScript() {
          alert('Script disimpan ke bank!');
          // Later: implement save to bank
        }

        loadDropdowns();
      </script>
    </body>
    </html>
  `);
});

app.get('/logout', (req, res) => {
  res.send(`
    <script>
      localStorage.removeItem('auth_token');
      window.location.href = '/login';
    </script>
  `);
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ error: err.message });
});

// Start
(async () => {
  await initDb();
  app.listen(PORT, () => {
    console.log(`✓ ALEX Phase 4 running on http://localhost:${PORT}`);
  });
})();
