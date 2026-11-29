import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('dotenv', () => ({ default: { config: vi.fn() } }));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('PORT', '3000');
  vi.stubEnv('DB_HOST', 'localhost');
  vi.stubEnv('DB_PORT', '5432');
  vi.stubEnv('DB_NAME', 'payflow_manga_test');
  vi.stubEnv('DB_USER', 'test');
  vi.stubEnv('DB_PASSWORD', 'test');
  vi.stubEnv('FRONTEND_ORIGIN', 'http://localhost:5173');
  vi.stubEnv('JWT_SECRET', 'a'.repeat(32));
  vi.stubEnv('JWT_ACCESS_TOKEN_TTL', '15m');
  vi.stubEnv('REFRESH_TOKEN_TTL_DAYS', '7');
  vi.stubEnv('PAYMENT_TEST_MODE', 'false');
});

afterEach(() => vi.unstubAllEnvs());

describe('configuration', () => {
  it('accepts valid settings and preserves the database password', async () => {
    vi.stubEnv('DB_PASSWORD', ' password ');
    const { config } = await import('./config.js');
    expect(config.database.password).toBe(' password ');
    expect(config.database.port).toBe(5432);
    expect(config.paymentTestMode).toBe(false);
  });

  it('enables local payment testing only outside production', async () => {
    vi.stubEnv('PAYMENT_TEST_MODE', 'true');
    expect((await import('./config.js')).config.paymentTestMode).toBe(true);
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'production');
    await expect(import('./config.js')).rejects.toThrow('PAYMENT_TEST_MODE');
  });

  it.each(['', 'TRUE', '1'])('rejects invalid payment test mode %j', async (value) => {
    vi.stubEnv('PAYMENT_TEST_MODE', value);
    await expect(import('./config.js')).rejects.toThrow('PAYMENT_TEST_MODE');
  });

  it.each(['', '0', '65536', '5e3', ' 5432', '-1'])(
    'rejects invalid database port %j',
    async (value) => {
      vi.stubEnv('DB_PORT', value);
      await expect(import('./config.js')).rejects.toThrow('DB_PORT');
    },
  );

  it.each(['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD', 'FRONTEND_ORIGIN'])(
    'rejects a missing %s',
    async (name) => {
      vi.stubEnv(name, '');
      await expect(import('./config.js')).rejects.toThrow(name);
    },
  );

  it.each(['*', 'http://localhost:5173/path', 'file:///tmp/test'])(
    'rejects invalid frontend origin %s',
    async (value) => {
      vi.stubEnv('FRONTEND_ORIGIN', value);
      await expect(import('./config.js')).rejects.toThrow('FRONTEND_ORIGIN');
    },
  );

  it.each(['', 'http://api.mangadex.org', 'https://api.mangadex.org/path', 'not-a-url'])(
    'rejects invalid MangaDex origin %j',
    async (value) => {
      vi.stubEnv('MANGADEX_API_BASE_URL', value);
      await expect(import('./config.js')).rejects.toThrow('MANGADEX_API_BASE_URL');
    },
  );

  it('rejects invalid server port and environment', async () => {
    vi.stubEnv('PORT', '0');
    await expect(import('./config.js')).rejects.toThrow('PORT');
    vi.resetModules();
    vi.stubEnv('PORT', '3000');
    vi.stubEnv('NODE_ENV', 'staging');
    await expect(import('./config.js')).rejects.toThrow('NODE_ENV');
  });

  it.each([
    ['JWT_SECRET', 'short'],
    ['JWT_ACCESS_TOKEN_TTL', '61m'],
    ['JWT_ACCESS_TOKEN_TTL', '0m'],
    ['REFRESH_TOKEN_TTL_DAYS', '91'],
    ['REFRESH_TOKEN_TTL_DAYS', '1.5'],
  ])('rejects invalid %s', async (name, value) => {
    vi.stubEnv(name, value);
    await expect(import('./config.js')).rejects.toThrow(name);
  });
});
