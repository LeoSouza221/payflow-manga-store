import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidCredentialsError } from '../errors/auth.errors.js';
import { findOrders, hasCoverSnapshot, saveOrder } from './order.repository.js';

const { query, release, poolQuery } = vi.hoisted(() => ({
  query: vi.fn(),
  release: vi.fn(),
  poolQuery: vi.fn(),
}));
vi.mock('../database/pool.js', () => ({
  pool: { connect: vi.fn(async () => ({ query, release })), query: poolQuery },
}));

const row = {
  id: 'order',
  status: 'pending_payment',
  subtotal_amount: '5980',
  total_amount: '5980',
  currency: 'BRL',
  created_at: new Date(),
  updated_at: new Date(),
};
const itemRow = {
  id: 'item',
  order_id: 'order',
  mangadex_id: 'manga',
  title_snapshot: 'Title',
  cover_url_snapshot: null,
  unit_price: '2990',
  quantity: '2',
  subtotal_amount: '5980',
};
const item = {
  mangaId: 'manga',
  title: 'Title',
  coverUrl: null,
  unitPrice: 2990,
  quantity: 2,
  subtotalAmount: 5980,
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('order repository', () => {
  it('commits an order and its snapshots in one transaction', async () => {
    query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rows: [row] })
      .mockResolvedValueOnce({ rows: [itemRow] })
      .mockResolvedValueOnce({});
    const result = await saveOrder('user', [item], 5980);
    expect(query.mock.calls.map(([sql]) => sql.split(' ')[0])).toEqual([
      'BEGIN',
      'INSERT',
      'INSERT',
      'COMMIT',
    ]);
    expect(query.mock.calls[1]?.[1]).toEqual(['user', 5980]);
    expect(result).toMatchObject({
      id: 'order',
      totalAmount: 5980,
      items: [{ ...item, id: 'item' }],
    });
    expect(release).toHaveBeenCalledOnce();
  });

  it('rolls back and releases the client when an item cannot be saved', async () => {
    const failure = new Error('database');
    query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rows: [row] })
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce({});
    await expect(saveOrder('user', [item], 5980)).rejects.toBe(failure);
    expect(query).toHaveBeenLastCalledWith('ROLLBACK');
    expect(release).toHaveBeenCalledOnce();
  });

  it('rolls back if an insert unexpectedly returns no row', async () => {
    query.mockResolvedValueOnce({}).mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({});
    await expect(saveOrder('user', [item], 5980)).rejects.toThrow();
    expect(query).toHaveBeenLastCalledWith('ROLLBACK');
    query.mockReset();
    query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rows: [row] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({});
    await expect(saveOrder('user', [item], 5980)).rejects.toThrow();
    expect(query).toHaveBeenLastCalledWith('ROLLBACK');
  });

  it('translates a user foreign-key failure after rolling back', async () => {
    query
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce({
        code: '23503',
        constraint: 'orders_user_id_fkey',
      })
      .mockResolvedValueOnce({});
    await expect(saveOrder('user', [item], 5980)).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(query).toHaveBeenLastCalledWith('ROLLBACK');
  });

  it('selects only the requested user orders and maps snapshots', async () => {
    poolQuery.mockResolvedValueOnce({ rows: [row] }).mockResolvedValueOnce({ rows: [itemRow] });
    const result = await findOrders('user', 'order');
    expect(poolQuery.mock.calls[0]?.[1]).toEqual(['user', 'order']);
    expect(poolQuery.mock.calls[1]?.[1]).toEqual(['user', ['order']]);
    expect(result[0]).toMatchObject({ id: 'order', items: [{ ...item, id: 'item' }] });
  });

  it('does not query items for an empty history', async () => {
    poolQuery.mockResolvedValueOnce({ rows: [] });
    await expect(findOrders('user')).resolves.toEqual([]);
    expect(poolQuery).toHaveBeenCalledOnce();
  });

  it('looks up an exact recorded snapshot using parameterized values', async () => {
    poolQuery.mockResolvedValueOnce({ rows: [{}] }).mockResolvedValueOnce({ rows: [] });
    await expect(hasCoverSnapshot('manga', '/cover.png')).resolves.toBe(true);
    expect(poolQuery).toHaveBeenCalledWith(expect.stringContaining('mangadex_id = $1'), [
      'manga',
      '/cover.png',
    ]);
    await expect(hasCoverSnapshot('manga', '/other.png')).resolves.toBe(false);
  });
});
