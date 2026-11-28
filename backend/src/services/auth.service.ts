import { randomUUID } from 'node:crypto';
import { config } from '../config/config.js';
import { InvalidCredentialsError, InvalidInputError } from '../errors/auth.errors.js';
import * as users from '../repositories/user.repository.js';
import * as sessions from '../repositories/session.repository.js';
import type { AuthTokens } from '../types/auth.js';
import type { SessionMetadata } from '../types/session.js';
import type { User } from '../types/user.js';
import { hashPassword, verifyPassword } from './password.js';
import { hashRefreshToken, newRefreshToken, parseRefreshToken, signAccessToken } from './token.js';

const dummyHash = `scrypt$${'0'.repeat(32)}$${'0'.repeat(128)}`;
const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function bodyWithKeys(body: unknown, keys: string[]): Record<string, unknown> {
  if (
    typeof body !== 'object' ||
    body === null ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => !keys.includes(key))
  ) {
    throw new InvalidInputError();
  }
  return body as Record<string, unknown>;
}

function emailValue(value: unknown): string {
  if (typeof value !== 'string') throw new InvalidInputError();
  const normalized = value.trim().toLowerCase();
  if (normalized.length > 254 || normalized.includes('\u0000') || !emailPattern.test(normalized)) {
    throw new InvalidInputError();
  }
  return normalized;
}

function passwordValue(value: unknown): string {
  if (
    typeof value !== 'string' ||
    value.length < 8 ||
    value.length > 72 ||
    value.includes('\u0000')
  ) {
    throw new InvalidInputError();
  }
  return value;
}

function refreshValue(body: unknown): { token: string; sessionId: string } {
  const { refreshToken } = bodyWithKeys(body, ['refreshToken']);
  if (typeof refreshToken !== 'string') throw new InvalidInputError();
  const sessionId = parseRefreshToken(refreshToken);
  if (!sessionId) throw new InvalidCredentialsError();
  return { token: refreshToken, sessionId };
}

export async function register(body: unknown): Promise<User> {
  const input = bodyWithKeys(body, ['name', 'email', 'password']);
  if (typeof input.name !== 'string') throw new InvalidInputError();
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (!name || Array.from(name).length > 100 || name.includes('\u0000')) {
    throw new InvalidInputError();
  }
  const email = emailValue(input.email);
  const password = passwordValue(input.password);
  return users.createUser(name, email, await hashPassword(password));
}

export async function login(
  body: unknown,
  metadata: SessionMetadata,
): Promise<{ user: User } & AuthTokens> {
  const input = bodyWithKeys(body, ['email', 'password']);
  const email = emailValue(input.email);
  const password = passwordValue(input.password);
  const row = await users.findUserByEmail(email);
  const valid = await verifyPassword(password, row?.password_hash ?? dummyHash);

  if (!row || !valid) throw new InvalidCredentialsError();

  const user: User = {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  const id = randomUUID();
  const refreshToken = newRefreshToken(id);
  const accessToken = await signAccessToken(user.id, id);
  await sessions.createSession(
    id,
    user.id,
    hashRefreshToken(refreshToken),
    new Date(Date.now() + config.refreshTtlDays * 86400_000),
    metadata,
  );

  return { user, accessToken, refreshToken };
}

export async function refresh(body: unknown): Promise<AuthTokens> {
  const { token, sessionId } = refreshValue(body);
  const userId = await sessions.findSessionUser(sessionId);

  if (!userId) throw new InvalidCredentialsError();

  const accessToken = await signAccessToken(userId, sessionId);
  const refreshToken = newRefreshToken(sessionId);
  const rotated = await sessions.rotateSession(
    sessionId,
    hashRefreshToken(token),
    hashRefreshToken(refreshToken),
  );

  if (!rotated) throw new InvalidCredentialsError();

  return { accessToken, refreshToken };
}

export async function logout(body: unknown): Promise<void> {
  const { token, sessionId } = refreshValue(body);
  await sessions.revokeSession(sessionId, hashRefreshToken(token));
}

export async function getMe(id: string): Promise<User> {
  const user = await users.findUserById(id);
  if (!user) throw new InvalidCredentialsError();
  return user;
}
