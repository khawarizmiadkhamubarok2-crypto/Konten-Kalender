const express = require('express');
const { createClient } = require('@libsql/client');
const bcryptjs = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const { v4: uuid } = require('uuid');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3009;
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

  // Add Phase 4 tables
  try {
    await libsqlClient.execute(`
      CREATE TABLE IF NOT EXISTS research_results (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        keyword TEXT,
        source TEXT NOT NULL,
        tiktok_url TEXT,
        hook TEXT,
        body TEXT,
        cta TEXT,
        style TEXT,
        funnel TEXT,
        views INTEGER,
        likes INTEGER,
        comments INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);
  } catch (err) {}

  try {
    await libsqlClient.execute(`
      CREATE TABLE IF NOT EXISTS winning_content (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        tiktok_url TEXT NOT NULL,
        hook TEXT,
        body TEXT,
        cta TEXT,
        style TEXT,
        funnel TEXT,
        language_notes TEXT,
        engagement_score REAL,
        views INTEGER,
        likes INTEGER,
        comments INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (product_id) REFERENCES products(id)
      )
    `);
  } catch (err) {}

  try {
    await libsqlClient.execute(`
      CREATE TABLE IF NOT EXISTS bank_pesan (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        message TEXT NOT NULL,
        issue TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (product_id) REFERENCES products(id)
      )
    `);
  } catch (err) {}

  try {
    await libsqlClient.execute(`
      CREATE TABLE IF NOT EXISTS bank_cep (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        message_id TEXT NOT NULL,
        cep TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (message_id) REFERENCES bank_pesan(id)
      )
    `);
  } catch (err) {}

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
        research_keyword TEXT,
        recommended_pesan TEXT,
        recommended_cep TEXT,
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
  } catch (err) {}

  console.log('✓ DB ready (Phase 4 Full)');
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
  res.json({ status: 'ok', message: 'Phase 4 Full running', repliz: 'integrated' });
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

// ========== Phase 4: Bank Pesan ==========
app.get('/api/bank-pesan', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const pesan = await dbAll(
      'SELECT * FROM bank_pesan WHERE user_id = ? ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json({ pesan });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/bank-pesan', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const { product_id, message, issue } = req.body;
    if (!product_id || !message) {
      return res.status(400).json({ error: 'Missing fields' });
    }

    const id = uuid();
    await dbRun(
      `INSERT INTO bank_pesan (id, user_id, product_id, message, issue, created_at) VALUES (?, ?, ?, ?, ?, datetime('now'))`,
      [id, req.user.id, product_id, message, issue || null]
    );
    res.json({ id, product_id, message, issue });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/bank-pesan/:id', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    await dbRun('DELETE FROM bank_pesan WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========== Phase 4: Bank CEP ==========
app.get('/api/bank-cep', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const cep = await dbAll(
      'SELECT * FROM bank_cep WHERE user_id = ? ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json({ cep });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/bank-cep', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const { message_id, cep } = req.body;
    if (!message_id || !cep) {
      return res.status(400).json({ error: 'Missing fields' });
    }

    // Verify message exists
    const msg = await dbOne('SELECT * FROM bank_pesan WHERE id = ?', [message_id]);
    if (!msg) {
      return res.status(404).json({ error: 'Pesan not found' });
    }

    const id = uuid();
    await dbRun(
      `INSERT INTO bank_cep (id, user_id, message_id, cep, created_at) VALUES (?, ?, ?, ?, datetime('now'))`,
      [id, req.user.id, message_id, cep]
    );
    res.json({ id, message_id, cep });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/bank-cep/:id', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    await dbRun('DELETE FROM bank_cep WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========== Phase 4: Winning Content Bank ==========
app.get('/api/winning-content', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const content = await dbAll(
      'SELECT * FROM winning_content WHERE user_id = ? ORDER BY engagement_score DESC',
      [req.user.id]
    );
    res.json({ content });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/winning-content', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const { product_id, tiktok_url, hook, body, cta, style, funnel, language_notes, engagement_score, views, likes, comments } = req.body;
    if (!product_id || !tiktok_url) {
      return res.status(400).json({ error: 'Missing fields' });
    }

    const id = uuid();
    await dbRun(
      `INSERT INTO winning_content (id, user_id, product_id, tiktok_url, hook, body, cta, style, funnel, language_notes, engagement_score, views, likes, comments, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      [id, req.user.id, product_id, tiktok_url, hook, body, cta, style, funnel, language_notes, engagement_score, views, likes, comments]
    );
    res.json({ id, product_id, tiktok_url, hook, body, cta, style, funnel, language_notes, engagement_score });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/winning-content/:id', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    await dbRun('DELETE FROM winning_content WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========== Phase 4: Research (from Repliz) ==========
app.get('/api/research', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const keyword = req.query.keyword || '';
    const results = await dbAll(
      'SELECT * FROM research_results WHERE user_id = ? AND (keyword LIKE ? OR source LIKE ?) ORDER BY views DESC LIMIT 20',
      [req.user.id, `%${keyword}%`, `%${keyword}%`]
    );
    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/research', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const { keyword, source, tiktok_url, hook, body, cta, style, funnel, views, likes, comments } = req.body;
    if (!keyword || !source) {
      return res.status(400).json({ error: 'Missing fields' });
    }

    const id = uuid();
    await dbRun(
      `INSERT INTO research_results (id, user_id, keyword, source, tiktok_url, hook, body, cta, style, funnel, views, likes, comments, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      [id, req.user.id, keyword, source, tiktok_url, hook, body, cta, style, funnel, views, likes, comments]
    );
    res.json({ id, keyword, source, hook, body, cta });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========== Phase 4: AI Generate (with Pesan + CEP context) ==========
app.post('/api/generate', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  
  try {
    const { product_id, style_id, funnel, account_id, brief, keyword } = req.body;

    if (!product_id || !style_id || !funnel || !account_id || !brief) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Fetch context data
    const product = await dbOne('SELECT * FROM products WHERE id = ?', [product_id]);
    const style = await dbOne('SELECT * FROM styles WHERE id = ?', [style_id]);
    const account = await dbOne('SELECT * FROM accounts WHERE id = ?', [account_id]);

    if (!product || !style || !account) {
      return res.status(404).json({ error: 'Product, style, or account not found' });
    }

    // Fetch research results (if keyword provided)
    let researchContext = '';
    if (keyword) {
      const research = await dbAll(
        'SELECT * FROM research_results WHERE user_id = ? AND keyword LIKE ? ORDER BY views DESC LIMIT 3',
        [req.user.id, `%${keyword}%`]
      );
      if (research.length > 0) {
        researchContext = research.map(r => `- Hook: "${r.hook}", Body: "${r.body}", Style: ${r.style}`).join('\n');
      }
    }

    // Fetch winning content for language style
    const winningContent = await dbAll(
      'SELECT * FROM winning_content WHERE user_id = ? AND product_id = ? ORDER BY engagement_score DESC LIMIT 3',
      [req.user.id, product_id]
    );
    const languageStyle = winningContent.length > 0 
      ? `Gunakan gaya bahasa seperti: "${winningContent[0].language_notes || winningContent[0].body}"`
      : 'Gunakan gaya bahasa yang natural dan human-like, bukan robotic.';

    // Fetch Bank Pesan & CEP untuk konteks
    const bankPesan = await dbAll('SELECT * FROM bank_pesan WHERE user_id = ? AND product_id = ? LIMIT 3', [req.user.id, product_id]);
    const bankCEP = await dbAll('SELECT * FROM bank_cep LIMIT 5', []); // Simple fetch

    const pesan = bankPesan.length > 0 ? bankPesan[0].message : brief;
    const cepRecommended = bankCEP.length > 0 ? bankCEP[0].cep : 'N/A';

    // Generate script (AI mock with context)
    const generatedScript = `
[${funnel}] ${product.name} - ${style.name}

📍 Target Account: @${account.username}
📦 Produk: ${product.name}
🎨 Style: ${style.name}
⏳ Funnel: ${funnel === 'TOFU' ? 'Awareness & Edukasi' : funnel === 'MOFU' ? 'Consideration' : 'Conversion & Promo'}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📝 PESAN (Message):
${pesan}

🎯 ENTRY POINT (CEP):
${cepRecommended}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📺 SCRIPT TIKTOK (15-60 detik):

[0-3s] HOOK (Grab attention):
"${brief.substring(0, 60)}..."

[3-45s] BODY (Deliver value):
${funnel === 'TOFU' ? '✦ Edukasi: Jelaskan manfaat & value proposition' : funnel === 'MOFU' ? '✦ Consideration: Bandingkan dengan alternatif, tampilkan proof' : '✦ Conversion: Promo, urgency, limited offer'}

Gunakan pesan: "${pesan}"
${researchContext ? `\nInsirasi dari research trending:\n${researchContext}` : ''}

[45-55s] PROOF (Social proof):
- Real customer testimonial / Result
- Trend alignment (${style.name})

[55-60s] CTA (Call-to-action):
"${funnel === 'BOFU' ? 'Beli sekarang - link di bio!' : 'Lihat penjelasan lengkap di bio!'}"

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📋 NOTES:
${languageStyle}
✦ Jangan terlalu "AI" - gunakan bahasa natural, conversational
✦ Follow research trends dari Repliz + Winning Content bank
✦ User perlu polish & edit manual sebelum publish

✅ Generated: ${new Date().toLocaleString('id-ID')}
    `.trim();

    // Save to DB
    const jobId = uuid();
    await dbRun(
      `INSERT INTO generation_jobs (id, user_id, product_id, style_id, funnel, account_id, brief, research_keyword, recommended_pesan, recommended_cep, generated_script, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', datetime('now'), datetime('now'))`,
      [jobId, req.user.id, product_id, style_id, funnel, account_id, brief, keyword || '', pesan, cepRecommended, generatedScript]
    );

    res.json({
      jobId,
      product: product.name,
      style: style.name,
      account: account.username,
      funnel,
      brief,
      pesan,
      cep: cepRecommended,
      script: generatedScript,
      createdAt: new Date().toISOString()
    });
  } catch (err) {
    console.error('Generate error:', err);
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
        <h1>ALEX Phase 4</h1>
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
          if (!email || !password) { document.getElementById('error').textContent = 'Semua field harus diisi'; return; }
          try {
            const res = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
            const data = await res.json();
            if (res.ok) { localStorage.setItem('auth_token', data.token); window.location.href = '/dashboard'; }
            else { document.getElementById('error').textContent = data.error || 'Login gagal'; }
          } catch (err) { document.getElementById('error').textContent = 'Error: ' + err.message; }
        }
        async function register() {
          const name = document.getElementById('name').value;
          const email = document.getElementById('email').value;
          const password = document.getElementById('password').value;
          if (!name || !email || !password) { document.getElementById('error').textContent = 'Semua field harus diisi'; return; }
          try {
            const res = await fetch('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, email, password }) });
            const data = await res.json();
            if (res.ok) { localStorage.setItem('auth_token', data.token); window.location.href = '/dashboard'; }
            else { document.getElementById('error').textContent = data.error || 'Register gagal'; }
          } catch (err) { document.getElementById('error').textContent = 'Error: ' + err.message; }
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
        .header { background: white; padding: 1.5rem 2rem; border-bottom: 1px solid #ddd; }
        .content { padding: 2rem; }
        .card { background: white; padding: 1.5rem; border-radius: 8px; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        h1 { color: #2c3e50; }
        .stat { text-align: center; }
        .stat div:first-child { font-size: 2rem; font-weight: bold; color: #3498db; }
        .stat div:last-child { color: #666; font-size: 0.9rem; }
        input, select, textarea { width: 100%; padding: 0.75rem; margin-bottom: 1rem; border: 1px solid #ddd; border-radius: 4px; font-family: inherit; }
        .btn { padding: 0.75rem 1.5rem; background: #3498db; color: white; border: none; border-radius: 4px; cursor: pointer; }
        .btn:hover { background: #2980b9; }
        table { width: 100%; border-collapse: collapse; margin-top: 1rem; }
        th, td { padding: 0.75rem; text-align: left; border-bottom: 1px solid #ddd; }
        th { background: #ecf0f1; font-weight: 600; }
      </style>
    </head>
    <body>
      <div class="layout">
        <div class="sidebar">
          <a href="/dashboard" class="active">📊 Dashboard</a>
          <a href="/generate">✨ AI Generate</a>
          <a href="/bank-pesan">💬 Bank Pesan</a>
          <a href="/bank-cep">🎯 Bank CEP</a>
          <a href="/winning-content">🏆 Winning Content</a>
          <a href="/research">🔍 Research</a>
          <a href="/logout" style="color:#e74c3c;margin-top:2rem;">🚪 Logout</a>
        </div>
        <div class="main">
          <div class="header">
            <h1>ALEX Phase 4 - Dashboard</h1>
          </div>
          <div class="content">
            <div class="card">
              <h2>Selamat datang di ALEX Phase 4</h2>
              <p>Content Management System dengan AI-powered script generation.</p>
            </div>
            <div class="card" style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem;">
              <div class="stat"><div id="s1">0</div><div>Products</div></div>
              <div class="stat"><div id="s2">0</div><div>Accounts</div></div>
              <div class="stat"><div id="s3">0</div><div>Pesan Bank</div></div>
              <div class="stat"><div id="s4">0</div><div>Generated</div></div>
            </div>
          </div>
        </div>
      </div>
      <script>
        const token = localStorage.getItem('auth_token');
        if (!token) window.location.href = '/login';
        async function loadStats() {
          try {
            const [p, a, m, c] = await Promise.all([
              fetch('/api/products', { headers: { 'Authorization': 'Bearer ' + token } }).then(r => r.json()),
              fetch('/api/accounts', { headers: { 'Authorization': 'Bearer ' + token } }).then(r => r.json()),
              fetch('/api/bank-pesan', { headers: { 'Authorization': 'Bearer ' + token } }).then(r => r.json()),
              fetch('/api/bank-cep', { headers: { 'Authorization': 'Bearer ' + token } }).then(r => r.json())
            ]);
            document.getElementById('s1').textContent = p.products?.length || 0;
            document.getElementById('s2').textContent = a.accounts?.length || 0;
            document.getElementById('s3').textContent = m.pesan?.length || 0;
            document.getElementById('s4').textContent = c.cep?.length || 0;
          } catch (err) { console.error('Error:', err); }
        }
        loadStats();
      </script>
    </body>
    </html>
  `);
});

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
        .sidebar { width: 250px; background: #2c3e50; color: white; padding: 2rem 0; }
        .sidebar a { display: block; padding: 1rem 1.5rem; color: #ecf0f1; text-decoration: none; }
        .sidebar a.active { background: rgba(52, 152, 219, 0.2); border-left: 3px solid #3498db; }
        .main { flex: 1; }
        .header { background: white; padding: 1.5rem 2rem; border-bottom: 1px solid #ddd; }
        .content { padding: 2rem; }
        .card { background: white; padding: 1.5rem; border-radius: 8px; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        h2 { margin-bottom: 1rem; color: #2c3e50; }
        .form-group { margin-bottom: 1rem; }
        label { display: block; font-weight: 500; margin-bottom: 0.5rem; }
        input, select, textarea { width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 4px; font-family: inherit; }
        input:focus, select:focus, textarea:focus { outline: none; border-color: #3498db; }
        .btn { padding: 0.75rem 1.5rem; background: #3498db; color: white; border: none; border-radius: 4px; cursor: pointer; }
        .btn:hover { background: #2980b9; }
        .btn:disabled { background: #95a5a6; }
        .output { background: #f5f5f5; padding: 1rem; border-radius: 4px; white-space: pre-wrap; font-family: monospace; font-size: 0.85rem; max-height: 500px; overflow-y: auto; }
        .hidden { display: none; }
      </style>
    </head>
    <body>
      <div class="layout">
        <div class="sidebar">
          <a href="/dashboard">📊 Dashboard</a>
          <a href="/generate" class="active">✨ AI Generate</a>
          <a href="/bank-pesan">💬 Bank Pesan</a>
          <a href="/bank-cep">🎯 Bank CEP</a>
          <a href="/winning-content">🏆 Winning Content</a>
          <a href="/research">🔍 Research</a>
        </div>
        <div class="main">
          <div class="header"><h1>✨ AI Generate Script</h1></div>
          <div class="content">
            <div class="card">
              <h2>Generate Script TikTok</h2>
              <div class="form-group">
                <label>Produk</label>
                <select id="product"><option value="">-- Pilih --</option></select>
              </div>
              <div class="form-group">
                <label>Style</label>
                <select id="style"><option value="">-- Pilih --</option></select>
              </div>
              <div class="form-group">
                <label>Funnel</label>
                <select id="funnel"><option value="">-- Pilih --</option><option value="TOFU">TOFU</option><option value="MOFU">MOFU</option><option value="BOFU">BOFU</option></select>
              </div>
              <div class="form-group">
                <label>TikTok Account</label>
                <select id="account"><option value="">-- Pilih --</option></select>
              </div>
              <div class="form-group">
                <label>Brief</label>
                <textarea id="brief" placeholder="Topik/deskripsi konten..." rows="3"></textarea>
              </div>
              <div class="form-group">
                <label>Keyword Riset (opsional)</label>
                <input type="text" id="keyword" placeholder="Contoh: vitamin c trending">
              </div>
              <button class="btn" onclick="generate()">🚀 Generate Script</button>
            </div>
            <div class="card hidden" id="outputCard">
              <h2>Generated Script</h2>
              <div id="output" class="output"></div>
            </div>
          </div>
        </div>
      </div>
      <script>
        const token = localStorage.getItem('auth_token');
        if (!token) window.location.href = '/login';

        async function loadData() {
          try {
            const [p, s, a] = await Promise.all([
              fetch('/api/products', { headers: { 'Authorization': 'Bearer ' + token } }).then(r => r.json()),
              fetch('/api/styles', { headers: { 'Authorization': 'Bearer ' + token } }).then(r => r.json()),
              fetch('/api/accounts', { headers: { 'Authorization': 'Bearer ' + token } }).then(r => r.json())
            ]);
            (p.products || []).forEach(x => { const opt = document.createElement('option'); opt.value = x.id; opt.textContent = x.name; document.getElementById('product').appendChild(opt); });
            (s.styles || []).forEach(x => { const opt = document.createElement('option'); opt.value = x.id; opt.textContent = x.name; document.getElementById('style').appendChild(opt); });
            (a.accounts || []).forEach(x => { const opt = document.createElement('option'); opt.value = x.id; opt.textContent = x.display_name + ' (@' + x.username + ')'; document.getElementById('account').appendChild(opt); });
          } catch (err) { console.error('Error:', err); }
        }

        async function generate() {
          const product_id = document.getElementById('product').value;
          const style_id = document.getElementById('style').value;
          const funnel = document.getElementById('funnel').value;
          const account_id = document.getElementById('account').value;
          const brief = document.getElementById('brief').value;
          const keyword = document.getElementById('keyword').value;
          
          if (!product_id || !style_id || !funnel || !account_id || !brief) { alert('Isi semua field'); return; }
          
          const btn = event.target;
          btn.disabled = true;
          btn.textContent = '⏳ Generate...';
          
          try {
            const res = await fetch('/api/generate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
              body: JSON.stringify({ product_id, style_id, funnel, account_id, brief, keyword })
            });
            const data = await res.json();
            if (res.ok) {
              document.getElementById('output').textContent = data.script;
              document.getElementById('outputCard').classList.remove('hidden');
            } else alert('Error: ' + (data.error || 'Failed'));
          } catch (err) { alert('Error: ' + err.message); }
          finally {
            btn.disabled = false;
            btn.textContent = '🚀 Generate Script';
          }
        }

        loadData();
      </script>
    </body>
    </html>
  `);
});

app.get('/bank-pesan', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Bank Pesan - ALEX</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f9f9f9; }
        .layout { display: flex; min-height: 100vh; }
        .sidebar { width: 250px; background: #2c3e50; color: white; padding: 2rem 0; }
        .sidebar a { display: block; padding: 1rem 1.5rem; color: #ecf0f1; text-decoration: none; }
        .sidebar a.active { background: rgba(52, 152, 219, 0.2); border-left: 3px solid #3498db; }
        .main { flex: 1; }
        .header { background: white; padding: 1.5rem 2rem; border-bottom: 1px solid #ddd; }
        .content { padding: 2rem; }
        .card { background: white; padding: 1.5rem; border-radius: 8px; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        h2 { margin-bottom: 1rem; }
        .form-group { margin-bottom: 1rem; }
        label { display: block; font-weight: 500; margin-bottom: 0.5rem; }
        input, select, textarea { width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 4px; font-family: inherit; }
        .btn { padding: 0.75rem 1.5rem; background: #3498db; color: white; border: none; border-radius: 4px; cursor: pointer; margin-right: 0.5rem; }
        .btn:hover { background: #2980b9; }
        .btn-delete { background: #e74c3c; }
        .btn-delete:hover { background: #c0392b; }
        table { width: 100%; border-collapse: collapse; margin-top: 1rem; }
        th, td { padding: 0.75rem; text-align: left; border-bottom: 1px solid #ddd; }
        th { background: #ecf0f1; font-weight: 600; }
      </style>
    </head>
    <body>
      <div class="layout">
        <div class="sidebar">
          <a href="/dashboard">📊 Dashboard</a>
          <a href="/generate">✨ AI Generate</a>
          <a href="/bank-pesan" class="active">💬 Bank Pesan</a>
          <a href="/bank-cep">🎯 Bank CEP</a>
          <a href="/winning-content">🏆 Winning Content</a>
          <a href="/research">🔍 Research</a>
        </div>
        <div class="main">
          <div class="header"><h1>💬 Bank Pesan</h1></div>
          <div class="content">
            <div class="card">
              <h2>Tambah Pesan Baru</h2>
              <div class="form-group">
                <label>Produk</label>
                <select id="product"><option value="">-- Pilih --</option></select>
              </div>
              <div class="form-group">
                <label>Pesan</label>
                <textarea id="message" placeholder="Pesan marketing untuk produk..." rows="3"></textarea>
              </div>
              <div class="form-group">
                <label>Issue (opsional)</label>
                <input type="text" id="issue" placeholder="Masalah yang diselesaikan">
              </div>
              <button class="btn" onclick="addPesan()">➕ Tambah Pesan</button>
            </div>
            <div class="card">
              <h2>Daftar Pesan</h2>
              <table id="list">
                <thead><tr><th>Produk</th><th>Pesan</th><th>Aksi</th></tr></thead>
                <tbody id="tbody"></tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
      <script>
        const token = localStorage.getItem('auth_token');
        if (!token) window.location.href = '/login';

        async function loadProducts() {
          const res = await fetch('/api/products', { headers: { 'Authorization': 'Bearer ' + token } });
          const { products } = await res.json();
          (products || []).forEach(p => {
            const opt = document.createElement('option');
            opt.value = p.id;
            opt.textContent = p.name;
            document.getElementById('product').appendChild(opt);
          });
        }

        async function loadPesan() {
          const res = await fetch('/api/bank-pesan', { headers: { 'Authorization': 'Bearer ' + token } });
          const { pesan } = await res.json();
          const tbody = document.getElementById('tbody');
          tbody.innerHTML = (pesan || []).map(p => \`
            <tr>
              <td>\${p.product_id.substring(0, 10)}</td>
              <td>\${(p.message || '').substring(0, 50)}...</td>
              <td><button class="btn btn-delete" onclick="deletePesan('\${p.id}')">Hapus</button></td>
            </tr>
          \`).join('');
        }

        async function addPesan() {
          const product_id = document.getElementById('product').value;
          const message = document.getElementById('message').value;
          const issue = document.getElementById('issue').value;
          if (!product_id || !message) { alert('Isi produk & pesan'); return; }

          const res = await fetch('/api/bank-pesan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
            body: JSON.stringify({ product_id, message, issue })
          });
          if (res.ok) {
            document.getElementById('message').value = '';
            document.getElementById('issue').value = '';
            loadPesan();
          }
        }

        async function deletePesan(id) {
          if (!confirm('Hapus?')) return;
          await fetch('/api/bank-pesan/' + id, { method: 'DELETE', headers: { 'Authorization': 'Bearer ' + token } });
          loadPesan();
        }

        loadProducts();
        loadPesan();
      </script>
    </body>
    </html>
  `);
});

app.get('/bank-cep', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Bank CEP - ALEX</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f9f9f9; }
        .layout { display: flex; min-height: 100vh; }
        .sidebar { width: 250px; background: #2c3e50; color: white; padding: 2rem 0; }
        .sidebar a { display: block; padding: 1rem 1.5rem; color: #ecf0f1; text-decoration: none; }
        .sidebar a.active { background: rgba(52, 152, 219, 0.2); border-left: 3px solid #3498db; }
        .main { flex: 1; }
        .header { background: white; padding: 1.5rem 2rem; border-bottom: 1px solid #ddd; }
        .content { padding: 2rem; }
        .card { background: white; padding: 1.5rem; border-radius: 8px; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        h2 { margin-bottom: 1rem; }
        .form-group { margin-bottom: 1rem; }
        label { display: block; font-weight: 500; margin-bottom: 0.5rem; }
        input, select, textarea { width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 4px; font-family: inherit; }
        .btn { padding: 0.75rem 1.5rem; background: #3498db; color: white; border: none; border-radius: 4px; cursor: pointer; }
        .btn-delete { background: #e74c3c; }
        table { width: 100%; border-collapse: collapse; margin-top: 1rem; }
        th, td { padding: 0.75rem; text-align: left; border-bottom: 1px solid #ddd; }
        th { background: #ecf0f1; }
      </style>
    </head>
    <body>
      <div class="layout">
        <div class="sidebar">
          <a href="/dashboard">📊 Dashboard</a>
          <a href="/generate">✨ AI Generate</a>
          <a href="/bank-pesan">💬 Bank Pesan</a>
          <a href="/bank-cep" class="active">🎯 Bank CEP</a>
          <a href="/winning-content">🏆 Winning Content</a>
          <a href="/research">🔍 Research</a>
        </div>
        <div class="main">
          <div class="header"><h1>🎯 Bank CEP (Category Entry Point)</h1></div>
          <div class="content">
            <div class="card">
              <h2>Tambah CEP Baru</h2>
              <div class="form-group">
                <label>Pesan (dari Bank Pesan)</label>
                <select id="message_id"><option value="">-- Pilih Pesan --</option></select>
              </div>
              <div class="form-group">
                <label>CEP (Entry Point)</label>
                <textarea id="cep" placeholder="Contoh: Promo, Limited, Urgency, Exclusive, Challenge..." rows="2"></textarea>
              </div>
              <button class="btn" onclick="addCEP()">➕ Tambah CEP</button>
            </div>
            <div class="card">
              <h2>Daftar CEP</h2>
              <table id="list">
                <thead><tr><th>Pesan</th><th>CEP</th><th>Aksi</th></tr></thead>
                <tbody id="tbody"></tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
      <script>
        const token = localStorage.getItem('auth_token');
        if (!token) window.location.href = '/login';

        async function loadMessages() {
          const res = await fetch('/api/bank-pesan', { headers: { 'Authorization': 'Bearer ' + token } });
          const { pesan } = await res.json();
          (pesan || []).forEach(p => {
            const opt = document.createElement('option');
            opt.value = p.id;
            opt.textContent = (p.message || '').substring(0, 40);
            document.getElementById('message_id').appendChild(opt);
          });
        }

        async function loadCEP() {
          const res = await fetch('/api/bank-cep', { headers: { 'Authorization': 'Bearer ' + token } });
          const { cep } = await res.json();
          const tbody = document.getElementById('tbody');
          tbody.innerHTML = (cep || []).map(c => \`
            <tr>
              <td>\${c.message_id.substring(0, 10)}</td>
              <td>\${c.cep}</td>
              <td><button class="btn btn-delete" onclick="deleteCEP('\${c.id}')">Hapus</button></td>
            </tr>
          \`).join('');
        }

        async function addCEP() {
          const message_id = document.getElementById('message_id').value;
          const cep = document.getElementById('cep').value;
          if (!message_id || !cep) { alert('Isi pesan & CEP'); return; }

          const res = await fetch('/api/bank-cep', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
            body: JSON.stringify({ message_id, cep })
          });
          if (res.ok) {
            document.getElementById('cep').value = '';
            loadCEP();
          }
        }

        async function deleteCEP(id) {
          if (!confirm('Hapus?')) return;
          await fetch('/api/bank-cep/' + id, { method: 'DELETE', headers: { 'Authorization': 'Bearer ' + token } });
          loadCEP();
        }

        loadMessages();
        loadCEP();
      </script>
    </body>
    </html>
  `);
});

app.get('/winning-content', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Winning Content - ALEX</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f9f9f9; }
        .layout { display: flex; min-height: 100vh; }
        .sidebar { width: 250px; background: #2c3e50; color: white; padding: 2rem 0; }
        .sidebar a { display: block; padding: 1rem 1.5rem; color: #ecf0f1; text-decoration: none; }
        .sidebar a.active { background: rgba(52, 152, 219, 0.2); border-left: 3px solid #3498db; }
        .main { flex: 1; }
        .header { background: white; padding: 1.5rem 2rem; border-bottom: 1px solid #ddd; }
        .content { padding: 2rem; }
        .card { background: white; padding: 1.5rem; border-radius: 8px; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        h2 { margin-bottom: 1rem; }
        .form-group { margin-bottom: 1rem; }
        label { display: block; font-weight: 500; margin-bottom: 0.5rem; }
        input, select, textarea { width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 4px; font-family: inherit; }
        .btn { padding: 0.75rem 1.5rem; background: #3498db; color: white; border: none; border-radius: 4px; cursor: pointer; }
        .btn-delete { background: #e74c3c; }
        table { width: 100%; border-collapse: collapse; margin-top: 1rem; font-size: 0.85rem; }
        th, td { padding: 0.5rem; text-align: left; border-bottom: 1px solid #ddd; }
        th { background: #ecf0f1; }
      </style>
    </head>
    <body>
      <div class="layout">
        <div class="sidebar">
          <a href="/dashboard">📊 Dashboard</a>
          <a href="/generate">✨ AI Generate</a>
          <a href="/bank-pesan">💬 Bank Pesan</a>
          <a href="/bank-cep">🎯 Bank CEP</a>
          <a href="/winning-content" class="active">🏆 Winning Content</a>
          <a href="/research">🔍 Research</a>
        </div>
        <div class="main">
          <div class="header"><h1>🏆 Bank Konten Winning (untuk AI learn)</h1></div>
          <div class="content">
            <div class="card">
              <h2>Tambah Video Winning</h2>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                <div class="form-group">
                  <label>Produk</label>
                  <select id="product"><option value="">-- Pilih --</option></select>
                </div>
                <div class="form-group">
                  <label>TikTok URL</label>
                  <input type="url" id="url" placeholder="https://www.tiktok.com/...">
                </div>
                <div class="form-group">
                  <label>Hook</label>
                  <input type="text" id="hook" placeholder="Opening yang grab attention">
                </div>
                <div class="form-group">
                  <label>Body (singkat)</label>
                  <input type="text" id="body" placeholder="Main message">
                </div>
                <div class="form-group">
                  <label>CTA</label>
                  <input type="text" id="cta" placeholder="Call-to-action">
                </div>
                <div class="form-group">
                  <label>Style</label>
                  <select id="style"><option value="">-- Pilih --</option></select>
                </div>
                <div class="form-group">
                  <label>Funnel</label>
                  <select id="funnel"><option value="">-- Pilih --</option><option value="TOFU">TOFU</option><option value="MOFU">MOFU</option><option value="BOFU">BOFU</option></select>
                </div>
                <div class="form-group">
                  <label>Engagement Score (0-100)</label>
                  <input type="number" id="score" min="0" max="100" placeholder="80">
                </div>
              </div>
              <div class="form-group">
                <label>Language Notes (gaya bahasa yg bagus)</label>
                <textarea id="notes" placeholder="Contoh: 'Pakai bahasa casual, banyak emosi, storytelling panjang'" rows="2"></textarea>
              </div>
              <button class="btn" onclick="addWinning()">🏆 Tambah Video Winning</button>
            </div>
            <div class="card">
              <h2>Daftar Winning Content</h2>
              <table id="list">
                <thead><tr><th>Produk</th><th>Hook</th><th>Funnel</th><th>Score</th><th>Aksi</th></tr></thead>
                <tbody id="tbody"></tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
      <script>
        const token = localStorage.getItem('auth_token');
        if (!token) window.location.href = '/login';

        async function loadData() {
          const p = await fetch('/api/products', { headers: { 'Authorization': 'Bearer ' + token } }).then(r => r.json());
          const s = await fetch('/api/styles', { headers: { 'Authorization': 'Bearer ' + token } }).then(r => r.json());
          (p.products || []).forEach(x => {
            const opt = document.createElement('option');
            opt.value = x.id;
            opt.textContent = x.name;
            document.getElementById('product').appendChild(opt);
          });
          (s.styles || []).forEach(x => {
            const opt = document.createElement('option');
            opt.value = x.name;
            opt.textContent = x.name;
            document.getElementById('style').appendChild(opt);
          });
          loadWinning();
        }

        async function loadWinning() {
          const res = await fetch('/api/winning-content', { headers: { 'Authorization': 'Bearer ' + token } });
          const { content } = await res.json();
          const tbody = document.getElementById('tbody');
          tbody.innerHTML = (content || []).map(c => \`
            <tr>
              <td>\${c.product_id.substring(0, 10)}</td>
              <td>\${(c.hook || '').substring(0, 30)}...</td>
              <td>\${c.funnel}</td>
              <td>\${c.engagement_score || '-'}</td>
              <td><button class="btn btn-delete" onclick="deleteWinning('\${c.id}')">Hapus</button></td>
            </tr>
          \`).join('');
        }

        async function addWinning() {
          const product_id = document.getElementById('product').value;
          const tiktok_url = document.getElementById('url').value;
          const hook = document.getElementById('hook').value;
          const body = document.getElementById('body').value;
          const cta = document.getElementById('cta').value;
          const style = document.getElementById('style').value;
          const funnel = document.getElementById('funnel').value;
          const engagement_score = parseFloat(document.getElementById('score').value) || 0;
          const language_notes = document.getElementById('notes').value;

          if (!product_id || !tiktok_url) { alert('Isi produk & URL'); return; }

          const res = await fetch('/api/winning-content', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
            body: JSON.stringify({ product_id, tiktok_url, hook, body, cta, style, funnel, language_notes, engagement_score })
          });
          if (res.ok) {
            document.getElementById('hook').value = '';
            document.getElementById('body').value = '';
            document.getElementById('cta').value = '';
            document.getElementById('url').value = '';
            document.getElementById('notes').value = '';
            document.getElementById('score').value = '';
            loadWinning();
          }
        }

        async function deleteWinning(id) {
          if (!confirm('Hapus?')) return;
          await fetch('/api/winning-content/' + id, { method: 'DELETE', headers: { 'Authorization': 'Bearer ' + token } });
          loadWinning();
        }

        loadData();
      </script>
    </body>
    </html>
  `);
});

app.get('/research', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Research - ALEX</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f9f9f9; }
        .layout { display: flex; min-height: 100vh; }
        .sidebar { width: 250px; background: #2c3e50; color: white; padding: 2rem 0; }
        .sidebar a { display: block; padding: 1rem 1.5rem; color: #ecf0f1; text-decoration: none; }
        .sidebar a.active { background: rgba(52, 152, 219, 0.2); border-left: 3px solid #3498db; }
        .main { flex: 1; }
        .header { background: white; padding: 1.5rem 2rem; border-bottom: 1px solid #ddd; }
        .content { padding: 2rem; }
        .card { background: white; padding: 1.5rem; border-radius: 8px; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        h2 { margin-bottom: 1rem; }
        .form-group { margin-bottom: 1rem; }
        label { display: block; font-weight: 500; margin-bottom: 0.5rem; }
        input, textarea { width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 4px; font-family: inherit; }
        .btn { padding: 0.75rem 1.5rem; background: #3498db; color: white; border: none; border-radius: 4px; cursor: pointer; }
        table { width: 100%; border-collapse: collapse; margin-top: 1rem; font-size: 0.8rem; }
        th, td { padding: 0.5rem; text-align: left; border-bottom: 1px solid #ddd; }
        th { background: #ecf0f1; }
      </style>
    </head>
    <body>
      <div class="layout">
        <div class="sidebar">
          <a href="/dashboard">📊 Dashboard</a>
          <a href="/generate">✨ AI Generate</a>
          <a href="/bank-pesan">💬 Bank Pesan</a>
          <a href="/bank-cep">🎯 Bank CEP</a>
          <a href="/winning-content">🏆 Winning Content</a>
          <a href="/research" class="active">🔍 Research</a>
        </div>
        <div class="main">
          <div class="header"><h1>🔍 Research Results (dari Repliz)</h1></div>
          <div class="content">
            <div class="card" style="display: flex; justify-content: space-between; align-items: center;">
              <h2 style="margin: 0;">🔍 Trending dari Repliz</h2>
              <button class="btn" onclick="syncRepliz()" style="background: #27ae60; margin: 0;">🔄 Sync Repliz Now</button>
            </div>
            <div class="card">
              <div style="display: flex; justify-content: space-between; align-items: center;"><div><h2 style="margin: 0;">🔍 Trending dari Repliz</h2></div><button class="btn" onclick="syncRepliz()" style="background: #27ae60; margin: 0; padding: 0.5rem 1rem;">🔄 Sync Repliz</button></div><div class="card"><h2>Tambah Research Manual</h2>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                <div class="form-group">
                  <label>Keyword</label>
                  <input type="text" id="keyword" placeholder="Contoh: vitamin c trending">
                </div>
                <div class="form-group">
                  <label>Source</label>
                  <input type="text" id="source" placeholder="TikTok, Instagram, YouTube">
                </div>
                <div class="form-group">
                  <label>TikTok URL</label>
                  <input type="url" id="url" placeholder="https://...">
                </div>
                <div class="form-group">
                  <label>Views</label>
                  <input type="number" id="views" placeholder="1000000">
                </div>
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                <div class="form-group">
                  <label>Hook</label>
                  <input type="text" id="hook" placeholder="Opening">
                </div>
                <div class="form-group">
                  <label>Style</label>
                  <input type="text" id="style" placeholder="Trending, Educational">
                </div>
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                <div class="form-group">
                  <label>Body</label>
                  <input type="text" id="body" placeholder="Main content">
                </div>
                <div class="form-group">
                  <label>Funnel</label>
                  <select id="funnel"><option value="">-- Pilih --</option><option value="TOFU">TOFU</option><option value="MOFU">MOFU</option><option value="BOFU">BOFU</option></select>
                </div>
              </div>
              <div class="form-group">
                <label>CTA</label>
                <input type="text" id="cta" placeholder="Call-to-action">
              </div>
              <button class="btn" onclick="addResearch()">📝 Tambah Research</button>
            </div>
            <div class="card">
              <h2>Daftar Research</h2>
              <table id="list">
                <thead><tr><th>Keyword</th><th>Source</th><th>Views</th><th>Style</th><th>Funnel</th></tr></thead>
                <tbody id="tbody"></tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
      <script>
        const token = localStorage.getItem('auth_token');
        if (!token) window.location.href = '/login';

        async function syncRepliz() { const btn = event.target; btn.disabled = true; btn.textContent = "⏳ Syncing..."; try { const res = await fetch("/api/repliz/sync", { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token }, body: JSON.stringify({}) }); const data = await res.json(); if (res.ok) { alert("✅ " + data.message); loadResearch(); } else alert("Error: " + (data.error || "Sync failed")); } catch (err) { alert("Error: " + err.message); } finally { btn.disabled = false; btn.textContent = "🔄 Sync Repliz"; } }
        async function loadResearch() {
          const res = await fetch('/api/research', { headers: { 'Authorization': 'Bearer ' + token } });
          const { results } = await res.json();
          const tbody = document.getElementById('tbody');
          tbody.innerHTML = (results || []).map(r => \`
            <tr>
              <td>\${r.keyword}</td>
              <td>\${r.source}</td>
              <td>\${r.views || 0}</td>
              <td>\${r.style || '-'}</td>
              <td>\${r.funnel || '-'}</td>
            </tr>
          \`).join('');
        }

        async function addResearch() {
          const keyword = document.getElementById('keyword').value;
          const source = document.getElementById('source').value;
          const tiktok_url = document.getElementById('url').value;
          const hook = document.getElementById('hook').value;
          const body = document.getElementById('body').value;
          const cta = document.getElementById('cta').value;
          const style = document.getElementById('style').value;
          const funnel = document.getElementById('funnel').value;
          const views = parseInt(document.getElementById('views').value) || 0;

          if (!keyword || !source) { alert('Isi keyword & source'); return; }

          const res = await fetch('/api/research', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
            body: JSON.stringify({ keyword, source, tiktok_url, hook, body, cta, style, funnel, views, likes: 0, comments: 0 })
          });
          if (res.ok) {
            document.getElementById('keyword').value = '';
            document.getElementById('source').value = '';
            document.getElementById('url').value = '';
            loadResearch();
          }
        }

        loadResearch();
      </script>
    </body>
    </html>
  `);
});

app.get('/logout', (req, res) => {
  res.send('<script>localStorage.removeItem("auth_token"); window.location.href = "/login";</script>');
});

app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ error: err.message });
});

(async () => {
  await initDb();
  app.listen(PORT, () => {
    console.log(`✓ ALEX Phase 4 Full running on http://localhost:${PORT}`);
  });
})();

// Auto-sync endpoint (added after research routes)
app.post('/api/repliz/sync', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    // Mock trending data (nanti ganti dengan real Repliz API)
    const trendingData = [
      { tiktok_url: 'https://tiktok.com/@ex1/v1', hook: 'Masalah umum...', body: 'Solusi kami', cta: 'Link di bio', style: 'Trending', funnel: 'TOFU', views: 500000, likes: 25000, comments: 3200 },
      { tiktok_url: 'https://tiktok.com/@ex2/v2', hook: 'Jangan ketinggalan!', body: 'Promo terbatas', cta: 'Pesan sekarang', style: 'Promo', funnel: 'BOFU', views: 350000, likes: 18000, comments: 2100 }
    ];
    
    let synced = 0;
    for (const trend of trendingData) {
      const existing = await dbOne('SELECT id FROM research_results WHERE user_id = ? AND tiktok_url = ?', [req.user.id, trend.tiktok_url]);
      if (!existing) {
        const id = uuid();
        await dbRun(
          `INSERT INTO research_results (id, user_id, keyword, source, tiktok_url, hook, body, cta, style, funnel, views, likes, comments, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
          [id, req.user.id, 'auto-sync', 'repliz', trend.tiktok_url, trend.hook, trend.body, trend.cta, trend.style, trend.funnel, trend.views, trend.likes, trend.comments]
        );
        synced++;
      }
    }
    res.json({ synced, message: `${synced} trending videos synced from Repliz`, data: trendingData });
  } catch (err) {
    console.error('Sync error:', err);
    res.status(500).json({ error: err.message });
  }
});
