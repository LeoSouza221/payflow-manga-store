import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EmailAlreadyInUseError,
  InvalidCredentialsError,
  InvalidInputError,
} from '../errors/auth.errors.js';
import * as users from '../repositories/user.repository.js';
import * as sessions from '../repositories/session.repository.js';
import { hashPassword } from './password.js';
import { getMe, login, logout, refresh, register } from './auth.service.js';
import {
  hashRefreshToken,
  newRefreshToken,
  parseRefreshToken,
  verifyAccessToken,
} from './token.js';

vi.mock('../config/config.js', () => ({
  config: { jwtSecret: 'test-secret-with-at-least-32-bytes', accessTtl: '15m', refreshTtlDays: 7 },
}));
vi.mock('../repositories/user.repository.js', () => ({
  createUser: vi.fn(),
  findUserByEmail: vi.fn(),
  findUserById: vi.fn(),
}));
vi.mock('../repositories/session.repository.js', () => ({
  createSession: vi.fn(),
  findSessionUser: vi.fn(),
  rotateSession: vi.fn(),
  revokeSession: vi.fn(),
}));

const userId = 'c55cd314-2de6-4d4a-9cc3-ae4b54e1891e';
const sessionId = 'f7d8ee5b-bb66-498f-9ea1-aa111dc0eaed';
const metadata = { userAgent: null, ipAddress: null };
const user = {
  id: userId,
  name: 'Reader',
  email: 'reader@example.com',
  createdAt: new Date('2025-01-01T00:00:00Z'),
  updatedAt: new Date('2025-01-01T00:00:00Z'),
};

beforeEach(() => vi.resetAllMocks());

describe('registration', () => {
  it('normalizes input and hashes the password before saving', async () => {
    vi.mocked(users.createUser).mockResolvedValue(user);
    await register({
      name: '  Reader  ',
      email: ' Reader@Example.com ',
      password: 'secure-password',
    });
    const [name, email, hash] = vi.mocked(users.createUser).mock.calls[0]!;
    expect([name, email]).toEqual(['Reader', 'reader@example.com']);
    expect(hash).toMatch(/^scrypt\$/);
    expect(hash).not.toContain('secure-password');
  });

  it.each([
    null,
    [],
    'user',
    {},
    { name: '', email: 'a@example.com', password: 'validpass' },
    { name: 'x'.repeat(101), email: 'a@example.com', password: 'validpass' },
    { name: 'a\u0000b', email: 'a@example.com', password: 'validpass' },
    { name: 'User', email: 123, password: 'validpass' },
    { name: 'User', email: `${'a'.repeat(250)}@example.com`, password: 'validpass' },
    { name: 'User', email: 'a\u0000@example.com', password: 'validpass' },
    { name: 'User', email: 'bad', password: 'validpass' },
    { name: 'User', email: 'a@example.com', password: 'short' },
    { name: 'User', email: 'a@example.com', password: 'a'.repeat(73) },
    { name: 'User', email: 'a@example.com', password: 'valid\u0000pass' },
    { name: 'User', email: 'a@example.com', password: 'validpass', role: 'admin' },
  ])('rejects invalid registration without persisting', async (input) => {
    await expect(register(input)).rejects.toBeInstanceOf(InvalidInputError);
    expect(users.createUser).not.toHaveBeenCalled();
  });

  it('propagates duplicate-email errors', async () => {
    vi.mocked(users.createUser).mockRejectedValue(new EmailAlreadyInUseError());
    await expect(
      register({ name: 'User', email: 'a@example.com', password: 'validpass' }),
    ).rejects.toBeInstanceOf(EmailAlreadyInUseError);
  });
});

