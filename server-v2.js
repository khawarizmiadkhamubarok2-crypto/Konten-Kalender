const express = require('express');
const { createClient } = require('@libsql/client');
const bcryptjs = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const { v4: uuid } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3005;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-phase2';

// DB Client
const libsqlClient = createClient({ url: 'file:./alex.db' });

// Middleware
app.use(express.json());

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
  console.log('✓ DB ready');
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
  res.json({ status: 'ok', message: 'Phase 2 running' });
});

app.get('/', (req, res) => res.redirect('/login'));

// Auth endpoints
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

    const userId = uuid();
    const hash = hashPassword(password);
    const now = new Date().toISOString();

    await dbRun(
      'INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [userId, email, name, hash, 'content_planner', now, now]
    );

    const token = createToken({ userId, email, role: 'content_planner' });
    res.cookie('auth_token', token, { httpOnly: true, maxAge: 7 * 24 * 60 * 60 * 1000 });

    res.status(201).json({ user: { id: userId, email, name } });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Missing fields' });
    }

    const user = await dbOne('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (!verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = createToken({ userId: user.id, email: user.email, role: user.role });
    res.cookie('auth_token', token, { httpOnly: true, maxAge: 7 * 24 * 60 * 60 * 1000 });

    res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('auth_token');
  res.json({ success: true });
});

// Products CRUD
app.get('/api/products', async (req, res) => {
  try {
    const products = await dbAll(
      'SELECT p.*, b.name as brand_name FROM products p LEFT JOIN brands b ON p.brand_id = b.id'
    );
    
    const formatted = products.map(p => ({
      id: p.id,
      name: p.name,
      brand: p.brand_name || 'Unknown',
      variant: p.variant,
      price: p.price,
    }));

    res.json({ products: formatted });
  } catch (err) {
    console.error('Get products error:', err);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

app.post('/api/products', async (req, res) => {
  try {
    const { name, variant, brand: brandName, price } = req.body;
    if (!name || !brandName) {
      return res.status(400).json({ error: 'Name and brand required' });
    }

    let brand = await dbOne('SELECT id FROM brands WHERE name = ?', [brandName]);
    if (!brand) {
      const brandId = uuid();
      await dbRun(
        'INSERT INTO brands (id, workspace_id, name) VALUES (?, ?, ?)',
        [brandId, 'default-ws', brandName]
      );
      brand = { id: brandId };
    }

    const productId = uuid();
    const now = new Date().toISOString();

    await dbRun(
      'INSERT INTO products (id, brand_id, workspace_id, name, variant, price, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [productId, brand.id, 'default-ws', name, variant || null, price || null, now, now]
    );

    res.status(201).json({ id: productId, name, brand: brandName });
  } catch (err) {
    console.error('Create product error:', err);
    res.status(500).json({ error: 'Failed to create product' });
  }
});

app.delete('/api/products/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await dbRun('DELETE FROM products WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (err) {
    console.error('Delete product error:', err);
    res.status(500).json({ error: 'Failed to delete product' });
  }
});

// Content Plans CRUD
app.get('/api/content-plans', async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    let query = 'SELECT p.*, a.name as account_name, pr.name as product_name FROM content_plans p LEFT JOIN tiktok_accounts a ON p.account_id = a.id LEFT JOIN products pr ON p.product_id = pr.id';
    const params = [];
    
    if (startDate && endDate) {
      query += ' WHERE p.date >= ? AND p.date <= ?';
      params.push(startDate, endDate);
    }
    
    query += ' ORDER BY p.date DESC';
    const plans = await dbAll(query, params);
    res.json({ plans });
  } catch (err) {
    console.error('Get plans error:', err);
    res.status(500).json({ error: 'Failed to fetch plans' });
  }
});

