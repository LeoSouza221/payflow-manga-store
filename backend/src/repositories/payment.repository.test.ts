import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  completePayment,
  findPayment,
  markPaymentUnknown,
  reservePayment,
} from './payment.repository.js';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../database/pool.js', () => ({ pool: { query } }));
const row = {
  id: 'payment',
  order_id: 'order',
  amount: '2990',
  state: 'creating',
  provider_payment_id: null,
  pix_code: null,
  created_at: new Date(),
  updated_at: new Date(),
};
beforeEach(() => vi.resetAllMocks());

describe('payment repository', () => {
  it('reserves an attempt from the authenticated user order', async () => {
    query.mockResolvedValueOnce({ rows: [row] });
    await expect(reservePayment('user', 'order')).resolves.toMatchObject({
      amount: 2990,
      state: 'creating',
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT (order_id) DO NOTHING'),
      ['order', 'user'],
    );
  });
  it('returns no reservation or payment when rows are absent', async () => {
    query.mockResolvedValue({ rows: [] });
    await expect(reservePayment('user', 'order')).resolves.toBeNull();
    await expect(findPayment('user', 'order')).resolves.toBeNull();
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining('orders.user_id = $1'), [
      'user',
      'order',
    ]);
  });
  it('finishes an attempt and validates the update result', async () => {
    query.mockResolvedValueOnce({
      rows: [{ ...row, state: 'created', provider_payment_id: 'remote', pix_code: 'code' }],
    });
    await expect(
      completePayment('payment', { providerPaymentId: 'remote', pixCode: 'code' }),
    ).resolves.toMatchObject({ state: 'created', providerPaymentId: 'remote' });
    query.mockResolvedValueOnce({ rows: [] });
    await expect(
      completePayment('payment', { providerPaymentId: 'remote', pixCode: 'code' }),
    ).rejects.toThrow();
  });
  it('marks ambiguous attempts as unknown and rejects missing rows', async () => {
    query.mockResolvedValueOnce({ rowCount: 1 }).mockResolvedValueOnce({ rowCount: 0 });
    await expect(markPaymentUnknown('payment')).resolves.toBeUndefined();
    await expect(markPaymentUnknown('payment')).rejects.toThrow();
  });
});
