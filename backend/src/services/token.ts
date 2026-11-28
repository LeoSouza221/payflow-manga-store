import { createHash, randomBytes } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { config } from '../config/config.js';
import { InvalidCredentialsError } from '../errors/auth.errors.js';

const secret = new TextEncoder().encode(config.jwtSecret);
const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const refreshPattern = new RegExp(`^(${uuid})\\.([A-Za-z0-9_-]{43})$`, 'i');
const uuidPattern = new RegExp(`^${uuid}$`, 'i');

export function newRefreshToken(sessionId: string): string {
  return `${sessionId}.${randomBytes(32).toString('base64url')}`;
}

export function parseRefreshToken(value: string): string | null {
  return refreshPattern.exec(value)?.[1] ?? null;
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function signAccessToken(userId: string): Promise<string> {
  return new SignJWT()
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(config.accessTtl)
    .sign(secret);
}

export async function verifyAccessToken(token: string): Promise<string> {
  const { payload } = await jwtVerify(token, secret, {
    algorithms: ['HS256'],
    requiredClaims: ['sub', 'iat', 'exp'],
  });
  if (!payload.sub || !uuidPattern.test(payload.sub)) throw new InvalidCredentialsError();
  return payload.sub;
}
