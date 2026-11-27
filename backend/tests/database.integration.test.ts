import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/database/runner.js';

describe.skipIf(process.env.DB_INTEGRATION_TEST !== '1')('PostgreSQL migrations', () => {
  let admin: Pool;
  let pool: Pool;
  let directory: string;
  const schema = `migration_test_${randomUUID().replaceAll('-', '')}`;

  beforeAll(async () => {
    const { config } = await import('../src/config/config.js');
    if (!config.database.name.endsWith('_test')) {
      throw new Error('Integration tests require a database name ending in _test');
    }
    const connection = {
      host: config.database.host,
      port: config.database.port,
      database: config.database.name,
      user: config.database.user,
      password: config.database.password,
    };
    admin = new Pool(connection);
    await admin.query(`CREATE SCHEMA "${schema}"`);
    pool = new Pool({ ...connection, options: `-c search_path=${schema}` });
    directory = await mkdtemp(join(tmpdir(), 'payflow-migrations-'));
  });

  afterAll(async () => {
    if (pool) await pool.end();
    if (admin) {
      await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await admin.end();
    }
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  it('applies migrations once, serializes concurrent runners and rolls back failures', async () => {
    await writeFile(join(directory, '001_fixture.sql'), 'CREATE TABLE fixture (id INTEGER);');
    await Promise.all([runMigrations(pool, directory), runMigrations(pool, directory)]);
    const migrations = await pool.query<{ name: string }>('SELECT name FROM schema_migrations');
    expect(migrations.rows).toEqual([{ name: '001_fixture.sql' }]);

    await writeFile(
      join(directory, '002_failure.sql'),
      'CREATE TABLE should_rollback (id INTEGER); SELECT * FROM nonexistent_table;',
    );
    await expect(runMigrations(pool, directory)).rejects.toThrow();
    const result = await pool.query<{ name: string | null }>(
      "SELECT to_regclass('should_rollback') AS name",
    );
    expect(result.rows[0]?.name).toBeNull();
    const count = await pool.query<{ count: string }>('SELECT count(*) FROM schema_migrations');
    expect(count.rows[0]?.count).toBe('1');
  });
});
