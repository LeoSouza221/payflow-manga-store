import type { IncomingMessage, ServerResponse } from 'node:http';
import { authRoutes } from './auth.routes.js';
import { userRoutes } from './user.routes.js';
import { mangaRoutes } from './manga.routes.js';
import { orderRoutes } from './order.routes.js';

export async function routes(req: IncomingMessage, res: ServerResponse): Promise<void> {
  res.setHeader('Content-Type', 'application/json');
  const url = new URL(req.url ?? '/', 'http://localhost');
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/health') {
    res.writeHead(200).end(JSON.stringify({ status: 'ok' }));
    return;
  }
  if (pathname === '/api/auth' || pathname.startsWith('/api/auth/')) {
    await authRoutes(req, res, pathname);
    return;
  }
  if (pathname === '/api/users' || pathname.startsWith('/api/users/')) {
    await userRoutes(req, res, pathname);
    return;
  }
  if (pathname === '/api/mangas' || pathname.startsWith('/api/mangas/')) {
    await mangaRoutes(req, res, url);
    return;
  }
  if (pathname === '/api/orders' || pathname.startsWith('/api/orders/')) {
    await orderRoutes(req, res, url);
    return;
  }
  res.writeHead(404).end(JSON.stringify({ error: 'Not Found' }));
}
