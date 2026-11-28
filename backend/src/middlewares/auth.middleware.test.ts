import type { IncomingMessage, ServerResponse } from 'node:http';
import { errors } from 'jose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidCredentialsError } from '../errors/auth.errors.js';
import { sendJson } from '../http/json.js';
import { isSessionActive } from '../repositories/session.repository.js';
import { verifyAccessToken } from '../services/token.js';
import { requireAuth } from './auth.middleware.js';

vi.mock('../services/token.js', () => ({ verifyAccessToken: vi.fn() }));
vi.mock('../repositories/session.repository.js', () => ({ isSessionActive: vi.fn() }));
vi.mock('../http/json.js', () => ({ sendJson: vi.fn() }));

const response = {} as ServerResponse;
const request = (authorization?: string) =>
  ({ headers: authorization ? { authorization } : {} }) as IncomingMessage;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(verifyAccessToken).mockResolvedValue({ userId: 'user-id', sessionId: 'session-id' });
  vi.mocked(isSessionActive).mockResolvedValue(true);
});

describe('session-based authentication', () => {
  it('checks the session and returns the user for a valid access token', async () => {
    await expect(requireAuth(request('Bearer token'), response)).resolves.toBe('user-id');
    expect(verifyAccessToken).toHaveBeenCalledWith('token');
    expect(isSessionActive).toHaveBeenCalledWith('session-id', 'user-id');
    expect(sendJson).not.toHaveBeenCalled();
  });

  it('rejects a revoked, expired, missing or mismatched session', async () => {
    vi.mocked(isSessionActive).mockResolvedValueOnce(false);
    await expect(requireAuth(request('Bearer token'), response)).resolves.toBeNull();
    expect(sendJson).toHaveBeenCalledWith(response, 401, { error: 'Unauthorized' });
  });

  it.each([undefined, 'Basic token', 'Bearer', 'Bearer token extra'])(
    'rejects malformed or missing credentials without querying the session',
    async (header) => {
      await expect(requireAuth(request(header), response)).resolves.toBeNull();
      expect(verifyAccessToken).not.toHaveBeenCalled();
      expect(isSessionActive).not.toHaveBeenCalled();
      expect(sendJson).toHaveBeenCalledWith(response, 401, { error: 'Unauthorized' });
    },
  );

  it.each([new errors.JWTExpired('expired', {}, 'exp'), new InvalidCredentialsError()])(
    'rejects invalid JWTs before looking up the session',
    async (error) => {
      vi.mocked(verifyAccessToken).mockRejectedValueOnce(error);
      await expect(requireAuth(request('Bearer token'), response)).resolves.toBeNull();
      expect(isSessionActive).not.toHaveBeenCalled();
      expect(sendJson).toHaveBeenCalledWith(response, 401, { error: 'Unauthorized' });
    },
  );

  it('propagates database failures instead of treating them as authentication failures', async () => {
    const error = new Error('database unavailable');
    vi.mocked(isSessionActive).mockRejectedValueOnce(error);
    await expect(requireAuth(request('Bearer token'), response)).rejects.toBe(error);
    expect(sendJson).not.toHaveBeenCalled();
  });
});
