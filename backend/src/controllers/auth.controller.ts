import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  EmailAlreadyInUseError,
  InvalidCredentialsError,
  InvalidInputError,
} from '../errors/auth.errors.js';
import { BodyTooLargeError, InvalidJsonBodyError, readJsonBody, sendJson } from '../http/json.js';
import * as auth from '../services/auth.service.js';

async function handleBody(
  req: IncomingMessage,
  res: ServerResponse,
  action: (body: unknown) => Promise<{ status: number; data: unknown }>,
): Promise<void> {
  try {
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
      sendJson(res, 415, { error: 'Content-Type must be application/json' });
      req.resume();
      return;
    }
    const result = await action(await readJsonBody(req));
    sendJson(res, result.status, result.data, { 'Cache-Control': 'no-store' });
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      sendJson(res, 413, { error: 'Request body too large' });
    } else if (error instanceof InvalidJsonBodyError || error instanceof InvalidInputError) {
      sendJson(res, 400, { error: 'Invalid request body' });
    } else if (error instanceof InvalidCredentialsError) {
      sendJson(res, 401, { error: 'Invalid credentials' });
    } else if (error instanceof EmailAlreadyInUseError) {
      sendJson(res, 409, { error: 'Email already in use' });
    } else {
      throw error;
    }
  }
}

export function registerController(req: IncomingMessage, res: ServerResponse): Promise<void> {
  return handleBody(req, res, async (body) => ({
    status: 201,
    data: { user: await auth.register(body) },
  }));
}

export function loginController(req: IncomingMessage, res: ServerResponse): Promise<void> {
  return handleBody(req, res, async (body) => ({
    status: 200,
    data: await auth.login(body, {
      userAgent: req.headers['user-agent']?.slice(0, 512) ?? null,
      ipAddress: req.socket.remoteAddress ?? null,
    }),
  }));
}

export function refreshController(req: IncomingMessage, res: ServerResponse): Promise<void> {
  return handleBody(req, res, async (body) => ({ status: 200, data: await auth.refresh(body) }));
}

export function logoutController(req: IncomingMessage, res: ServerResponse): Promise<void> {
  return handleBody(req, res, async (body) => {
    await auth.logout(body);
    return { status: 200, data: { message: 'Session revoked' } };
  });
}

export async function meController(res: ServerResponse, userId: string): Promise<void> {
  try {
    sendJson(res, 200, { user: await auth.getMe(userId) }, { 'Cache-Control': 'no-store' });
  } catch (error) {
    if (error instanceof InvalidCredentialsError) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return;
    }
    throw error;
  }
}
