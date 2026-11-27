import { fileURLToPath } from 'node:url';
import { pool } from './pool.js';
import { runMigrations } from './runner.js';

const directory = fileURLToPath(new URL('../../src/database/migrations/', import.meta.url));

try {
  await runMigrations(pool, directory);
  console.log('Migrations completed.');
} catch (error) {
  console.error('Migration failed:', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
