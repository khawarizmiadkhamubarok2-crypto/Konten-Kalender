const { createClient } = require('@libsql/client');
const { v4: uuid } = require('uuid');

const libsqlClient = createClient({ url: 'file:./alex.db' });

async function test() {
  try {
    const styleId = uuid();
    const now = new Date().toISOString();
    console.log('Inserting:', { styleId, now, name: 'TestStyle' });
    
    await libsqlClient.execute({
      sql: 'INSERT INTO content_styles (id, workspace_id, name, description, created_at) VALUES (?, ?, ?, ?, ?)',
      args: [styleId, 'default-ws', 'TestStyle', 'Test desc', now]
    });
    console.log('✓ Success');
  } catch (err) {
    console.error('✗ Error:', err);
  }
}

test();