app.post('/api/content-plans', async (req, res) => {
  try {
    const { date, accountId, productId, funnel, styleId } = req.body;
    if (!date || !accountId || !productId || !funnel) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const planId = uuid();
    const now = new Date().toISOString();
    
    await dbRun(
      'INSERT INTO content_plans (id, workspace_id, account_id, product_id, date, funnel, style_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [planId, 'default-ws', accountId, productId, date, funnel, styleId || null, now, now]
    );

    res.status(201).json({ id: planId });
  } catch (err) {
    console.error('Create plan error:', err);
    res.status(500).json({ error: 'Failed to create plan' });
  }
});

app.delete('/api/content-plans/:id', async (req, res) => {
  try {
    await dbRun('DELETE FROM content_plans WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete plan' });
  }
});

// Accounts list
app.get('/api/accounts', async (req, res) => {
  try {
    const accounts = await dbAll('SELECT id, name FROM tiktok_accounts WHERE workspace_id = ?', ['default-ws']);
    res.json({ accounts });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch accounts' });
  }
});

// Styles list
app.get('/api/styles', async (req, res) => {
  try {
    const styles = await dbAll('SELECT id, name FROM content_styles WHERE workspace_id = ?', ['default-ws']);
    res.json({ styles });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch styles' });
  }
});

