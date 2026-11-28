import type { IncomingMessage, ServerResponse } from 'node:http';
import { meController } from '../controllers/auth.controller.js';
import { sendJson } from '../http/json.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

export async function userRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
): Promise<void> {
  if (path !== '/api/users/me') {
    sendJson(res, 404, { error: 'Not Found' });
    return;
  }
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method Not Allowed' }, { Allow: 'GET' });
    return;
  }

  const userId = await requireAuth(req, res);

  if (userId) await meController(res, userId);
}
