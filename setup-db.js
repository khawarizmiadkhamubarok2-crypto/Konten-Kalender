const fs = require('fs');
const path = require('path');
const { createClient } = require('@libsql/client');

async function setupDb() {
  const client = createClient({
    url: 'file:./alex.db',
  });

  const sqlPath = path.join(__dirname, 'src/db/init.sql');
  const sql = fs.readFileSync(sqlPath, 'utf-8');
  
  const statements = sql.split(';').filter(s => s.trim());
  
  for (const stmt of statements) {
    try {
      await client.execute(stmt);
    } catch (err) {
      // Ignore "already exists" errors
      if (!err.message.includes('already')) {
        console.error('SQL Error:', err.message, stmt.substring(0, 50));
      }
    }
  }

  console.log('✓ Database initialized');
  process.exit(0);
}

setupDb().catch(err => {
  console.error('Setup failed:', err);
  process.exit(1);
});
