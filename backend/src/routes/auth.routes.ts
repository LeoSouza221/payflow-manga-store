import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  loginController,
  logoutController,
  refreshController,
  registerController,
} from '../controllers/auth.controller.js';
import { sendJson } from '../http/json.js';
import { rateLimit } from '../middlewares/rate-limit.middleware.js';

const handlers = {
  '/api/auth/register': registerController,
  '/api/auth/login': loginController,
  '/api/auth/refresh': refreshController,
  '/api/auth/logout': logoutController,
};

export async function authRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
): Promise<void> {
  if (!(path in handlers)) {
    sendJson(res, 404, { error: 'Not Found' });
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed' }, { Allow: 'POST' });
    return;
  }
  if (!rateLimit(req, res, path)) {
    req.resume();
    return;
  }
  await handlers[path as keyof typeof handlers](req, res);
}
