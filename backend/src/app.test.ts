import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';

vi.mock('./routes/auth.routes.js', () => ({ authRoutes: vi.fn() }));
vi.mock('./routes/user.routes.js', () => ({ userRoutes: vi.fn() }));
vi.mock('./routes/manga.routes.js', () => ({ mangaRoutes: vi.fn() }));
vi.mock('./routes/order.routes.js', () => ({ orderRoutes: vi.fn() }));

const origin = 'http://localhost:5173';
const server = createApp(origin);
let baseUrl: string;

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});

describe('HTTP foundation', () => {
  it('returns health and a 404 for unknown paths', async () => {
    const health = await fetch(`${baseUrl}/health?check=1`);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: 'ok' });
    const missing = await fetch(`${baseUrl}/missing`);
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: 'Not Found' });
  });

  it('permits preflight only from the configured origin', async () => {
    const allowed = await fetch(`${baseUrl}/health`, {
      method: 'OPTIONS',
      headers: { Origin: origin },
    });
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('access-control-allow-origin')).toBe(origin);
    expect(allowed.headers.get('access-control-allow-headers')).toContain('Authorization');
    const denied = await fetch(`${baseUrl}/health`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://other.example' },
    });
    expect(denied.status).toBe(403);
    expect(denied.headers.get('access-control-allow-origin')).toBeNull();
  });
});
