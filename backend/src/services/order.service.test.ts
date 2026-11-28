import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MangaNotFoundError } from '../errors/manga.errors.js';
import { InvalidOrderError, OrderNotFoundError } from '../errors/order.errors.js';
import { mangaDexClient } from '../integrations/mangadex.client.js';
import { findOrders, saveOrder } from '../repositories/order.repository.js';
import { createOrder, getOrder, listOrders } from './order.service.js';

vi.mock('../integrations/mangadex.client.js', () => ({ mangaDexClient: { getMany: vi.fn() } }));
vi.mock('../repositories/order.repository.js', () => ({ saveOrder: vi.fn(), findOrders: vi.fn() }));

const id = 'f7d8ee5b-bb66-498f-9ea1-aa111dc0eaed';
const manga = {
  id,
  title: 'Title',
  description: null,
  coverUrl: '/cover',
  authors: [],
  artists: [],
  tags: [],
  status: 'ongoing',
  priceInCents: 2990,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(mangaDexClient.getMany).mockResolvedValue([manga]);
});

describe('order service', () => {
  it('merges duplicate IDs and calculates snapshots and totals with server prices', async () => {
    await createOrder('user', {
      items: [
        { mangaId: id.toUpperCase(), quantity: 2 },
        { mangaId: id, quantity: 3 },
      ],
    });
    expect(mangaDexClient.getMany).toHaveBeenCalledWith([id]);
    expect(saveOrder).toHaveBeenCalledWith(
      'user',
      [
        {
          mangaId: id,
          quantity: 5,
          title: 'Title',
          coverUrl: '/cover',
          unitPrice: 2990,
          subtotalAmount: 14950,
        },
      ],
      14950,
    );
  });

  it.each([
    null,
    {},
    { items: [] },
    { items: 'wrong' },
    { items: [{ mangaId: id, quantity: 0 }] },
    { items: [{ mangaId: id, quantity: -1 }] },
    { items: [{ mangaId: id, quantity: 1.5 }] },
    { items: [{ mangaId: id, quantity: '1' }] },
    { items: [{ mangaId: 'invalid', quantity: 1 }] },
    { items: [{ mangaId: id, quantity: 1, unitPrice: 1 }] },
    { items: [{ mangaId: id, quantity: 1 }], total: 1 },
    {
      items: [
        { mangaId: id, quantity: Number.MAX_SAFE_INTEGER },
        { mangaId: id, quantity: 1 },
      ],
    },
  ])('rejects invalid input without calling dependencies %#', async (body) => {
    await expect(createOrder('user', body)).rejects.toBeInstanceOf(InvalidOrderError);
    expect(mangaDexClient.getMany).not.toHaveBeenCalled();
    expect(saveOrder).not.toHaveBeenCalled();
  });

  it('rejects totals outside the safe integer range without saving', async () => {
    await expect(
      createOrder('user', { items: [{ mangaId: id, quantity: Number.MAX_SAFE_INTEGER }] }),
    ).rejects.toBeInstanceOf(InvalidOrderError);
    expect(saveOrder).not.toHaveBeenCalled();
  });

  it('does not save when a manga cannot be fetched', async () => {
    vi.mocked(mangaDexClient.getMany).mockRejectedValueOnce(new MangaNotFoundError());
    await expect(
      createOrder('user', { items: [{ mangaId: id, quantity: 1 }] }),
    ).rejects.toBeInstanceOf(MangaNotFoundError);
    expect(saveOrder).not.toHaveBeenCalled();
  });

  it('scopes history and detail to the authenticated user', async () => {
    vi.mocked(findOrders).mockResolvedValue([]);
    await expect(listOrders('user')).resolves.toEqual([]);
    expect(findOrders).toHaveBeenCalledWith('user');
    await expect(getOrder('user', 'other')).rejects.toBeInstanceOf(OrderNotFoundError);
    expect(findOrders).toHaveBeenCalledWith('user', 'other');
  });
});
