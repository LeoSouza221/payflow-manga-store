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

const paymentTestMode = process.env.PAYMENT_TEST_MODE ?? 'false';
if (!['true', 'false'].includes(paymentTestMode)) {
  throw new Error('Invalid PAYMENT_TEST_MODE: expected true or false');
}
if (paymentTestMode === 'true' && nodeEnv === 'production') {
  throw new Error('PAYMENT_TEST_MODE cannot be enabled in production');
}

const password = process.env.DB_PASSWORD;
if (!password || !password.trim()) throw new Error('Missing or invalid DB_PASSWORD');

const jwtSecret = required('JWT_SECRET');
if (Buffer.byteLength(jwtSecret, 'utf8') < 32) {
  throw new Error('Invalid JWT_SECRET: at least 32 bytes are required');
}
const accessTtl = process.env.JWT_ACCESS_TOKEN_TTL ?? '15m';
if (!/^[1-9]\d*m$/.test(accessTtl) || Number(accessTtl.slice(0, -1)) > 60) {
  throw new Error('Invalid JWT_ACCESS_TOKEN_TTL: use 1m to 60m');
}
const refreshDays = process.env.REFRESH_TOKEN_TTL_DAYS ?? '7';
if (!/^[1-9]\d*$/.test(refreshDays) || Number(refreshDays) > 90) {
  throw new Error('Invalid REFRESH_TOKEN_TTL_DAYS: use 1 to 90 days');
}

function mangaDexBaseUrl(): string {
  const value = process.env.MANGADEX_API_BASE_URL ?? 'https://api.mangadex.org';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Invalid MANGADEX_API_BASE_URL');
  }
  if (url.protocol !== 'https:' || url.origin !== value || url.username || url.password) {
    throw new Error('Invalid MANGADEX_API_BASE_URL: expected an HTTPS origin');
  }
  return value;
}

export const config = {
  nodeEnv,
  port: port('PORT', process.env.PORT ?? '3000'),
  frontendOrigin: frontendOrigin(),
  jwtSecret,
  accessTtl,
  refreshTtlDays: Number(refreshDays),
  mangaDexBaseUrl: mangaDexBaseUrl(),
  paymentTestMode: paymentTestMode === 'true',
  juntosSeFazApiKey: process.env.JUNTOS_SE_FAZ_API_KEY?.trim() || null,
  database: {
    host: required('DB_HOST'),
    port: port('DB_PORT', process.env.DB_PORT ?? ''),
    name: required('DB_NAME'),
    user: required('DB_USER'),
    password,
  },
};
