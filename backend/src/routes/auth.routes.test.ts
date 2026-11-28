import type { IncomingMessage, ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as controllers from '../controllers/auth.controller.js';
import { rateLimit } from '../middlewares/rate-limit.middleware.js';
import { authRoutes } from './auth.routes.js';

vi.mock('../controllers/auth.controller.js', () => ({
  registerController: vi.fn(),
  loginController: vi.fn(),
  refreshController: vi.fn(),
  logoutController: vi.fn(),
}));
vi.mock('../middlewares/rate-limit.middleware.js', () => ({ rateLimit: vi.fn() }));

const req = { method: 'POST', resume: vi.fn() } as unknown as IncomingMessage;
const res = { writeHead: vi.fn(), end: vi.fn() } as unknown as ServerResponse;

beforeEach(() => {
  vi.clearAllMocks();
  req.method = 'POST';
  vi.mocked(rateLimit).mockReturnValue(true);
});

describe('authentication routes', () => {
  it.each([
    ['/api/auth/register', 'registerController'],
    ['/api/auth/login', 'loginController'],
    ['/api/auth/refresh', 'refreshController'],
    ['/api/auth/logout', 'logoutController'],
  ] as const)('dispatches %s', async (path, handler) => {
    await authRoutes(req, res, path);
    expect(controllers[handler]).toHaveBeenCalledWith(req, res);
  });

  it('rejects unsupported methods before calling a controller', async () => {
    req.method = 'GET';
    await authRoutes(req, res, '/api/auth/login');
    expect(res.writeHead).toHaveBeenCalledWith(405, expect.objectContaining({ Allow: 'POST' }));
    expect(controllers.loginController).not.toHaveBeenCalled();
  });

  it('does not dispatch when rate limited or the path is invalid', async () => {
    vi.mocked(rateLimit).mockReturnValue(false);
    await authRoutes(req, res, '/api/auth/login');
    await authRoutes(req, res, '/api/auth/login/extra');
    expect(controllers.loginController).not.toHaveBeenCalled();
    expect(res.writeHead).toHaveBeenCalledWith(404, expect.anything());
  });
});
