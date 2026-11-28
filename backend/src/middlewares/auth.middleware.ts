import type { IncomingMessage, ServerResponse } from 'node:http';
import { errors } from 'jose';
import { InvalidCredentialsError } from '../errors/auth.errors.js';
import { sendJson } from '../http/json.js';
import { isSessionActive } from '../repositories/session.repository.js';
import { verifyAccessToken } from '../services/token.js';
import type { AccessTokenClaims } from '../types/auth.js';

export async function requireAuth(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<string | null> {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '');
  if (!match?.[1]) {
    sendJson(res, 401, { error: 'Unauthorized' });
    return null;
  }
  let claims: AccessTokenClaims;
  try {
    claims = await verifyAccessToken(match[1]);
  } catch (error) {
    if (error instanceof errors.JOSEError || error instanceof InvalidCredentialsError) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return null;
    }
    throw error;
  }
  if (!(await isSessionActive(claims.sessionId, claims.userId))) {
    sendJson(res, 401, { error: 'Unauthorized' });
    return null;
  }
  return claims.userId;
}