describe('session authentication', () => {
  it('stores only a hash of the refresh token on login', async () => {
    const hash = await hashPassword('validpass');
    vi.mocked(users.findUserByEmail).mockResolvedValue({
      id: user.id,
      name: user.name,
      email: user.email,
      password_hash: hash,
      created_at: user.createdAt,
      updated_at: user.updatedAt,
    });
    const result = await login({ email: user.email, password: 'validpass' }, metadata);
    expect(result.user).toEqual(user);
    expect(sessions.createSession).toHaveBeenCalledOnce();
    const storedHash = vi.mocked(sessions.createSession).mock.calls[0]?.[2];
    expect(storedHash).toMatch(/^[a-f0-9]{64}$/);
    expect(storedHash).not.toBe(result.refreshToken);
    expect(await verifyAccessToken(result.accessToken)).toEqual({
      userId,
      sessionId: parseRefreshToken(result.refreshToken),
    });
  });

  it('rejects invalid credentials without creating a session', async () => {
    vi.mocked(users.findUserByEmail).mockResolvedValue(null);
    await expect(
      login({ email: user.email, password: 'validpass' }, metadata),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(sessions.createSession).not.toHaveBeenCalled();
  });

  it('rejects a failed token rotation', async () => {
    vi.mocked(sessions.findSessionUser).mockResolvedValue(userId);
    vi.mocked(sessions.rotateSession).mockResolvedValue(false);
    await expect(refresh({ refreshToken: newRefreshToken(sessionId) })).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
  });

  it('rejects an incorrect password for an existing user', async () => {
    const hash = await hashPassword('validpass');
    vi.mocked(users.findUserByEmail).mockResolvedValue({
      id: user.id,
      name: user.name,
      email: user.email,
      password_hash: hash,
      created_at: user.createdAt,
      updated_at: user.updatedAt,
    });
    await expect(
      login({ email: user.email, password: 'wrong-password' }, metadata),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(sessions.createSession).not.toHaveBeenCalled();
  });

  it('rotates a valid refresh token using hashes and returns a new token pair', async () => {
    const oldToken = newRefreshToken(sessionId);
    vi.mocked(sessions.findSessionUser).mockResolvedValue(userId);
    vi.mocked(sessions.rotateSession).mockResolvedValue(true);
    const result = await refresh({ refreshToken: oldToken });
    expect(result.refreshToken).not.toBe(oldToken);
    expect(result.accessToken).toEqual(expect.any(String));
    expect(await verifyAccessToken(result.accessToken)).toEqual({ userId, sessionId });
    expect(sessions.rotateSession).toHaveBeenCalledWith(
      sessionId,
      hashRefreshToken(oldToken),
      hashRefreshToken(result.refreshToken),
    );
  });

  it.each([
    [{}, InvalidInputError],
    [{ refreshToken: 1 }, InvalidInputError],
    [{ refreshToken: 'invalid' }, InvalidCredentialsError],
    [{ refreshToken: 'invalid', extra: true }, InvalidInputError],
  ])('rejects invalid refresh inputs without touching the repository', async (input, error) => {
    await expect(refresh(input)).rejects.toBeInstanceOf(error);
    expect(sessions.findSessionUser).not.toHaveBeenCalled();
  });

  it('rejects a token whose session is missing', async () => {
    vi.mocked(sessions.findSessionUser).mockResolvedValue(null);
    await expect(refresh({ refreshToken: newRefreshToken(sessionId) })).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
    expect(sessions.rotateSession).not.toHaveBeenCalled();
  });

  it('revokes the matching session hash on logout', async () => {
    const token = newRefreshToken(sessionId);
    await logout({ refreshToken: token });
    expect(sessions.revokeSession).toHaveBeenCalledWith(sessionId, hashRefreshToken(token));
  });

  it('rejects invalid logout input and propagates repository failures', async () => {
    await expect(logout({ refreshToken: 'invalid' })).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
    expect(sessions.revokeSession).not.toHaveBeenCalled();
    const error = new Error('database unavailable');
    vi.mocked(sessions.revokeSession).mockRejectedValueOnce(error);
    await expect(logout({ refreshToken: newRefreshToken(sessionId) })).rejects.toBe(error);
  });

  it('returns the current user or rejects if the user no longer exists', async () => {
    vi.mocked(users.findUserById).mockResolvedValueOnce(user).mockResolvedValueOnce(null);
    await expect(getMe(userId)).resolves.toEqual(user);
    expect(users.findUserById).toHaveBeenCalledWith(userId);
    await expect(getMe(userId)).rejects.toBeInstanceOf(InvalidCredentialsError);
  });
});
