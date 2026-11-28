import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EmailAlreadyInUseError } from '../errors/auth.errors.js';
import { createUser, findUserByEmail, findUserById } from './user.repository.js';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../database/pool.js', () => ({ pool: { query } }));

const row = {
  id: 'user-id',
  name: 'Reader',
  email: 'reader@example.com',
  password_hash: 'password-hash',
  created_at: new Date('2025-01-01T00:00:00Z'),
  updated_at: new Date('2025-01-02T00:00:00Z'),
};
const user = {
  id: row.id,
  name: row.name,
  email: row.email,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
};

beforeEach(() => {
  vi.resetAllMocks();
  query.mockResolvedValue({ rows: [row] });
});

describe('user repository', () => {
  it('creates a user with parameterized values and omits the password hash', async () => {
    await expect(createUser(row.name, row.email, row.password_hash)).resolves.toEqual(user);
    expect(query).toHaveBeenCalledWith(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING *',
      [row.name, row.email, row.password_hash],
    );
  });

  it('translates only the email uniqueness violation and preserves its cause', async () => {
    const cause = Object.assign(new Error('duplicate'), {
      code: '23505',
      constraint: 'users_email_key',
    });
    query.mockRejectedValueOnce(cause);
    const error: unknown = await createUser(row.name, row.email, row.password_hash).catch(
      (error: unknown) => error,
    );
    expect(error).toBeInstanceOf(EmailAlreadyInUseError);
    expect(error).toHaveProperty('cause', cause);
  });

  it('propagates unrelated database errors and rejects an empty insert result', async () => {
    const error = Object.assign(new Error('database'), { code: '23505', constraint: 'other_key' });
    query.mockRejectedValueOnce(error).mockResolvedValueOnce({ rows: [] });
    await expect(createUser(row.name, row.email, row.password_hash)).rejects.toBe(error);
    await expect(createUser(row.name, row.email, row.password_hash)).rejects.toThrow();
  });

  it('finds an authentication record by email or returns null', async () => {
    await expect(findUserByEmail(row.email)).resolves.toEqual(row);
    expect(query).toHaveBeenCalledWith('SELECT * FROM users WHERE email = $1', [row.email]);
    query.mockResolvedValueOnce({ rows: [] });
    await expect(findUserByEmail(row.email)).resolves.toBeNull();
  });

  it('finds a public user by ID or returns null', async () => {
    await expect(findUserById(row.id)).resolves.toEqual(user);
    expect(query).toHaveBeenCalledWith('SELECT * FROM users WHERE id = $1', [row.id]);
    query.mockResolvedValueOnce({ rows: [] });
    await expect(findUserById(row.id)).resolves.toBeNull();
  });

  it('propagates lookup errors', async () => {
    const error = new Error('database unavailable');
    query.mockRejectedValue(error);
    await expect(findUserByEmail(row.email)).rejects.toBe(error);
    await expect(findUserById(row.id)).rejects.toBe(error);
  });
});
