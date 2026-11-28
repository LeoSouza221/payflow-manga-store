import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rateLimit } from './rate-limit.middleware.js';

afterEach(() => vi.useRealTimers());

describe('rate limiter', () => {
  it('limits each action per IP and resets after the window', () => {
    vi.useFakeTimers();
    const req = { socket: { remoteAddress: '192.0.2.10' } } as IncomingMessage;
    const res = { writeHead: vi.fn(), end: vi.fn() } as unknown as ServerResponse;
    for (let i = 0; i < 20; i++) expect(rateLimit(req, res, '/login')).toBe(true);
    expect(rateLimit(req, res, '/login')).toBe(false);
    expect(res.writeHead).toHaveBeenCalledWith(
      429,
      expect.objectContaining({ 'Retry-After': '60' }),
    );
    expect(rateLimit(req, res, '/refresh')).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(rateLimit(req, res, '/login')).toBe(true);
  });
});
