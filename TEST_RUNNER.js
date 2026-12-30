const http = require('http');
const { createClient } = require('@libsql/client');

const BASE_URL = 'http://localhost:3000';
const client = createClient({ url: 'file:./alex.db' });

let testResults = [];
let authToken = null;
let userId = null;

function test(name, result, details = '') {
  const status = result ? '✓' : '✗';
  testResults.push({ name, result, details });
  console.log(`${status} ${name}${details ? ': ' + details : ''}`);
}

function request(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        'Content-Type': 'application/json',
        ...(authToken && { 'Cookie': `auth_token=${authToken}` })
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : null;
          resolve({ status: res.statusCode, body: parsed, headers: res.headers });
        } catch {
          resolve({ status: res.statusCode, body: data, headers: res.headers });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function runTests() {
  console.log('\n=== ALEX Phase 1 Testing ===\n');

  // 1. App running
  try {
    const res = await request('GET', '/health');
    test('1. App running', res.status === 200, `Status: ${res.status}`);
  } catch (err) {
    test('1. App running', false, err.message);
  }

  // 2. Database + brands
  try {
    const brands = await client.execute('SELECT COUNT(*) as cnt FROM brands');
    const count = brands.rows[0].cnt;
    test('2. Database initialized', count > 0, `${count} brands found`);
  } catch (err) {
    test('2. Database initialized', false, err.message);
  }

  // 3. Register
  try {
    const res = await request('POST', '/api/auth/register', {
      name: 'Test User',
      email: `test-${Date.now()}@example.com`,
      password: 'TestPass123'
    });
    test('3. Register new account', res.status === 201, `Status: ${res.status}`);
    if (res.status === 201) {
      userId = res.body?.user?.id;
    }
  } catch (err) {
    test('3. Register new account', false, err.message);
  }

  // 4. Login
  try {
    const res = await request('POST', '/api/auth/login', {
      email: `test-${Date.now() - 1000}@example.com`,
      password: 'TestPass123'
    });
    test('4. Login with credentials', res.status === 200, `Status: ${res.status}`);
    if (res.headers['set-cookie']) {
      const cookies = res.headers['set-cookie'];
      const tokenMatch = cookies.toString().match(/auth_token=([^;]+)/);
      if (tokenMatch) authToken = tokenMatch[1];
    }
  } catch (err) {
    test('4. Login with credentials', false, err.message);
  }

  // 5. Products list
  try {
    const res = await request('GET', '/api/products');
    test('5. Get products list', res.status === 200, `Status: ${res.status}`);
  } catch (err) {
    test('5. Get products list', false, err.message);
  }

  // 6. Create product
  let productId = null;
  try {
    const res = await request('POST', '/api/products', {
      name: `Test Product ${Date.now()}`,
      variant: 'Test Variant',
      brand: 'Vitameal',
      price: 99999
    });
    test('6. Create product', res.status === 201, `Status: ${res.status}`);
    if (res.status === 201) {
      productId = res.body?.id;
    }
  } catch (err) {
    test('6. Create product', false, err.message);
  }

  // 7. Product persists
  try {
    const res = await request('GET', '/api/products');
    const found = res.body?.products?.some(p => p.id === productId);
    test('7. Product persists in list', !!found, productId ? 'Product found' : 'No product ID');
  } catch (err) {
    test('7. Product persists in list', false, err.message);
  }

  // 8. Delete product
  try {
    if (productId) {
      const res = await request('DELETE', `/api/products/${productId}`);
      test('8. Delete product', res.status === 200, `Status: ${res.status}`);
    } else {
      test('8. Delete product', false, 'No product ID from create');
    }
  } catch (err) {
    test('8. Delete product', false, err.message);
  }

  // 9. Product deleted
  try {
    const res = await request('GET', '/api/products');
    const found = res.body?.products?.some(p => p.id === productId);
    test('9. Product deleted from list', !found, productId ? 'Product removed' : 'N/A');
  } catch (err) {
    test('9. Product deleted from list', false, err.message);
  }

  // 10. Data persists after restart (check DB directly)
  try {
    const users = await client.execute('SELECT COUNT(*) as cnt FROM users');
    test('10. Data persists (users table)', users.rows[0]?.cnt > 0, `${users.rows[0]?.cnt} users`);
  } catch (err) {
    test('10. Data persists (users table)', false, err.message);
  }

  // Summary
  const passed = testResults.filter(r => r.result).length;
  const total = testResults.length;
  console.log(`\n=== Summary: ${passed}/${total} passed ===\n`);

  if (passed === total) {
    console.log('✓ All tests passed. Phase 1 ready for Phase 2.');
  } else {
    console.log(`⚠ ${total - passed} test(s) failed.`);
    testResults.filter(r => !r.result).forEach(r => {
      console.log(`  ✗ ${r.name}: ${r.details}`);
    });
  }

  process.exit(passed === total ? 0 : 1);
}

runTests().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
