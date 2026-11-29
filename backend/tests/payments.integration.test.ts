import { randomBytes, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock('../src/integrations/juntos-se-faz.gateway.js', () => ({
  juntosSeFazGateway: { create },
  isAmountSupported: () => true,
}));

describe.skipIf(process.env.DB_INTEGRATION_TEST !== '1')(
  'simulated payment HTTP and PostgreSQL integration',
  () => {
    let server: Server;
    let pool: Pool;
    let baseUrl: string;
    let ownerToken: string;
    let otherToken: string;
    let userId: string;
    let otherId: string;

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
      const { signAccessToken } = await import('../src/services/token.js');
      async function account() {
        const user = await pool.query<{ id: string }>(
          'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id',
          ['Test', `payment-${randomUUID()}@example.com`, 'test-hash'],
        );
        const id = user.rows[0]?.id;
        if (!id) throw new Error('Could not create user');
        const sessionId = randomUUID();
        await pool.query(
          "INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at) VALUES ($1, $2, $3, NOW() + INTERVAL '1 hour')",
          [sessionId, id, randomBytes(32).toString('hex')],
        );
        return { id, token: await signAccessToken(id, sessionId) };
      }
      const owner = await account();
      userId = owner.id;
      ownerToken = owner.token;
      const other = await account();
      otherId = other.id;
      otherToken = other.token;
      const { createApp } = await import('../src/app.js');
      server = createApp(config.frontendOrigin);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });

    afterAll(async () => {
      try {
        if (pool) {
          await pool.query('DELETE FROM orders WHERE user_id = ANY($1::uuid[])', [
            [userId, otherId].filter(Boolean),
          ]);
          await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [
            [userId, otherId].filter(Boolean),
          ]);
        }
      } finally {
        if (server?.listening)
          await new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
          );
        if (pool) await pool.end();
      }
    });

    async function order() {
      const { rows } = await pool.query<{ id: string }>(
        'INSERT INTO orders (user_id, subtotal_amount, total_amount) VALUES ($1, $2, $2) RETURNING id',
        [userId, 2990],
      );
      if (!rows[0]) throw new Error('Missing order');
      return rows[0].id;
    }
    const headers = (token: string) => ({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });

    it('creates once, stores only local simulated data, and isolates users', async () => {
      const id = await order();
      create.mockResolvedValueOnce({
        providerPaymentId: `payments_${randomUUID()}`,
        pixCode: 'SIMULATED_PIX_NOT_PAYABLE_test',
      });
      const path = `${baseUrl}/api/orders/${id}/payment`;
      const request = () =>
        fetch(path, { method: 'POST', headers: headers(ownerToken), body: '{}' });
      expect((await fetch(path)).status).toBe(401);
      expect((await fetch(path, { headers: headers(otherToken) })).status).toBe(404);
      expect(
        (await fetch(path, { method: 'POST', headers: headers(otherToken), body: '{}' })).status,
      ).toBe(404);
      expect(
        (await fetch(path, { method: 'POST', headers: headers(ownerToken), body: '{"amount":1}' }))
          .status,
      ).toBe(400);
      const first = await request();
      expect(first.status).toBe(200);
      const body = await first.json();
      expect(body).toMatchObject({
        payment: { state: 'created', amount: 2990, pixCode: 'SIMULATED_PIX_NOT_PAYABLE_test' },
      });
      expect((await request()).status).toBe(200);
      expect(await (await fetch(path, { headers: headers(ownerToken) })).json()).toEqual(body);
      expect(create).toHaveBeenCalledOnce();
      expect(create).toHaveBeenCalledWith(2990, id);
      const result = await pool.query<{ status: string }>(
        'SELECT status FROM orders WHERE id = $1',
        [id],
      );
      expect(result.rows[0]?.status).toBe('pending_payment');
    });

    it('prevents a second call after an ambiguous failure', async () => {
      const { PaymentGatewayTimeoutError } = await import('../src/errors/payment.errors.js');
      const id = await order();
      create.mockClear();
      create.mockRejectedValueOnce(new PaymentGatewayTimeoutError());
      const path = `${baseUrl}/api/orders/${id}/payment`;
      const request = () =>
        fetch(path, { method: 'POST', headers: headers(ownerToken), body: '{}' });
      expect((await request()).status).toBe(504);
      expect((await request()).status).toBe(409);
      expect(await (await fetch(path, { headers: headers(ownerToken) })).json()).toMatchObject({
        payment: { state: 'unknown' },
      });
      expect(create).toHaveBeenCalledOnce();
    });

    it('approves a local test payment atomically without calling the gateway', async () => {
      const { config } = await import('../src/config/config.js');
      const previous = config.paymentTestMode;
      config.paymentTestMode = true;
      create.mockClear();
      try {
        const id = await order();
        const path = `${baseUrl}/api/orders/${id}/payment`;
        const request = () =>
          fetch(path, { method: 'POST', headers: headers(ownerToken), body: '{}' });
        expect(
          (await fetch(path, { method: 'POST', headers: headers(otherToken), body: '{}' })).status,
        ).toBe(404);
        const first = await request();
        expect(first.status).toBe(200);
        const body = await first.json();
        expect(body).toMatchObject({
          payment: {
            state: 'created',
            provider: 'local_test',
            providerStatus: 'approved',
            simulated: true,
            amount: 2990,
            pixCode: null,
          },
        });
        expect((await request()).status).toBe(200);
        expect(await (await fetch(path, { headers: headers(ownerToken) })).json()).toEqual(body);
        expect(create).not.toHaveBeenCalled();
        const result = await pool.query<{ status: string; provider: string }>(
          'SELECT orders.status, payments.provider FROM orders JOIN payments ON payments.order_id = orders.id WHERE orders.id = $1',
          [id],
        );
        expect(result.rows[0]).toEqual({ status: 'paid', provider: 'local_test' });
      } finally {
        config.paymentTestMode = previous;
      }
    });

    it('does not approve a local payment if the order becomes ineligible', async () => {
      const { reservePayment, completeLocalTestPayment } =
        await import('../src/repositories/payment.repository.js');
      const id = await order();
      const payment = await reservePayment(userId, id);
      if (!payment) throw new Error('Could not reserve payment');
      await pool.query("UPDATE orders SET status = 'cancelled' WHERE id = $1", [id]);
      await expect(completeLocalTestPayment(payment.id)).rejects.toThrow(
        'Order could not be marked as paid',
      );
      const result = await pool.query<{ status: string; state: string; provider: string }>(
        'SELECT orders.status, payments.state, payments.provider FROM orders JOIN payments ON payments.order_id = orders.id WHERE orders.id = $1',
        [id],
      );
      expect(result.rows[0]).toEqual({
        status: 'cancelled',
        state: 'creating',
        provider: 'juntos_se_faz',
      });
    });

    it('serializes concurrent attempts for the same order', async () => {
      const id = await order();
      create.mockReset();
      let release!: () => void;
      let started!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const callStarted = new Promise<void>((resolve) => {
        started = resolve;
      });
      create.mockImplementationOnce(async () => {
        started();
        await gate;
        return {
          providerPaymentId: `payments_${randomUUID()}`,
          pixCode: 'SIMULATED_PIX_NOT_PAYABLE_test',
        };
      });
      const path = `${baseUrl}/api/orders/${id}/payment`;
      const request = () =>
        fetch(path, { method: 'POST', headers: headers(ownerToken), body: '{}' });
      const first = request();
      await callStarted;
      try {
        expect((await request()).status).toBe(409);
      } finally {
        release();
      }
      expect((await first).status).toBe(200);
      expect(create).toHaveBeenCalledOnce();
    });
  },
);
