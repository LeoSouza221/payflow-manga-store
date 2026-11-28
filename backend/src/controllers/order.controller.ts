import type { IncomingMessage, ServerResponse } from 'node:http';
import { InvalidCredentialsError } from '../errors/auth.errors.js';
import {
  MangaDexResponseError,
  MangaDexTimeoutError,
  MangaDexUnavailableError,
  MangaNotFoundError,
} from '../errors/manga.errors.js';
import { InvalidOrderError, OrderNotFoundError } from '../errors/order.errors.js';
import { BodyTooLargeError, InvalidJsonBodyError, readJsonBody, sendJson } from '../http/json.js';
import { createOrder, getOrder, listOrders } from '../services/order.service.js';

function handleError(res: ServerResponse, error: unknown): void {
  if (error instanceof InvalidCredentialsError)
    return sendJson(res, 401, { error: 'Unauthorized' });
  if (error instanceof BodyTooLargeError)
    return sendJson(res, 413, { error: 'Request body too large' });
  if (error instanceof InvalidJsonBodyError || error instanceof InvalidOrderError)
    return sendJson(res, 400, { error: 'Invalid request body' });
  if (error instanceof OrderNotFoundError || error instanceof MangaNotFoundError)
    return sendJson(res, 404, { error: 'Order or manga not found' });
  if (error instanceof MangaDexTimeoutError)
    return sendJson(res, 504, { error: 'MangaDex timeout' });
  if (error instanceof MangaDexUnavailableError)
    return sendJson(res, 503, { error: 'MangaDex unavailable' });
  if (error instanceof MangaDexResponseError)
    return sendJson(res, 502, { error: 'Invalid MangaDex response' });
  throw error;
}

export async function createOrderController(
  req: IncomingMessage,
  res: ServerResponse,
  userId: string,
): Promise<void> {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
    req.resume();
    return sendJson(res, 415, { error: 'Content-Type must be application/json' });
  }
  try {
    const order = await createOrder(userId, await readJsonBody(req));
    sendJson(res, 201, { order }, { 'Cache-Control': 'no-store' });
  } catch (error) {
    handleError(res, error);
  }
}

export async function listOrdersController(res: ServerResponse, userId: string): Promise<void> {
  try {
    sendJson(res, 200, { orders: await listOrders(userId) }, { 'Cache-Control': 'no-store' });
  } catch (error) {
    handleError(res, error);
  }
}

export async function getOrderController(
  res: ServerResponse,
  userId: string,
  id: string,
): Promise<void> {
  try {
    sendJson(res, 200, { order: await getOrder(userId, id) }, { 'Cache-Control': 'no-store' });
  } catch (error) {
    handleError(res, error);
  }
}
