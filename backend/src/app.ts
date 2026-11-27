import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { routes } from './routes/index.js';

export function createApp(frontendOrigin: string) {
  return createServer(async (req: IncomingMessage, res: ServerResponse) => {
    try {
      res.setHeader('Vary', 'Origin');
      if (req.headers.origin === frontendOrigin) {
        res.setHeader('Access-Control-Allow-Origin', frontendOrigin);
      }
      if (req.method === 'OPTIONS' && req.headers.origin) {
        if (req.headers.origin !== frontendOrigin) {
          res.writeHead(403).end();
          return;
        }
        res
          .writeHead(204, {
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          })
          .end();
        return;
      }
      await routes(req, res);
    } catch (error) {
      console.error('Unhandled request error:', error);
      if (res.headersSent) {
        res.destroy();
      } else {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Internal Server Error' }));
      }
    }
  });
}
