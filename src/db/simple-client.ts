import { createClient } from '@libsql/client';

const dbUrl = process.env.DATABASE_URL || 'file:./alex.db';
export const libsqlClient = createClient({
  url: dbUrl,
});

// Simple wrapper for common queries
export async function runQuery(query: string, params: any[] = []) {
  try {
    const result = await libsqlClient.execute({ sql: query, args: params });
    return result.rows;
  } catch (err) {
    console.error('Query error:', err);
    throw err;
  }
}

export async function insertOne(query: string, params: any[] = []) {
  const result = await runQuery(query, params);
  return result?.[0];
}

export async function getOne(query: string, params: any[] = []) {
  const rows = await runQuery(query, params);
  return rows?.[0];
}

export async function getAll(query: string, params: any[] = []) {
  return runQuery(query, params);
}

export async function execute(query: string, params: any[] = []) {
  return libsqlClient.execute({ sql: query, args: params });
}
