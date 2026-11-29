import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const { getMany, coverVersion } = vi.hoisted(() => ({
  getMany: vi.fn(),
  coverVersion: vi.fn(),
}));
vi.mock('../src/integrations/mangadex.client.js', () => ({
  mangaDexClient: { getMany, coverVersion },
}));

const mangaId = 'f7d8ee5b-bb66-498f-9ea1-aa111dc0eaed';
const manga = {
  id: mangaId,
  title: 'Original title',
  coverUrl: `/api/mangas/${mangaId}/covers/original.png`,
  description: null,
  authors: [],
  artists: [],
  tags: [],
  status: 'ongoing',
  priceInCents: 2990,
};

describe.skipIf(process.env.DB_INTEGRATION_TEST !== '1')(
  'orders HTTP and PostgreSQL integration',
  () => {
    let server: Server;
    let pool: Pool;
    let baseUrl: string;
    const users: string[] = [];

    beforeAll(async () => {
      const { config } = await import('../src/config/config.js');
      if (config.nodeEnv !== 'test' || !config.database.name.endsWith('_test')) {
        throw new Error('Integration tests require NODE_ENV=test and a database ending in _test');
      }
      pool = (await import('../src/database/pool.js')).pool;
      const { runMigrations } = await import('../src/database/runner.js');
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
        if (pool && users.length) {
          await pool.query('DELETE FROM orders WHERE user_id = ANY($1::uuid[])', [users]);
          await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [users]);
        }
      } finally {
        if (server?.listening)
          await new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
          );
        if (pool) await pool.end();
      }
    });

    async function account() {
      const email = `orders-${randomUUID()}@example.com`;
      const post = (path: string, body: unknown) =>
        fetch(`${baseUrl}${path}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      const registered = await post('/api/auth/register', {
        name: 'Reader',
        email,
        password: 'secure-password',
      });
      expect(registered.status).toBe(201);
      const { user } = (await registered.json()) as { user: { id: string } };
      users.push(user.id);
      const login = await post('/api/auth/login', { email, password: 'secure-password' });
      expect(login.status).toBe(200);
      const { accessToken } = (await login.json()) as { accessToken: string };
      return { user, accessToken };
    }

    it('creates server-priced snapshots and keeps each user history private', async () => {
      const owner = await account();
      const other = await account();
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.accessToken}`,
      };
      getMany.mockResolvedValueOnce([manga]);
      const created = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          items: [
            { mangaId, quantity: 2 },
            { mangaId: mangaId.toUpperCase(), quantity: 3 },
          ],
        }),
      });
      expect(created.status).toBe(201);
      const { order } = (await created.json()) as { order: { id: string } };
      const ownerHistory = await fetch(`${baseUrl}/api/orders`, { headers });
      expect(ownerHistory.status).toBe(200);
      expect(await ownerHistory.json()).toMatchObject({
        orders: [{ id: order.id, totalAmount: 14950, items: [{ mangaId, quantity: 5 }] }],
      });
      const ownerDetail = await fetch(`${baseUrl}/api/orders/${order.id}`, { headers });
      expect(await ownerDetail.json()).toMatchObject({
        order: {
          status: 'pending_payment',
          totalAmount: 14950,
          currency: 'BRL',
          items: [
            {
              mangaId,
              title: 'Original title',
              coverUrl: manga.coverUrl,
              unitPrice: 2990,
              quantity: 5,
              subtotalAmount: 14950,
            },
          ],
        },
      });
      expect(getMany).toHaveBeenCalledOnce();
      coverVersion.mockResolvedValueOnce({
        contentType: 'image/png',
        body: Buffer.from('snapshot'),
      });
      const historicalCover = await fetch(`${baseUrl}${manga.coverUrl}`);
      expect(historicalCover.status).toBe(200);
      expect(await historicalCover.text()).toBe('snapshot');
      expect((await fetch(`${baseUrl}/api/mangas/${mangaId}/covers/unlisted.png`)).status).toBe(
        404,
      );
      expect(coverVersion).toHaveBeenCalledOnce();
      const foreign = { Authorization: `Bearer ${other.accessToken}` };
      expect((await fetch(`${baseUrl}/api/orders/${order.id}`, { headers: foreign })).status).toBe(
        404,
      );
      expect(await (await fetch(`${baseUrl}/api/orders`, { headers: foreign })).json()).toEqual({
        orders: [],
      });
      expect((await fetch(`${baseUrl}/api/orders`)).status).toBe(401);
      expect(
        (await fetch(`${baseUrl}/api/orders`, { headers: { Authorization: 'Bearer invalid' } }))
          .status,
      ).toBe(401);
      const injection = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ items: [{ mangaId, quantity: 1, unitPrice: 1 }] }),
      });
      expect(injection.status).toBe(400);
      const count = await pool.query<{ count: string }>(
        'SELECT count(*) FROM orders WHERE user_id = $1',
        [owner.user.id],
      );
      expect(count.rows[0]?.count).toBe('1');
    });

    it('rolls back the order if an item insert fails', async () => {
      const { user } = await account();
      const { saveOrder } = await import('../src/repositories/order.repository.js');
      await expect(
        saveOrder(
          user.id,
          [
            {
              mangaId,
              title: 'Invalid subtotal',
              coverUrl: null,
              unitPrice: 2990,
              quantity: 1,
              subtotalAmount: 1,
            },
          ],
          1,
        ),
      ).rejects.toThrow();
      const count = await pool.query<{ count: string }>(
        'SELECT count(*) FROM orders WHERE user_id = $1',
        [user.id],
      );
      expect(count.rows[0]?.count).toBe('0');
    });
  },
);
