import { randomBytes, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

interface PublicUser {
  id: string;
  name: string;
  email: string;
}

interface LoginResponse {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

describe.skipIf(process.env.DB_INTEGRATION_TEST !== '1')('authentication HTTP integration', () => {
  let server: Server;
  let pool: Pool;
  let baseUrl: string;
  const createdUsers: string[] = [];

  beforeAll(async () => {
    const { config } = await import('../src/config/config.js');
    if (config.nodeEnv !== 'test' || !config.database.name.endsWith('_test')) {
      throw new Error('Integration tests require NODE_ENV=test and a database ending in _test');
    }
    const database = await import('../src/database/pool.js');
    const { runMigrations } = await import('../src/database/runner.js');
    pool = database.pool;
    await runMigrations(
      pool,
      fileURLToPath(new URL('../src/database/migrations/', import.meta.url)),
    );
    const { createApp } = await import('../src/app.js');
    server = createApp(config.frontendOrigin);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    try {
      if (pool && createdUsers.length) {
        await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUsers]);
      }
    } finally {
      if (server?.listening) {
        await new Promise<void>((resolve, reject) =>
          server.close((error) => (error ? reject(error) : resolve())),
        );
      }
      if (pool) await pool.end();
    }
  });

  function post(path: string, body: unknown): Promise<Response> {
    return fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  async function createAccount(): Promise<{ email: string; user: PublicUser }> {
    const email = `auth-${randomUUID()}@example.com`;
    const response = await post('/api/auth/register', {
      name: ' Manga Reader ',
      email: email.toUpperCase(),
      password: 'secure-password',
    });
    expect(response.status).toBe(201);
    const { user } = (await response.json()) as { user: PublicUser };
    createdUsers.push(user.id);
    expect(user.email).toBe(email);
    expect(user.name).toBe('Manga Reader');
    expect(user).not.toHaveProperty('password_hash');
    return { email, user };
  }

  async function login(email: string): Promise<LoginResponse> {
    const response = await post('/api/auth/login', { email, password: 'secure-password' });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    return (await response.json()) as LoginResponse;
  }

  function getMe(accessToken: string): Promise<Response> {
    return fetch(`${baseUrl}/api/users/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  }

  it('registers, rejects duplicates, logs in and protects /users/me', async () => {
    const { email, user } = await createAccount();
    const duplicate = await post('/api/auth/register', {
      name: 'Reader',
      email,
      password: 'secure-password',
    });
    expect(duplicate.status).toBe(409);
    expect((await post('/api/auth/login', { email, password: 'wrong-password' })).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/users/me`)).status).toBe(401);
    expect(
      (await fetch(`${baseUrl}/api/users/me`, { headers: { Authorization: 'Bearer invalid' } }))
        .status,
    ).toBe(401);
    const result = await login(email);
    const me = await fetch(`${baseUrl}/api/users/me`, {
      headers: { Authorization: `Bearer ${result.accessToken}` },
    });
    expect(me.status).toBe(200);
    expect((await me.json()) as { user: PublicUser }).toMatchObject({
      user: { id: user.id, email },
    });
    const stored = await pool.query<{ password_hash: string; refresh_token_hash: string }>(
      `SELECT users.password_hash, sessions.refresh_token_hash
       FROM users JOIN sessions ON sessions.user_id = users.id WHERE users.id = $1`,
      [user.id],
    );
    expect(stored.rows[0]?.password_hash).toMatch(/^scrypt\$/);
    expect(stored.rows[0]?.password_hash).not.toContain('secure-password');
    expect(stored.rows[0]?.refresh_token_hash).not.toBe(result.refreshToken);
  });

  it('rotates tokens and revokes the session when a used token is replayed', async () => {
    const { email } = await createAccount();
    const first = await login(email);
    const forged = `${first.refreshToken.split('.')[0]}.${randomBytes(32).toString('base64url')}`;
    expect((await post('/api/auth/refresh', { refreshToken: forged })).status).toBe(401);
    const response = await post('/api/auth/refresh', { refreshToken: first.refreshToken });
    expect(response.status).toBe(200);
    const rotated = (await response.json()) as { refreshToken: string; accessToken: string };
    expect(rotated.refreshToken).not.toBe(first.refreshToken);
    expect((await getMe(first.accessToken)).status).toBe(200);
    expect((await getMe(rotated.accessToken)).status).toBe(200);
    expect((await post('/api/auth/refresh', { refreshToken: first.refreshToken })).status).toBe(
      401,
    );
    expect((await getMe(first.accessToken)).status).toBe(401);
    expect((await getMe(rotated.accessToken)).status).toBe(401);
    expect((await post('/api/auth/refresh', { refreshToken: rotated.refreshToken })).status).toBe(
      401,
    );
  });

  it('serializes concurrent refreshes and detects reuse', async () => {
    const { email } = await createAccount();
    const first = await login(email);
    const responses = await Promise.all([
      post('/api/auth/refresh', { refreshToken: first.refreshToken }),
      post('/api/auth/refresh', { refreshToken: first.refreshToken }),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
    const success = responses.find((response) => response.status === 200);
    if (!success) throw new Error('Expected one successful refresh');
    const rotated = (await success.json()) as { refreshToken: string };
    expect((await post('/api/auth/refresh', { refreshToken: rotated.refreshToken })).status).toBe(
      401,
    );
  });

  it('rejects access tokens from expired sessions', async () => {
    const { email, user } = await createAccount();
    const expired = await login(email);
    await pool.query(
      "UPDATE sessions SET expires_at = NOW() - INTERVAL '1 second' WHERE user_id = $1",
      [user.id],
    );
    expect((await post('/api/auth/refresh', { refreshToken: expired.refreshToken })).status).toBe(
      401,
    );
    expect((await getMe(expired.accessToken)).status).toBe(401);
  });

  it('invalidates access tokens after logout without affecting another session', async () => {
    const { email } = await createAccount();
    const first = await login(email);
    const other = await login(email);
    expect((await getMe(first.accessToken)).status).toBe(200);
    expect((await getMe(other.accessToken)).status).toBe(200);

    const response = await post('/api/auth/refresh', { refreshToken: first.refreshToken });
    expect(response.status).toBe(200);
    const rotated = (await response.json()) as { accessToken: string; refreshToken: string };
    expect((await getMe(rotated.accessToken)).status).toBe(200);
    expect((await post('/api/auth/logout', { refreshToken: rotated.refreshToken })).status).toBe(
      200,
    );
    expect((await post('/api/auth/refresh', { refreshToken: rotated.refreshToken })).status).toBe(
      401,
    );
    expect((await getMe(first.accessToken)).status).toBe(401);
    expect((await getMe(rotated.accessToken)).status).toBe(401);
    expect((await getMe(other.accessToken)).status).toBe(200);
  });

  it('rejects a signed token when its user does not own the session', async () => {
    const first = await createAccount();
    const second = await createAccount();
    const loginResult = await login(first.email);
    const sessionId = loginResult.refreshToken.split('.')[0];
    if (!sessionId) throw new Error('Missing session ID');
    const { signAccessToken } = await import('../src/services/token.js');
    const mismatched = await signAccessToken(second.user.id, sessionId);
    expect((await getMe(mismatched)).status).toBe(401);
    expect((await getMe(loginResult.accessToken)).status).toBe(200);
  });

  it('rejects an access token after its session is deleted', async () => {
    const { email } = await createAccount();
    const active = await login(email);
    const sessionId = active.refreshToken.split('.')[0];
    await pool.query('DELETE FROM sessions WHERE id = $1', [sessionId]);
    expect((await getMe(active.accessToken)).status).toBe(401);
  });

  it('validates paths, request bodies and size limits', async () => {
    expect((await fetch(`${baseUrl}/api/auth/login`, { method: 'GET' })).status).toBe(405);
    expect((await post('/api/auth/login/extra', {})).status).toBe(404);
    expect(
      (
        await post('/api/auth/register', {
          name: 'x',
          email: 'x@example.com',
          password: 'validpass',
          role: 'admin',
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{',
        })
      ).status,
    ).toBe(400);
    expect((await post('/api/auth/register', { name: 'x'.repeat(17000) })).status).toBe(413);
    expect(
      (await fetch(`${baseUrl}/api/auth/login`, { method: 'POST', body: 'test' })).status,
    ).toBe(415);
  });
});
