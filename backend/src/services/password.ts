import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const saltLength = 16;
const keyLength = 64;

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(saltLength);
  const key = await deriveKey(password, salt);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const [algorithm, salt, key, extra] = hash.split('$');
  if (
    algorithm !== 'scrypt' ||
    !salt ||
    !key ||
    extra !== undefined ||
    !/^[0-9a-f]{32}$/i.test(salt) ||
    !/^[0-9a-f]{128}$/i.test(key)
  ) {
    throw new Error('Invalid stored password hash');
  }
  const derived = await deriveKey(password, Buffer.from(salt, 'hex'));
  return timingSafeEqual(derived, Buffer.from(key, 'hex'));
}
