import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password.js';

describe('password hashing', () => {
  it('uses different salts and verifies only the original password', async () => {
    const first = await hashPassword('secure-password');
    const second = await hashPassword('secure-password');
    expect(first).not.toBe(second);
    await expect(verifyPassword('secure-password', first)).resolves.toBe(true);
    await expect(verifyPassword('wrong-password', first)).resolves.toBe(false);
  });

  it.each([
    '',
    'other$123$456',
    `scrypt$${'a'.repeat(32)}$${'b'.repeat(128)}$extra`,
    `scrypt$${'z'.repeat(32)}$${'b'.repeat(128)}`,
    `scrypt$${'a'.repeat(32)}$${'b'.repeat(127)}`,
  ])('rejects an invalid stored hash', async (hash) => {
    await expect(verifyPassword('secure-password', hash)).rejects.toThrow(
      'Invalid stored password hash',
    );
  });
});
