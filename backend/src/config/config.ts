import dotenv from 'dotenv';

dotenv.config({ path: process.env.NODE_ENV === 'test' ? '.env.test' : '.env', quiet: true });

function required(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) throw new Error(`Missing or invalid ${name}`);
  return value.trim();
}

function port(name: string, value: string): number {
  const parsed = Number(value);
  if (!/^\d+$/.test(value) || !Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Invalid ${name}: expected a port between 1 and 65535`);
  }
  return parsed;
}

function frontendOrigin(): string {
  const value = required('FRONTEND_ORIGIN');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Invalid FRONTEND_ORIGIN: expected an HTTP origin');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== value) {
    throw new Error('Invalid FRONTEND_ORIGIN: expected an HTTP origin without a path');
  }
  return value;
}

const nodeEnv = process.env.NODE_ENV ?? 'development';
if (!['development', 'test', 'production'].includes(nodeEnv)) {
  throw new Error('Invalid NODE_ENV');
}

const password = process.env.DB_PASSWORD;
if (!password || !password.trim()) throw new Error('Missing or invalid DB_PASSWORD');

export const config = {
  nodeEnv,
  port: port('PORT', process.env.PORT ?? '3000'),
  frontendOrigin: frontendOrigin(),
  database: {
    host: required('DB_HOST'),
    port: port('DB_PORT', process.env.DB_PORT ?? ''),
    name: required('DB_NAME'),
    user: required('DB_USER'),
    password,
  },
};
