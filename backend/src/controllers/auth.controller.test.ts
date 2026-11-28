import { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EmailAlreadyInUseError,
  InvalidCredentialsError,
  InvalidInputError,
} from '../errors/auth.errors.js';
import * as auth from '../services/auth.service.js';
import {
  loginController,
  logoutController,
  meController,
  refreshController,
  registerController,
} from './auth.controller.js';

vi.mock('../services/auth.service.js', () => ({
  register: vi.fn(),
  login: vi.fn(),
  refresh: vi.fn(),
  logout: vi.fn(),
  getMe: vi.fn(),
}));

const user = {
  id: 'user-id',
  name: 'Reader',
  email: 'reader@example.com',
  createdAt: new Date('2025-01-01T00:00:00Z'),
  updatedAt: new Date('2025-01-01T00:00:00Z'),
};
const tokens = { accessToken: 'access-token', refreshToken: 'refresh-token' };

function response() {
  return {
    writeHead: vi.fn(),
    end: vi.fn(),
  } as unknown as ServerResponse;
}

function request(contentType = 'application/json', remoteAddress: string | null = '127.0.0.1') {
  return Object.assign(new EventEmitter(), {
    headers: { 'content-type': contentType, 'user-agent': 'browser' },
    socket: { remoteAddress },
    resume: vi.fn(),
  }) as unknown as IncomingMessage;
}

async function send(
  controller: (req: IncomingMessage, res: ServerResponse) => Promise<void>,
  body: string,
) {
  const req = request();
  const res = response();
  const pending = controller(req, res);
  req.emit('data', Buffer.from(body));
  req.emit('end');
  await pending;
  return { req, res };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(auth.register).mockResolvedValue(user);
  vi.mocked(auth.login).mockResolvedValue({ user, ...tokens });
  vi.mocked(auth.refresh).mockResolvedValue(tokens);
  vi.mocked(auth.logout).mockResolvedValue();
  vi.mocked(auth.getMe).mockResolvedValue(user);
});

describe('authentication controllers', () => {
  it('creates a user and does not cache the response', async () => {
    const body = { name: 'Reader', email: 'reader@example.com', password: 'secure-password' };
    const { res } = await send(registerController, JSON.stringify(body));
    expect(auth.register).toHaveBeenCalledWith(body);
    expect(res.writeHead).toHaveBeenCalledWith(201, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    });
    expect(res.end).toHaveBeenCalledWith(JSON.stringify({ user }));
  });

  it('logs in and passes connection metadata to the service', async () => {
    const body = { email: user.email, password: 'secure-password' };
    const { res } = await send(loginController, JSON.stringify(body));
    expect(auth.login).toHaveBeenCalledWith(body, {
      userAgent: 'browser',
      ipAddress: '127.0.0.1',
    });
    expect(res.writeHead).toHaveBeenCalledWith(
      200,
      expect.objectContaining({ 'Cache-Control': 'no-store' }),
    );
    expect(res.end).toHaveBeenCalledWith(JSON.stringify({ user, ...tokens }));
  });

  it('uses null metadata when the connection has no user agent or address', async () => {
    const req = request('application/json', null);
    delete req.headers['user-agent'];
    const res = response();
    const pending = loginController(req, res);
    req.emit('data', Buffer.from('{}'));
    req.emit('end');
    await pending;
    expect(auth.login).toHaveBeenCalledWith({}, { userAgent: null, ipAddress: null });
  });

  it('refreshes and logs out using the request body', async () => {
    const body = { refreshToken: 'refresh-token' };
    const refreshed = await send(refreshController, JSON.stringify(body));
    expect(auth.refresh).toHaveBeenCalledWith(body);
    expect(refreshed.res.end).toHaveBeenCalledWith(JSON.stringify(tokens));
    const loggedOut = await send(logoutController, JSON.stringify(body));
    expect(auth.logout).toHaveBeenCalledWith(body);
    expect(loggedOut.res.writeHead).toHaveBeenCalledWith(200, expect.anything());
    expect(loggedOut.res.end).toHaveBeenCalledWith(JSON.stringify({ message: 'Session revoked' }));
  });

  it('rejects unsupported content type without invoking the service', async () => {
    const req = request('text/plain');
    const res = response();
    await registerController(req, res);
    expect(res.writeHead).toHaveBeenCalledWith(415, expect.anything());
    expect(res.end).toHaveBeenCalledWith(
      JSON.stringify({ error: 'Content-Type must be application/json' }),
    );
    expect(req.resume).toHaveBeenCalledOnce();
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('rejects a missing content type', async () => {
    const req = request();
    delete req.headers['content-type'];
    const res = response();
    await registerController(req, res);
    expect(res.writeHead).toHaveBeenCalledWith(415, expect.anything());
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('rejects malformed or oversized JSON before invoking the service', async () => {
    const invalid = await send(registerController, '{');
    expect(invalid.res.writeHead).toHaveBeenCalledWith(400, expect.anything());
    const oversized = await send(registerController, 'x'.repeat(16 * 1024 + 1));
    expect(oversized.res.writeHead).toHaveBeenCalledWith(413, expect.anything());
    expect(auth.register).not.toHaveBeenCalled();
  });

  it.each([
    [new InvalidInputError(), 400, 'Invalid request body'],
    [new InvalidCredentialsError(), 401, 'Invalid credentials'],
    [new EmailAlreadyInUseError(), 409, 'Email already in use'],
  ])('maps typed errors to HTTP responses', async (error, status, message) => {
    vi.mocked(auth.register).mockRejectedValueOnce(error);
    const { res } = await send(registerController, '{}');
    expect(res.writeHead).toHaveBeenCalledWith(status, { 'Content-Type': 'application/json' });
    expect(res.end).toHaveBeenCalledWith(JSON.stringify({ error: message }));
  });

  it('propagates unexpected errors to the global error handler', async () => {
    const error = new Error('database unavailable');
    vi.mocked(auth.register).mockRejectedValueOnce(error);
    await expect(send(registerController, '{}')).rejects.toBe(error);
  });

  it('returns the authenticated user and handles a missing user', async () => {
    const res = response();
    await meController(res, user.id);
    expect(auth.getMe).toHaveBeenCalledWith(user.id);
    expect(res.writeHead).toHaveBeenCalledWith(
      200,
      expect.objectContaining({ 'Cache-Control': 'no-store' }),
    );
    expect(res.end).toHaveBeenCalledWith(JSON.stringify({ user }));
    vi.mocked(auth.getMe).mockRejectedValueOnce(new InvalidCredentialsError());
    const denied = response();
    await meController(denied, user.id);
    expect(denied.writeHead).toHaveBeenCalledWith(401, expect.anything());
    expect(denied.end).toHaveBeenCalledWith(JSON.stringify({ error: 'Unauthorized' }));
  });

  it('propagates unexpected user lookup errors', async () => {
    const error = new Error('database unavailable');
    vi.mocked(auth.getMe).mockRejectedValueOnce(error);
    await expect(meController(response(), user.id)).rejects.toBe(error);
  });
});
