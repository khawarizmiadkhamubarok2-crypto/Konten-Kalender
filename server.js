const express = require('express');
const { createClient } = require('@libsql/client');
const bcryptjs = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const { v4: uuid } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3006;
const JWT_SECRET = 'phase3-secret';

const libsqlClient = createClient({ url: 'file:./alex.db' });

app.use(express.json());

async function initDb() {
  const sql = fs.readFileSync(path.join(__dirname, 'src/db/init.sql'), 'utf-8');
  const statements = sql.split(';').filter(s => s.trim());
  for (const stmt of statements) {
    try {
      await libsqlClient.execute(stmt);
    } catch (e) {}
  }
  console.log('✓ DB ready');
}

async function dbOne(q, p = []) { return (await libsqlClient.execute({ sql: q, args: p })).rows?.[0]; }
async function dbAll(q, p = []) { return (await libsqlClient.execute({ sql: q, args: p })).rows || []; }
async function dbRun(q, p = []) { return libsqlClient.execute({ sql: q, args: p }); }

function hashPassword(pwd) { return bcryptjs.hashSync(pwd, 10); }
function verifyPassword(pwd, hash) { return bcryptjs.compareSync(pwd, hash); }
function createToken(payload) { return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' }); }

app.use((req, res, next) => {
  const token = req.cookies?.auth_token || req.headers.authorization?.split(' ')[1];
  req.user = null;
  if (token) try { req.user = jwt.verify(token, JWT_SECRET); } catch (e) {}
  next();
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.get('/', (req, res) => res.redirect('/login'));

app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'Missing fields' });
    const existing = await dbOne('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) return res.status(409).json({ error: 'Email already registered' });
    const userId = uuid();
    const hash = hashPassword(password);
    const now = new Date().toISOString();
    await dbRun('INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [userId, email, name, hash, 'content_planner', now, now]);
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
    if (!email || !password) return res.status(400).json({ error: 'Missing fields' });
    const user = await dbOne('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    if (!verifyPassword(password, user.password_hash)) return res.status(401).json({ error: 'Invalid credentials' });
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

app.get('/api/products', async (req, res) => {
  try {
    const products = await dbAll('SELECT p.*, b.name as brand_name FROM products p LEFT JOIN brands b ON p.brand_id = b.id');
    const formatted = products.map(p => ({ id: p.id, name: p.name, brand: p.brand_name || 'Unknown', variant: p.variant, price: p.price }));
    res.json({ products: formatted });
  } catch (err) {
    console.error('Get products error:', err);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

app.post('/api/products', async (req, res) => {
  try {
    const { name, variant, brand: brandName, price } = req.body;
    if (!name || !brandName) return res.status(400).json({ error: 'Name and brand required' });
    let brand = await dbOne('SELECT id FROM brands WHERE name = ?', [brandName]);
    if (!brand) {
      const brandId = uuid();
      await dbRun('INSERT INTO brands (id, workspace_id, name) VALUES (?, ?, ?)', [brandId, 'default-ws', brandName]);
      brand = { id: brandId };
    }
    const productId = uuid();
    const now = new Date().toISOString();
    await dbRun('INSERT INTO products (id, brand_id, workspace_id, name, variant, price, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [productId, brand.id, 'default-ws', name, variant || null, price || null, now, now]);
    res.status(201).json({ id: productId, name, brand: brandName });
  } catch (err) {
    console.error('Post product error:', err);
    res.status(500).json({ error: 'Failed to create product' });
  }
});

app.delete('/api/products/:id', async (req, res) => {
  try {
    await dbRun('DELETE FROM products WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error('Delete product error:', err);
    res.status(500).json({ error: 'Failed to delete product' });
  }
});

// PHASE 3: Styles
app.get('/api/styles', async (req, res) => {
  try {
    const styles = await dbAll('SELECT * FROM content_styles WHERE workspace_id = ? ORDER BY created_at DESC', ['default-ws']);
    res.json({ styles: styles || [] });
  } catch (err) {
    console.error('Get styles error:', err);
    res.status(500).json({ error: 'Failed to fetch styles' });
  }
});

app.post('/api/styles', async (req, res) => {
  try {
    const { name, description } = req.body;
    if (!name) return res.status(400).json({ error: 'Name required' });
    const styleId = uuid();
    console.log('[POST /api/styles] Creating:', { styleId, name, description });
    await dbRun('INSERT INTO content_styles (id, workspace_id, name, description) VALUES (?, ?, ?, ?)',
      [styleId, 'default-ws', name, description || '']);
    console.log('[POST /api/styles] ✓ Created');
    res.status(201).json({ id: styleId, name, description: description || '' });
  } catch (err) {
    console.error('[POST /api/styles] Error:', err.message);
    res.status(500).json({ error: 'Failed to create style: ' + err.message });
  }
});

app.put('/api/styles/:id', async (req, res) => {
  try {
    const { name, description } = req.body;
    await dbRun('UPDATE content_styles SET name = ?, description = ? WHERE id = ?',
      [name, description || '', req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error('Update style error:', err);
    res.status(500).json({ error: 'Failed to update style' });
  }
});

app.delete('/api/styles/:id', async (req, res) => {
  try {
    await dbRun('DELETE FROM content_styles WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error('Delete style error:', err);
    res.status(500).json({ error: 'Failed to delete style' });
  }
});

// PHASE 3: Accounts
app.get('/api/accounts', async (req, res) => {
  try {
    const accounts = await dbAll('SELECT id, name, handle FROM tiktok_accounts WHERE workspace_id = ? ORDER BY created_at DESC', ['default-ws']);
    res.json({ accounts: accounts || [] });
  } catch (err) {
    console.error('Get accounts error:', err);
    res.status(500).json({ error: 'Failed to fetch accounts' });
  }
});

app.post('/api/accounts', async (req, res) => {
  try {
    const { username, display_name } = req.body;
    if (!username) return res.status(400).json({ error: 'Username required' });
    const accountId = uuid();
    console.log('[POST /api/accounts] Creating:', { accountId, username, display_name });
    await dbRun('INSERT INTO tiktok_accounts (id, workspace_id, name, handle) VALUES (?, ?, ?, ?)',
      [accountId, 'default-ws', display_name || username, username]);
    console.log('[POST /api/accounts] ✓ Created');
    res.status(201).json({ id: accountId, username, display_name: display_name || username });
  } catch (err) {
    console.error('[POST /api/accounts] Error:', err.message);
    res.status(500).json({ error: 'Failed to create account: ' + err.message });
  }
});

app.delete('/api/accounts/:id', async (req, res) => {
  try {
    await dbRun('DELETE FROM tiktok_accounts WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error('Delete account error:', err);
    res.status(500).json({ error: 'Failed to delete account' });
  }
});

app.get('/api/scripts', async (req, res) => { res.json({ scripts: [] }); });
app.get('/api/ceps', async (req, res) => { res.json({ ceps: [] }); });

app.get('/api/stats', async (req, res) => {
  try {
    const totalProducts = await dbOne('SELECT COUNT(*) as cnt FROM products');
    res.json({ totalContent: totalProducts?.cnt || 0, inPlan: 0, approved: 0, needReview: 0 });
  } catch (err) {
    res.json({ totalContent: 0, inPlan: 0, approved: 0, needReview: 0 });
  }
});

// Pages (HTML inline)
app.get('/login', (req, res) => {
  res.send(`<!DOCTYPE html><html><head><title>ALEX Login</title><style>body{font-family:system-ui;margin:0}.container{display:flex;height:100vh;align-items:center;justify-content:center;background:linear-gradient(135deg,#e0e7ff,#dbeafe)}.box{background:white;padding:2rem;border-radius:.5rem;box-shadow:0 10px 25px rgba(0,0,0,.1);width:100%;max-width:20rem}h1{text-align:center;color:#4f46e5}p{text-align:center;color:#666;font-size:.875rem}.form-group{margin:1rem 0}label{display:block;font-size:.875rem;font-weight:500;margin-bottom:.5rem}input{width:100%;padding:.5rem;border:1px solid #d1d5db;border-radius:.375rem}button{width:100%;padding:.5rem;background:#4f46e5;color:white;border:none;border-radius:.375rem;cursor:pointer}button:hover{background:#4338ca}.link{text-align:center;margin-top:1rem;font-size:.875rem}.link a{color:#4f46e5;text-decoration:none}</style></head><body><div class="container"><div class="box"><h1>ALEX</h1><p>AI Content Management System</p><form id="form"><div class="form-group"><label>Email</label><input type="email" name="email" required value="test@example.com"></div><div class="form-group"><label>Kata Sandi</label><input type="password" name="password" required value="password123"></div><button type="submit">Masuk</button></form><div class="link">Belum punya akun? <a href="/register">Daftar</a></div></div></div><script>document.getElementById('form').onsubmit=async(e)=>{e.preventDefault();const res=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:e.target.email.value,password:e.target.password.value})});if(res.ok)window.location.href='/dashboard';else alert('Login failed')}</script></body></html>`);
});

app.get('/register', (req, res) => {
  res.send(`<!DOCTYPE html><html><head><title>ALEX Register</title><style>body{font-family:system-ui;margin:0}.container{display:flex;height:100vh;align-items:center;justify-content:center;background:linear-gradient(135deg,#e0e7ff,#dbeafe)}.box{background:white;padding:2rem;border-radius:.5rem;box-shadow:0 10px 25px rgba(0,0,0,.1);width:100%;max-width:20rem}h1{text-align:center;color:#4f46e5}p{text-align:center;color:#666;font-size:.875rem}.form-group{margin:1rem 0}label{display:block;font-size:.875rem;font-weight:500;margin-bottom:.5rem}input{width:100%;padding:.5rem;border:1px solid #d1d5db;border-radius:.375rem}button{width:100%;padding:.5rem;background:#4f46e5;color:white;border:none;border-radius:.375rem;cursor:pointer}button:hover{background:#4338ca}.link{text-align:center;margin-top:1rem;font-size:.875rem}.link a{color:#4f46e5;text-decoration:none}</style></head><body><div class="container"><div class="box"><h1>ALEX</h1><p>Daftar Akun Baru</p><form id="form"><div class="form-group"><label>Nama</label><input type="text" name="name" required></div><div class="form-group"><label>Email</label><input type="email" name="email" required></div><div class="form-group"><label>Kata Sandi</label><input type="password" name="password" required></div><button type="submit">Daftar</button></form><div class="link">Sudah punya akun? <a href="/login">Masuk</a></div></div></div><script>document.getElementById('form').onsubmit=async(e)=>{e.preventDefault();const res=await fetch('/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:e.target.name.value,email:e.target.email.value,password:e.target.password.value})});if(res.ok)alert('Akun dibuat!'),location.href='/login';else alert('Error')}</script></body></html>`);
});

app.get('/dashboard', (req, res) => {
  res.send(`<!DOCTYPE html><html><head><title>ALEX Dashboard</title><style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:system-ui;background:#f9fafb}.layout{display:flex;height:100vh}.sidebar{width:16rem;background:white;border-right:1px solid #e5e7eb;padding:1.5rem;overflow-y:auto}.sidebar h1{color:#4f46e5;margin-bottom:1rem}.menu{list-style:none}.menu li{margin:.5rem 0}.menu a{display:block;padding:.75rem;color:#666;text-decoration:none;border-radius:.375rem;cursor:pointer}.menu a:hover{background:#f3f4f6;color:#4f46e5}.main{flex:1;padding:2rem;overflow-y:auto}.header{display:flex;justify-content:space-between;align-items:center;margin-bottom:2rem}.logout-btn{padding:.5rem 1rem;background:#ef4444;color:white;border:none;border-radius:.375rem;cursor:pointer}.card{background:white;padding:1.5rem;border-radius:.5rem;border-left:4px solid #4f46e5;box-shadow:0 1px 3px rgba(0,0,0,.1);margin-bottom:1rem}.card .value{font-size:2rem;font-weight:bold}</style></head><body><div class="layout"><div class="sidebar"><h1>ALEX</h1><ul class="menu"><li><a href="/dashboard">📊 Ringkasan</a></li><li><a href="/kalender">📅 Kalender Konten</a></li><li><a href="/dashboard/generate">✨ AI Generate</a></li><li><a href="/dashboard/riset">🔍 Riset TikTok</a></li><li><a href="/dashboard/scripts">📝 Bank Script</a></li><li><a href="/dashboard/pesan-cep">💬 Pesan & CEP</a></li><li><a href="/dashboard/produk">🏷️ Produk & Brand</a></li><li><a href="/dashboard/referensi">📚 Referensi</a></li><li><a href="/dashboard/analitik">📈 Analitik</a></li><li><a href="/dashboard/pengaturan">⚙️ Pengaturan</a></li></ul></div><div class="main"><div class="header"><h2>Dashboard</h2><button class="logout-btn" onclick="logout()">Keluar</button></div><div class="card"><h3>Total Konten</h3><div class="value" id="total">0</div></div><div class="card"><h3>Dalam Plan</h3><div class="value" id="plan">0</div></div><div class="card"><h3>Disetujui</h3><div class="value" id="approved">0</div></div><div class="card"><h3>Menunggu Review</h3><div class="value" id="review">0</div></div></div></div><script>async function load(){const res=await fetch('/api/stats');const data=await res.json();document.getElementById('total').textContent=data.totalContent||0;document.getElementById('plan').textContent=data.inPlan||0;document.getElementById('approved').textContent=data.approved||0;document.getElementById('review').textContent=data.needReview||0}async function logout(){await fetch('/api/auth/logout',{method:'POST'});window.location.href='/login'}load()</script></body></html>`);
});

app.get('/kalender', (req, res) => {
  res.sendFile(__dirname + '/kalender-page.html');
});

app.get('/dashboard/pengaturan', (req, res) => {
  res.send(`<!DOCTYPE html><html><head><title>Pengaturan - ALEX</title><style>body{font-family:system-ui;background:#f9fafb;padding:2rem}.back a{color:#4f46e5;text-decoration:none;margin-bottom:2rem;display:block}h2{margin-bottom:1.5rem}.section{background:white;padding:2rem;border-radius:.5rem;margin-bottom:2rem;box-shadow:0 1px 3px rgba(0,0,0,.1)}.form-group{margin:1rem 0}label{display:block;font-weight:500;margin-bottom:.5rem}input,textarea{width:100%;padding:.5rem;border:1px solid #d1d5db;border-radius:.375rem;font-family:system-ui}.btn{padding:.5rem 1rem;background:#4f46e5;color:white;border:none;border-radius:.375rem;cursor:pointer;margin-right:.5rem}.btn:hover{background:#4338ca}.btn-delete{background:#ef4444}.btn-delete:hover{background:#dc2626}table{width:100%;border-collapse:collapse;margin-top:2rem}th,td{padding:.75rem;text-align:left;border-bottom:1px solid #e5e7eb}th{background:#f9fafb;font-weight:600}</style></head><body><div class="back"><a href="/dashboard">← Kembali ke Dashboard</a></div><h2>⚙️ Pengaturan</h2><div class="section"><h3>Style Konten</h3><div class="form-group"><label>Nama Style</label><input type="text" id="styleName" placeholder="Contoh: Comedy"></div><div class="form-group"><label>Deskripsi</label><textarea id="styleDesc" placeholder="Deskripsi singkat..."></textarea></div><button class="btn" onclick="addStyle()">Tambah Style</button><table><thead><tr><th>Nama</th><th>Deskripsi</th><th>Aksi</th></tr></thead><tbody id="styleList"></tbody></table></div><div class="section"><h3>Akun TikTok</h3><div class="form-group"><label>Username</label><input type="text" id="accountUsername" placeholder="@username"></div><div class="form-group"><label>Nama Tampilan</label><input type="text" id="accountName" placeholder="Nama lengkap"></div><button class="btn" onclick="addAccount()">Tambah Akun</button><table><thead><tr><th>Username</th><th>Nama</th><th>Aksi</th></tr></thead><tbody id="accountList"></tbody></table></div><script>async function loadStyles(){const res=await fetch('/api/styles');const data=await res.json();const html=(data.styles||[]).map(s=>\`<tr><td>\${s.name}</td><td>\${s.description||'-'}</td><td><button class="btn btn-delete" onclick="deleteStyle('\${s.id}')">Hapus</button></td></tr>\`).join('');document.getElementById('styleList').innerHTML=html||'<tr><td colspan="3">Tidak ada</td></tr>'}async function loadAccounts(){const res=await fetch('/api/accounts');const data=await res.json();const html=(data.accounts||[]).map(a=>\`<tr><td>\${a.handle}</td><td>\${a.name}</td><td><button class="btn btn-delete" onclick="deleteAccount('\${a.id}')">Hapus</button></td></tr>\`).join('');document.getElementById('accountList').innerHTML=html||'<tr><td colspan="3">Tidak ada</td></tr>'}async function addStyle(){const name=document.getElementById('styleName').value;const desc=document.getElementById('styleDesc').value;if(!name){alert('Nama required');return}const res=await fetch('/api/styles',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,description:desc})});if(res.ok){document.getElementById('styleName').value='';document.getElementById('styleDesc').value='';loadStyles()}else{const data=await res.json();alert('Error: '+data.error)}}async function deleteStyle(id){if(confirm('Hapus?')){await fetch('/api/styles/'+id,{method:'DELETE'});loadStyles()}}async function addAccount(){const username=document.getElementById('accountUsername').value;const display_name=document.getElementById('accountName').value;if(!username){alert('Username required');return}const res=await fetch('/api/accounts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,display_name})});if(res.ok){document.getElementById('accountUsername').value='';document.getElementById('accountName').value='';loadAccounts()}else{const data=await res.json();alert('Error: '+data.error)}}async function deleteAccount(id){if(confirm('Hapus?')){await fetch('/api/accounts/'+id,{method:'DELETE'});loadAccounts()}}loadStyles();loadAccounts()</script></body></html>`);
});

app.get('/dashboard/scripts', (req, res) => {
  res.send(`<!DOCTYPE html><html><head><title>Bank Script</title><style>body{font-family:system-ui;padding:2rem}a{color:#4f46e5}table{width:100%;border-collapse:collapse;margin-top:1rem}th,td{padding:.75rem;border-bottom:1px solid #e5e7eb}th{background:#f9fafb;font-weight:600}</style></head><body><a href="/dashboard">← Kembali</a><h2>📝 Bank Script</h2><table><thead><tr><th>Hook</th><th>Body</th></tr></thead><tbody id="list"></tbody></table><script>fetch('/api/scripts').then(r=>r.json()).then(d=>{document.getElementById('list').innerHTML=(d.scripts||[]).map(s=>\`<tr><td>\${s.hook||'-'}</td><td>\${s.body||'-'}</td></tr>\`).join('')||'<tr><td colspan="2">Belum ada</td></tr>'})</script></body></html>`);
});

app.get('/dashboard/pesan-cep', (req, res) => {
  res.send(`<!DOCTYPE html><html><head><title>Bank Pesan & CEP</title><style>body{font-family:system-ui;padding:2rem}a{color:#4f46e5}table{width:100%;border-collapse:collapse;margin-top:1rem}th,td{padding:.75rem;border-bottom:1px solid #e5e7eb}th{background:#f9fafb;font-weight:600}</style></head><body><a href="/dashboard">← Kembali</a><h2>💬 Bank Pesan & CEP</h2><table><thead><tr><th>Pesan</th><th>CEP</th></tr></thead><tbody id="list"></tbody></table><script>fetch('/api/ceps').then(r=>r.json()).then(d=>{document.getElementById('list').innerHTML=(d.ceps||[]).map(c=>\`<tr><td>\${c.message||'-'}</td><td>\${c.cep||'-'}</td></tr>\`).join('')||'<tr><td colspan="2">Belum ada</td></tr>'})</script></body></html>`);
});



// Phase 4: AI Generate + Repliz
const accessKey = process.env.REPLIZ_ACCESS_KEY || '7851847251';
const secretKey = process.env.REPLIZ_SECRET_KEY || 'pM1V2tOBAN5tctFAN0V4Y00YS3fIT7WF';
const replizAuth = Buffer.from(`${accessKey}:${secretKey}`).toString('base64');

app.get('/api/repliz/accounts', async (req, res) => {
  try {
    res.json({ accounts: [] });
    res.json({ accounts: [] });
    res.json({ accounts: [] });
    res.json({ accounts: [] });
  } catch (err) {
    console.error('Repliz error:', err.message);
    res.status(500).json({ error: 'Repliz API failed' });
  }
});

app.post('/api/generate', async (req, res) => {
  try {
    const { product, style, funnel, account, brief } = req.body;
    if (!product || !style || !funnel || !account || !brief) {
      return res.status(400).json({ error: 'Missing fields' });
    }
    const script = `[${funnel}] ${brief}\n\nHook: Apakah ${brief.toLowerCase()}?\n\nBody: Produk ini membantu karena...\n\nCTA: Pesan sekarang di link bio!`;
    res.json({ script, status: 'generated' });
  } catch (err) {
    console.error('Generate error:', err);
    res.status(500).json({ error: 'Failed to generate' });
  }
});

app.get('/dashboard/generate', (req, res) => {
  res.send(`<!DOCTYPE html><html><head><title>AI Generate - ALEX</title><style>body{font-family:system-ui;background:#f9fafb;padding:2rem}.back a{color:#4f46e5;margin-bottom:2rem;display:block}.section{background:white;padding:2rem;border-radius:.5rem;margin-bottom:2rem}.form-group{margin:1rem 0}label{display:block;font-weight:500;margin-bottom:.5rem}select,textarea{width:100%;padding:.5rem;border:1px solid #d1d5db;border-radius:.375rem;font-family:system-ui}.btn{padding:.5rem 1rem;background:#4f46e5;color:white;border:none;border-radius:.375rem;cursor:pointer}.output{background:#f3f4f6;padding:1.5rem;border-radius:.5rem;margin-top:2rem}pre{background:#1f2937;color:#e5e7eb;padding:1rem;border-radius:.375rem;overflow-x:auto}</style></head><body><div class="back"><a href="/dashboard">← Kembali</a></div><h2>✨ AI Generate</h2><div class="section"><h3>Buat Script</h3><div class="form-group"><label>Produk</label><select id="product"><option>-- Pilih --</option></select></div><div class="form-group"><label>Style</label><select id="style"><option>-- Pilih --</option></select></div><div class="form-group"><label>Funnel</label><select id="funnel"><option value="TOFU">TOFU</option><option value="MOFU">MOFU</option><option value="BOFU">BOFU</option></select></div><div class="form-group"><label>Account</label><select id="account"><option>-- Pilih --</option></select></div><div class="form-group"><label>Brief</label><textarea id="brief" placeholder="Topik..." rows="3"></textarea></div><button class="btn" onclick="generate()">Generate</button></div><div id="result"></div><script>async function loadProducts(){const res=await fetch('/api/products');const data=await res.json();(data.products||[]).forEach(p=>{const opt=document.createElement('option');opt.value=p.id;opt.text=p.name;document.getElementById('product').appendChild(opt)})}async function loadStyles(){const res=await fetch('/api/styles');const data=await res.json();(data.styles||[]).forEach(s=>{const opt=document.createElement('option');opt.value=s.id;opt.text=s.name;document.getElementById('style').appendChild(opt)})}async function loadAccounts(){const res=await fetch('/api/accounts');const data=await res.json();(data.accounts||[]).forEach(a=>{const opt=document.createElement('option');opt.value=a.id;opt.text=a.handle||a.name;document.getElementById('account').appendChild(opt)})}async function generate(){const product=document.getElementById('product').value;const style=document.getElementById('style').value;const funnel=document.getElementById('funnel').value;const account=document.getElementById('account').value;const brief=document.getElementById('brief').value;if(!product||!style||!account||!brief){alert('Semua field required');return}const res=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({product,style,funnel,account,brief})});const data=await res.json();if(res.ok){document.getElementById('result').innerHTML=\`<div class="output"><h3>Generated Script</h3><pre>\${data.script}</pre></div>\`}else alert('Error')}loadProducts();loadStyles();loadAccounts()</script></body></html>`);
});

app.listen(PORT, async () => {
  await initDb();
  console.log(`\n✓ ALEX Phase 4 running on http://localhost:${PORT}`);
  console.log('  → Login: http://localhost:' + PORT + '/login');
  console.log('  → AI Generate: http://localhost:' + PORT + '/dashboard/generate');
});
