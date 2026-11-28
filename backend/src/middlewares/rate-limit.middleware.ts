import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendJson } from '../http/json.js';

const attempts = new Map<string, { count: number; resetAt: number }>();
const windowMs = 60_000;
const limit = 20;
const maxKeys = 10_000;

const cleanup = setInterval(() => {
  const now = Date.now();
  for (const [key, value] of attempts) {
    if (value.resetAt <= now) attempts.delete(key);
  }
}, windowMs);
cleanup.unref();

export function rateLimit(req: IncomingMessage, res: ServerResponse, action: string): boolean {
  const ip = req.socket.remoteAddress;
  if (!ip) throw new Error('Client IP unavailable');
  const now = Date.now();
  const key = `${ip}:${action}`;
  let entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) {
    if (!entry && attempts.size >= maxKeys) {
      sendJson(res, 429, { error: 'Too Many Requests' }, { 'Retry-After': '60' });
      return false;
    }
    entry = { count: 0, resetAt: now + windowMs };
    attempts.set(key, entry);
  }
  entry.count += 1;
  if (entry.count > limit) {
    sendJson(
      res,
      429,
      { error: 'Too Many Requests' },
      {
        'Retry-After': String(Math.ceil((entry.resetAt - now) / 1000)),
      },
    );
    return false;
  }
  return true;
}
