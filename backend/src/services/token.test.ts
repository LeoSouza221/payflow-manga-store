import { SignJWT, errors } from 'jose';
import { describe, expect, it, vi } from 'vitest';
import { InvalidCredentialsError } from '../errors/auth.errors.js';
import {
  hashRefreshToken,
  newRefreshToken,
  parseRefreshToken,
  signAccessToken,
  verifyAccessToken,
} from './token.js';

vi.mock('../config/config.js', () => ({
  config: { jwtSecret: 'test-secret-with-at-least-32-bytes', accessTtl: '15m' },
}));

const userId = 'c55cd314-2de6-4d4a-9cc3-ae4b54e1891e';
const sessionId = 'f7d8ee5b-bb66-498f-9ea1-aa111dc0eaed';

describe('tokens', () => {
  it('signs and verifies a JWT and rejects an expired one', async () => {
    expect(await verifyAccessToken(await signAccessToken(userId, sessionId))).toEqual({
      userId,
      sessionId,
    });
    const now = Math.floor(Date.now() / 1000);
    const expired = await new SignJWT({ sid: sessionId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuedAt(now - 120)
      .setExpirationTime(now - 60)
      .sign(new TextEncoder().encode('test-secret-with-at-least-32-bytes'));
    await expect(verifyAccessToken(expired)).rejects.toBeInstanceOf(errors.JWTExpired);
  });

  it('generates distinct opaque refresh tokens and parses their session IDs', () => {
    const first = newRefreshToken(userId);
    const second = newRefreshToken(userId);
    expect(first).not.toBe(second);
    expect(parseRefreshToken(first)).toBe(userId);
    expect(parseRefreshToken('invalid')).toBeNull();
    expect(hashRefreshToken(first)).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rejects a signed access token with an invalid subject', async () => {
    const token = await new SignJWT({ sid: sessionId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('not-a-uuid')
      .setIssuedAt()
      .setExpirationTime('15m')
      .sign(new TextEncoder().encode('test-secret-with-at-least-32-bytes'));
    await expect(verifyAccessToken(token)).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it.each([undefined, 'not-a-uuid', 42])(
    'rejects a missing or invalid session claim',
    async (sid) => {
      const token = await new SignJWT(sid === undefined ? {} : { sid })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(userId)
        .setIssuedAt()
        .setExpirationTime('15m')
        .sign(new TextEncoder().encode('test-secret-with-at-least-32-bytes'));
      await expect(verifyAccessToken(token)).rejects.toThrow();
    },
  );
});
