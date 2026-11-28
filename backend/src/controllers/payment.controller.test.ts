import { IncomingMessage } from 'node:http';
import type { ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OrderNotFoundError } from '../errors/order.errors.js';
import {
  InvalidPaymentInputError,
  PaymentConflictError,
  PaymentGatewayResponseError,
  PaymentGatewayTimeoutError,
  PaymentGatewayUnavailableError,
  PaymentNotFoundError,
} from '../errors/payment.errors.js';
import * as service from '../services/payment.service.js';
import { createPaymentController, getPaymentController } from './payment.controller.js';

vi.mock('../services/payment.service.js', () => ({ createPayment: vi.fn(), getPayment: vi.fn() }));
const response = () => ({ writeHead: vi.fn(), end: vi.fn() }) as unknown as ServerResponse;
const request = (contentType = 'application/json') => {
  const req = new IncomingMessage(new Socket());
  req.headers['content-type'] = contentType;
  return req;
};
async function post(body: string) {
  const req = request();
  const res = response();
  const promise = createPaymentController(req, res, 'user', 'order');
  req.emit('data', Buffer.from(body));
  req.emit('end');
  await promise;
  return res;
}
beforeEach(() => vi.resetAllMocks());

describe('payment controller', () => {
  it('creates a simulated payment with an empty JSON object', async () => {
    const res = await post('{}');
    expect(service.createPayment).toHaveBeenCalledWith('user', 'order', {});
    expect(res.writeHead).toHaveBeenCalledWith(
      200,
      expect.objectContaining({ 'Cache-Control': 'no-store' }),
    );
  });
  it('rejects invalid JSON, oversized bodies, and unsupported media types', async () => {
    expect((await post('{')).writeHead).toHaveBeenCalledWith(400, expect.any(Object));
    expect((await post('x'.repeat(17000))).writeHead).toHaveBeenCalledWith(413, expect.any(Object));
    const res = response();
    await createPaymentController(request('text/plain'), res, 'user', 'order');
    expect(res.writeHead).toHaveBeenCalledWith(415, expect.any(Object));
  });
  it.each([
    [new InvalidPaymentInputError(), 400],
    [new OrderNotFoundError(), 404],
    [new PaymentNotFoundError(), 404],
    [new PaymentConflictError(), 409],
    [new PaymentGatewayResponseError(), 502],
    [new PaymentGatewayUnavailableError(), 503],
    [new PaymentGatewayTimeoutError(), 504],
  ])('maps known errors to status %i', async (error, status) => {
    vi.mocked(service.createPayment).mockRejectedValueOnce(error);
    expect((await post('{}')).writeHead).toHaveBeenCalledWith(status, expect.any(Object));
  });
  it('returns local status and propagates unexpected failures', async () => {
    const res = response();
    await getPaymentController(res, 'user', 'order');
    expect(service.getPayment).toHaveBeenCalledWith('user', 'order');
    const error = new Error('unexpected');
    vi.mocked(service.getPayment).mockRejectedValueOnce(error);
    await expect(getPaymentController(res, 'user', 'order')).rejects.toBe(error);
  });
});