// Stats
app.get('/api/stats', async (req, res) => {
  try {
    const totalContent = await dbOne('SELECT COUNT(*) as cnt FROM content_plans');
    const inPlan = await dbOne('SELECT COUNT(*) as cnt FROM content_plans WHERE DATE(date) >= DATE("now")');
    const approved = await dbOne('SELECT COUNT(*) as cnt FROM content_details WHERE status = ?', ['approved']);
    const needReview = await dbOne('SELECT COUNT(*) as cnt FROM content_details WHERE status = ?', ['need_review']);

    res.json({
      totalContent: totalContent?.cnt || 0,
      inPlan: inPlan?.cnt || 0,
      approved: approved?.cnt || 0,
      needReview: needReview?.cnt || 0
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

// Bank Script & CEP
app.get('/api/scripts', async (req, res) => {
  try {
    const scripts = await dbAll('SELECT * FROM script_versions ORDER BY created_at DESC LIMIT 50');
    res.json({ scripts });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch scripts' });
  }
});

app.get('/api/ceps', async (req, res) => {
  try {
    const ceps = await dbAll(
      'SELECT c.*, m.message, p.name as product_name FROM content_ceps c LEFT JOIN content_messages m ON c.message_id = m.id LEFT JOIN products p ON m.product_id = p.id ORDER BY c.created_at DESC LIMIT 50'
    );
    res.json({ ceps });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch CEPs' });
  }
});

// Pages
app.get('/login', (req, res) => {
  res.send(`<!DOCTYPE html>
<html>
<head>
  <title>ALEX Login</title>
  <style>
    body { font-family: system-ui; background: linear-gradient(135deg, #e0e7ff 0%, #dbeafe 100%); height: 100vh; display: flex; align-items: center; justify-content: center; }
    .container { background: white; padding: 2rem; border-radius: 0.5rem; box-shadow: 0 10px 25px rgba(0,0,0,0.1); width: 100%; max-width: 20rem; }
    h1 { text-align: center; color: #4f46e5; margin-bottom: 0.5rem; font-size: 2rem; }
    p { text-align: center; color: #666; font-size: 0.875rem; margin-bottom: 2rem; }
    .form-group { margin-bottom: 1rem; }
    label { display: block; font-size: 0.875rem; font-weight: 500; color: #374151; margin-bottom: 0.5rem; }
    input { width: 100%; padding: 0.5rem; border: 1px solid #d1d5db; border-radius: 0.375rem; font-size: 1rem; }
    button { width: 100%; padding: 0.5rem; background: #4f46e5; color: white; border: none; border-radius: 0.375rem; cursor: pointer; }
    button:hover { background: #4338ca; }
    .link { text-align: center; margin-top: 1.5rem; font-size: 0.875rem; }
    .link a { color: #4f46e5; text-decoration: none; cursor: pointer; }
  </style>
</head>
<body>
  <div class="container">
    <h1>ALEX</h1>
    <p>AI Content Management System</p>
    <form id="form" onsubmit="login(event)">
      <div class="form-group">
        <label>Email</label>
        <input type="email" id="email" required />
      </div>
      <div class="form-group">
        <label>Kata Sandi</label>
        <input type="password" id="password" required />
      </div>
      <button type="submit">Masuk</button>
      <div id="error" style="color: #dc2626; font-size: 0.875rem; margin-top: 0.5rem;"></div>
    </form>
    <div class="link">
      Belum punya akun? <a onclick="showRegister()">Daftar</a>
    </div>
  </div>
  <script>
    async function login(e) {
      e.preventDefault();
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: document.getElementById('email').value,
          password: document.getElementById('password').value
        })
      });
      if (res.ok) {
        window.location.href = '/dashboard';
      } else {
        const err = await res.json();
        document.getElementById('error').textContent = err.error || 'Login failed';
      }
    }

    function showRegister() {
      const name = prompt('Nama lengkap:');
      if (!name) return;
      const email = prompt('Email:');
      if (!email) return;
      const password = prompt('Kata sandi:');
      if (!password) return;
      
      fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password })
      }).then(res => res.json()).then(data => {
        if (data.user) {
          alert('Akun dibuat! Silakan login.');
          location.reload();
        } else {
          alert('Error: ' + (data.error || 'Unknown'));
        }
      });
    }
  </script>
</body>
</html>`);
});

app.get('/dashboard', (req, res) => {
  res.send(`<!DOCTYPE html>
<html>
<head>
  <title>ALEX Dashboard</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: system-ui; background: #f9fafb; }
    .layout { display: flex; height: 100vh; }
    .sidebar { width: 16rem; background: white; border-right: 1px solid #e5e7eb; padding: 1.5rem; overflow-y: auto; }
    .sidebar h1 { font-size: 1.5rem; color: #4f46e5; margin-bottom: 0.5rem; }
    .sidebar p { font-size: 0.75rem; color: #999; margin-bottom: 2rem; }
    .menu { list-style: none; }
    .menu li { margin-bottom: 0.5rem; }
    .menu a { display: block; padding: 0.75rem; color: #666; text-decoration: none; border-radius: 0.375rem; }
    .menu a:hover { background: #f3f4f6; color: #4f46e5; }
    .main { flex: 1; padding: 2rem; overflow-y: auto; }
    .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 2rem; }
    .header h2 { font-size: 1.875rem; color: #111; }
    .logout-btn { padding: 0.5rem 1rem; background: #ef4444; color: white; border: none; border-radius: 0.375rem; cursor: pointer; }
    .card { background: white; padding: 1.5rem; border-radius: 0.5rem; border-left: 4px solid #4f46e5; box-shadow: 0 1px 3px rgba(0,0,0,0.1); margin-bottom: 1rem; }
    .card h3 { font-size: 0.875rem; color: #666; margin-bottom: 0.5rem; }
    .card .value { font-size: 2rem; font-weight: bold; color: #111; }
    table { width: 100%; border-collapse: collapse; background: white; }
    th, td { padding: 0.75rem; text-align: left; border-bottom: 1px solid #e5e7eb; }
    th { background: #f9fafb; font-weight: 600; }
    .delete-btn { background: #ef4444; color: white; padding: 0.25rem 0.5rem; border: none; border-radius: 0.25rem; cursor: pointer; }
  </style>
</head>
<body>
  <div class="layout">
    <div class="sidebar">
      <h1>ALEX</h1>
      <p>AI Content Manager</p>
      <ul class="menu">
        <li><a href="/dashboard">📊 Ringkasan</a></li>
        <li><a href="/kalender">📅 Kalender Konten</a></li>
        <li><a href="/dashboard/generate">✨ AI Generate</a></li>
        <li><a href="/dashboard/riset">🔍 Riset TikTok</a></li>
        <li><a href="/dashboard/scripts">📝 Bank Script</a></li>
        <li><a href="/dashboard/pesan-cep">💬 Pesan & CEP</a></li>
        <li><a href="/dashboard/produk">🏷️ Produk & Brand</a></li>
        <li><a href="/dashboard/referensi">📚 Referensi</a></li>
        <li><a href="/dashboard/analitik">📈 Analitik</a></li>
        <li><a href="/dashboard/pengaturan">⚙️ Pengaturan</a></li>
      </ul>
    </div>
    <div class="main">
      <div class="header">
        <h2>Dashboard</h2>
        <button class="logout-btn" onclick="logout()">Keluar</button>
      </div>
      <div class="card"><div class="card h3">Total Konten</div><div class="value" id="total">0</div></div>
      <div class="card"><div class="card h3">Dalam Plan</div><div class="value" id="plan">0</div></div>
      <div class="card"><div class="card h3">Disetujui</div><div class="value" id="approved">0</div></div>
      <div class="card"><div class="card h3">Menunggu Review</div><div class="value" id="review">0</div></div>
    </div>
  </div>
  <script>
    async function load() {
      const res = await fetch('/api/stats');
      const data = await res.json();
      document.getElementById('total').textContent = data.totalContent || 0;
      document.getElementById('plan').textContent = data.inPlan || 0;
      document.getElementById('approved').textContent = data.approved || 0;
      document.getElementById('review').textContent = data.needReview || 0;
    }

    async function logout() {
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/login';
    }
    
    load();
  </script>
</body>
</html>`);
});

app.get('/kalender', (req, res) => {
  res.sendFile(__dirname + '/kalender-page.html');
});

app.get('/dashboard/scripts', (req, res) => {
  res.send(`<!DOCTYPE html><html><head><title>Bank Script</title><style>body{font-family:system-ui;padding:2rem;}table{width:100%;border-collapse:collapse;background:white;}th,td{padding:0.75rem;text-align:left;border-bottom:1px solid #e5e7eb;}th{background:#f3f4f6;font-weight:600;}</style></head><body><h2>📝 Bank Script</h2><table><thead><tr><th>Hook</th><th>Body</th><th>Version</th></tr></thead><tbody id="list"></tbody></table><script>fetch('/api/scripts').then(r=>r.json()).then(d=>{const html=(d.scripts||[]).map(s=>\`<tr><td>\${s.hook||'-'}</td><td>\${s.body?s.body.substring(0,50)+'...':'-'}</td><td>\${s.version}</td></tr>\`).join('');document.getElementById('list').innerHTML=html||'<tr><td colspan="3" style="text-align:center;color:#999;">Belum ada</td></tr>'});</script></body></html>`);
});

app.get('/dashboard/pesan-cep', (req, res) => {
  res.send(`<!DOCTYPE html><html><head><title>Bank Pesan & CEP</title><style>body{font-family:system-ui;padding:2rem;}table{width:100%;border-collapse:collapse;background:white;}th,td{padding:0.75rem;text-align:left;border-bottom:1px solid #e5e7eb;}th{background:#f3f4f6;font-weight:600;}</style></head><body><h2>💬 Bank Pesan & CEP</h2><table><thead><tr><th>Pesan</th><th>CEP</th><th>Produk</th></tr></thead><tbody id="list"></tbody></table><script>fetch('/api/ceps').then(r=>r.json()).then(d=>{const html=(d.ceps||[]).map(c=>\`<tr><td>\${c.message||'-'}</td><td>\${c.cep||'-'}</td><td>\${c.product_name||'-'}</td></tr>\`).join('');document.getElementById('list').innerHTML=html||'<tr><td colspan="3" style="text-align:center;color:#999;">Belum ada</td></tr>'});</script></body></html>`);
});

app.listen(PORT, async () => {
  await initDb();
  console.log(`\n✓ ALEX Phase 2 running on http://localhost:${PORT}`);
  console.log('  → Login: http://localhost:' + PORT + '/login');
  console.log('  → Dashboard: http://localhost:' + PORT + '/dashboard');
});
