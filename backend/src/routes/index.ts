import type { IncomingMessage, ServerResponse } from 'node:http';

export function routes(req: IncomingMessage, res: ServerResponse): void {
  res.setHeader('Content-Type', 'application/json');
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
  if (req.method === 'GET' && pathname === '/health') {
    res.writeHead(200).end(JSON.stringify({ status: 'ok' }));
    return;
  }
  res.writeHead(404).end(JSON.stringify({ error: 'Not Found' }));
}
