import type { IncomingMessage, ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createOrderController,
  getOrderController,
  listOrdersController,
} from '../controllers/order.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import {
  createPaymentController,
  getPaymentController,
} from '../controllers/payment.controller.js';
import { rateLimit } from '../middlewares/rate-limit.middleware.js';
import { orderRoutes } from './order.routes.js';

vi.mock('../controllers/order.controller.js', () => ({
  createOrderController: vi.fn(),
  getOrderController: vi.fn(),
  listOrdersController: vi.fn(),
}));
vi.mock('../middlewares/auth.middleware.js', () => ({ requireAuth: vi.fn() }));
vi.mock('../middlewares/rate-limit.middleware.js', () => ({ rateLimit: vi.fn() }));
vi.mock('../controllers/payment.controller.js', () => ({
  createPaymentController: vi.fn(),
  getPaymentController: vi.fn(),
}));
const id = 'f7d8ee5b-bb66-498f-9ea1-aa111dc0eaed';
const request = (method: string) => ({ method, resume: vi.fn() }) as unknown as IncomingMessage;
const response = () => ({ writeHead: vi.fn(), end: vi.fn() }) as unknown as ServerResponse;
const url = (path: string) => new URL(path, 'http://localhost');

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireAuth).mockResolvedValue('user');
  vi.mocked(rateLimit).mockReturnValue(true);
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
    ['GET', `/api/orders/${id}/payment`],
    ['POST', `/api/orders/${id}/payment`],
  ])('does not dispatch %s %s when authentication fails', async (method, path) => {
    vi.mocked(requireAuth).mockResolvedValueOnce(null);
    await orderRoutes(request(method), response(), url(path));
    expect(createOrderController).not.toHaveBeenCalled();
    expect(listOrdersController).not.toHaveBeenCalled();
    expect(getOrderController).not.toHaveBeenCalled();
    expect(createPaymentController).not.toHaveBeenCalled();
    expect(getPaymentController).not.toHaveBeenCalled();
  });

  it('dispatches payment routes only after authentication and rate limiting', async () => {
    const res = response();
    const post = request('POST');
    await orderRoutes(post, res, url(`/api/orders/${id}/payment`));
    expect(rateLimit).toHaveBeenCalledWith(post, res, '/api/orders/payment');
    expect(createPaymentController).toHaveBeenCalledWith(post, res, 'user', id);
    await orderRoutes(request('GET'), res, url(`/api/orders/${id}/payment`));
    expect(getPaymentController).toHaveBeenCalledWith(res, 'user', id);
  });

  it('stops creation when rate limiting rejects a request', async () => {
    vi.mocked(rateLimit).mockReturnValueOnce(false);
    const req = request('POST');
    await orderRoutes(req, response(), url(`/api/orders/${id}/payment`));
    expect(req.resume).toHaveBeenCalledOnce();
    expect(createPaymentController).not.toHaveBeenCalled();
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
