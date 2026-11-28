import type { IncomingMessage, ServerResponse } from 'node:http';
import { OrderNotFoundError } from '../errors/order.errors.js';
import {
  InvalidPaymentInputError,
  PaymentConflictError,
  PaymentGatewayResponseError,
  PaymentGatewayTimeoutError,
  PaymentGatewayUnavailableError,
  PaymentNotFoundError,
} from '../errors/payment.errors.js';
import { BodyTooLargeError, InvalidJsonBodyError, readJsonBody, sendJson } from '../http/json.js';
import { createPayment, getPayment } from '../services/payment.service.js';

function handleError(res: ServerResponse, error: unknown): void {
  if (error instanceof BodyTooLargeError)
    return sendJson(res, 413, { error: 'Request body too large' });
  if (error instanceof InvalidJsonBodyError || error instanceof InvalidPaymentInputError)
    return sendJson(res, 400, { error: 'Invalid request body' });
  if (error instanceof OrderNotFoundError || error instanceof PaymentNotFoundError)
    return sendJson(res, 404, { error: 'Order or payment not found' });
  if (error instanceof PaymentConflictError)
    return sendJson(res, 409, { error: 'Payment attempt unavailable; review its local state' });
  if (error instanceof PaymentGatewayResponseError)
    return sendJson(res, 502, { error: 'Invalid gateway response or amount' });
  if (error instanceof PaymentGatewayTimeoutError)
    return sendJson(res, 504, { error: 'Gateway timeout' });
  if (error instanceof PaymentGatewayUnavailableError)
    return sendJson(res, 503, { error: 'Gateway unavailable' });
  throw error;
}

export async function createPaymentController(
  req: IncomingMessage,
  res: ServerResponse,
  userId: string,
  orderId: string,
): Promise<void> {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
    req.resume();
    return sendJson(res, 415, { error: 'Content-Type must be application/json' });
  }
  try {
    const payment = await createPayment(userId, orderId, await readJsonBody(req));
    sendJson(res, 200, { payment }, { 'Cache-Control': 'no-store' });
  } catch (error) {
    handleError(res, error);
  }
}

export async function getPaymentController(
  res: ServerResponse,
  userId: string,
  orderId: string,
): Promise<void> {
  try {
    sendJson(
      res,
      200,
      { payment: await getPayment(userId, orderId) },
      { 'Cache-Control': 'no-store' },
    );
  } catch (error) {
    handleError(res, error);
  }
}
