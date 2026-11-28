import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  createOrderController,
  getOrderController,
  listOrdersController,
} from '../controllers/order.controller.js';
import {
  createPaymentController,
  getPaymentController,
} from '../controllers/payment.controller.js';
import { sendJson } from '../http/json.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { rateLimit } from '../middlewares/rate-limit.middleware.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function orderRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  const parts = url.pathname.split('/');
  const isList = url.pathname === '/api/orders';
  const isDetail = parts.length === 4 && parts[1] === 'api' && parts[2] === 'orders';
  const isPayment =
    parts.length === 5 && parts[1] === 'api' && parts[2] === 'orders' && parts[4] === 'payment';

  if (!isList && !isDetail && !isPayment) return sendJson(res, 404, { error: 'Not Found' });
  if ((isDetail || isPayment) && (!parts[3] || !uuid.test(parts[3])))
    return sendJson(res, 400, { error: 'Invalid order ID' });
  if (url.search) return sendJson(res, 400, { error: 'Invalid query' });
  if (
    (isList && req.method !== 'GET' && req.method !== 'POST') ||
    (isDetail && req.method !== 'GET') ||
    (isPayment && req.method !== 'GET' && req.method !== 'POST')
  ) {
    return sendJson(
      res,
      405,
      { error: 'Method Not Allowed' },
      { Allow: isList || isPayment ? 'GET, POST' : 'GET' },
    );
  }
  const userId = await requireAuth(req, res);
  if (!userId) {
    req.resume();
    return;
  }
  if (isPayment) {
    if (req.method === 'POST') {
      if (!rateLimit(req, res, '/api/orders/payment')) {
        req.resume();
        return;
      }
      return createPaymentController(req, res, userId, parts[3]!);
    }
    return getPaymentController(res, userId, parts[3]!);
  }
  if (isDetail) return getOrderController(res, userId, parts[3]!);
  if (req.method === 'POST') return createOrderController(req, res, userId);
  return listOrdersController(res, userId);
}
