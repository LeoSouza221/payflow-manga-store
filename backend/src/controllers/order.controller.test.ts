import { IncomingMessage } from 'node:http';
import type { ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidCredentialsError } from '../errors/auth.errors.js';
import {
  MangaDexResponseError,
  MangaDexTimeoutError,
  MangaDexUnavailableError,
  MangaNotFoundError,
} from '../errors/manga.errors.js';
import { InvalidOrderError, OrderNotFoundError } from '../errors/order.errors.js';
import * as service from '../services/order.service.js';
import {
  createOrderController,
  getOrderController,
  listOrdersController,
} from './order.controller.js';

vi.mock('../services/order.service.js', () => ({
  createOrder: vi.fn(),
  getOrder: vi.fn(),
  listOrders: vi.fn(),
}));
const response = () => ({ writeHead: vi.fn(), end: vi.fn() }) as unknown as ServerResponse;
const request = (contentType = 'application/json') => {
  const req = new IncomingMessage(new Socket());
  req.headers['content-type'] = contentType;
  return req;
};

async function post(body: string) {
  const req = request();
  const res = response();
  const promise = createOrderController(req, res, 'user');
  req.emit('data', Buffer.from(body));
  req.emit('end');
  await promise;
  return res;
}

beforeEach(() => vi.resetAllMocks());

describe('order controllers', () => {
  it('creates an order from JSON and returns 201', async () => {
    const res = await post('{"items":[]}');
    expect(service.createOrder).toHaveBeenCalledWith('user', { items: [] });
    expect(res.writeHead).toHaveBeenCalledWith(
      201,
      expect.objectContaining({ 'Cache-Control': 'no-store' }),
    );
  });

  it('rejects invalid JSON, oversized bodies and unsupported content types', async () => {
    expect((await post('{')).writeHead).toHaveBeenCalledWith(400, expect.any(Object));
    expect((await post('x'.repeat(17000))).writeHead).toHaveBeenCalledWith(413, expect.any(Object));
    const res = response();
    await createOrderController(request('text/plain'), res, 'user');
    expect(res.writeHead).toHaveBeenCalledWith(415, expect.any(Object));
    expect(service.createOrder).not.toHaveBeenCalled();
  });

  it.each([
    [new InvalidCredentialsError(), 401],
    [new InvalidOrderError(), 400],
    [new OrderNotFoundError(), 404],
    [new MangaNotFoundError(), 404],
    [new MangaDexResponseError(), 502],
    [new MangaDexUnavailableError(), 503],
    [new MangaDexTimeoutError(), 504],
  ])('maps a known error to %i', async (error, status) => {
    vi.mocked(service.createOrder).mockRejectedValueOnce(error);
    const res = await post('{}');
    expect(res.writeHead).toHaveBeenCalledWith(status, expect.any(Object));
  });

  it('lists and retrieves orders and propagates unexpected errors', async () => {
    vi.mocked(service.listOrders).mockResolvedValueOnce([]);
    const res = response();
    await listOrdersController(res, 'user');
    expect(res.end).toHaveBeenCalledWith('{"orders":[]}');
    const error = new Error('unexpected');
    vi.mocked(service.getOrder).mockRejectedValueOnce(error);
    await expect(getOrderController(res, 'user', 'id')).rejects.toBe(error);
  });
});
