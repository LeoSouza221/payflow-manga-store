import type { IncomingMessage, ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createOrderController,
  getOrderController,
  listOrdersController,
} from '../controllers/order.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { orderRoutes } from './order.routes.js';

vi.mock('../controllers/order.controller.js', () => ({
  createOrderController: vi.fn(),
  getOrderController: vi.fn(),
  listOrdersController: vi.fn(),
}));
vi.mock('../middlewares/auth.middleware.js', () => ({ requireAuth: vi.fn() }));
const id = 'f7d8ee5b-bb66-498f-9ea1-aa111dc0eaed';
const request = (method: string) => ({ method, resume: vi.fn() }) as unknown as IncomingMessage;
const response = () => ({ writeHead: vi.fn(), end: vi.fn() }) as unknown as ServerResponse;
const url = (path: string) => new URL(path, 'http://localhost');

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireAuth).mockResolvedValue('user');
});

describe('order routes', () => {
  it('dispatches each authenticated operation with the user identity', async () => {
    const res = response();
    const post = request('POST');
    await orderRoutes(post, res, url('/api/orders'));
    expect(createOrderController).toHaveBeenCalledWith(post, res, 'user');
    await orderRoutes(request('GET'), res, url('/api/orders'));
    expect(listOrdersController).toHaveBeenCalledWith(res, 'user');
    await orderRoutes(request('GET'), res, url(`/api/orders/${id}`));
    expect(getOrderController).toHaveBeenCalledWith(res, 'user', id);
  });

  it.each([
    ['POST', '/api/orders'],
    ['GET', '/api/orders'],
    ['GET', `/api/orders/${id}`],
  ])('does not dispatch %s %s when authentication fails', async (method, path) => {
    vi.mocked(requireAuth).mockResolvedValueOnce(null);
    await orderRoutes(request(method), response(), url(path));
    expect(createOrderController).not.toHaveBeenCalled();
    expect(listOrdersController).not.toHaveBeenCalled();
    expect(getOrderController).not.toHaveBeenCalled();
  });

  it.each([
    ['GET', '/api/orders/invalid', 400],
    ['GET', `/api/orders/${id}/extra`, 404],
    ['GET', '/api/orders?unexpected=1', 400],
    ['DELETE', '/api/orders', 405],
    ['POST', `/api/orders/${id}`, 405],
  ])('validates %s %s before authentication', async (method, path, status) => {
    const res = response();
    await orderRoutes(request(method), res, url(path));
    expect(res.writeHead).toHaveBeenCalledWith(status, expect.any(Object));
    expect(requireAuth).not.toHaveBeenCalled();
  });
});
