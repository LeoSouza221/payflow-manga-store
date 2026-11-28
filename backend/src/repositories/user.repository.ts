import { pool } from '../database/pool.js';
import { EmailAlreadyInUseError } from '../errors/auth.errors.js';
import type { User, UserRow } from '../types/user.js';

function toUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createUser(name: string, email: string, passwordHash: string): Promise<User> {
  try {
    const { rows } = await pool.query<UserRow>(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING *',
      [name, email, passwordHash],
    );
    if (!rows[0]) throw new Error('User insert returned no row');
    return toUser(rows[0]);
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '23505' &&
      'constraint' in error &&
      error.constraint === 'users_email_key'
    ) {
      throw new EmailAlreadyInUseError('Email already in use', { cause: error });
    }
    throw error;
  }
}

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const { rows } = await pool.query<UserRow>('SELECT * FROM users WHERE email = $1', [email]);
  return rows[0] ?? null;
}

export async function findUserById(id: string): Promise<User | null> {
  const { rows } = await pool.query<UserRow>('SELECT * FROM users WHERE id = $1', [id]);
  return rows[0] ? toUser(rows[0]) : null;
}
