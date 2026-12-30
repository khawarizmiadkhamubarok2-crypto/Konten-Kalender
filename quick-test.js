const { createClient } = require('@libsql/client');

const libsqlClient = createClient({ url: 'file:./alex.db' });

async function test() {
  try {
    console.log('Testing INSERT...');
    const result = await libsqlClient.execute({
      sql: 'INSERT INTO content_styles (id, workspace_id, name, description) VALUES (?, ?, ?, ?)',
      args: ['test123', 'default-ws', 'TestStyle', 'Test desc']
    });
    console.log('✓ Insert success:', result);
  } catch (err) {
    console.error('✗ Error:', err.message);
  }
}

test();
