import { pool } from '../database/pool.js';
import type { SessionMetadata } from '../types/session.js';

export async function createSession(
  id: string,
  userId: string,
  tokenHash: string,
  expiresAt: Date,
  metadata: SessionMetadata,
): Promise<void> {
  await pool.query(
    `INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, user_agent, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [id, userId, tokenHash, expiresAt, metadata.userAgent, metadata.ipAddress],
  );
}

export async function findSessionUser(id: string): Promise<string | null> {
  const { rows } = await pool.query<{ user_id: string }>(
    'SELECT user_id FROM sessions WHERE id = $1',
    [id],
  );
  return rows[0]?.user_id ?? null;
}

export async function isSessionActive(id: string, userId: string): Promise<boolean> {
  const { rows } = await pool.query(
    `SELECT 1 FROM sessions
     WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL AND expires_at > NOW()`,
    [id, userId],
  );
  return rows.length > 0;
}

export async function rotateSession(
  id: string,
  currentHash: string,
  nextHash: string,
): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM sessions WHERE id = $1 FOR UPDATE', [id]);
    const { rows } = await client.query<{ refresh_token_hash: string; active: boolean }>(
      `SELECT refresh_token_hash, (revoked_at IS NULL AND expires_at > clock_timestamp()) AS active
       FROM sessions WHERE id = $1`,
      [id],
    );
    const session = rows[0];
    if (!session?.active) {
      await client.query('COMMIT');
      return false;
    }
    if (session.refresh_token_hash !== currentHash) {
      const used = await client.query(
        'SELECT 1 FROM used_refresh_tokens WHERE session_id = $1 AND token_hash = $2',
        [id, currentHash],
      );
      if (used.rowCount) {
        await client.query('UPDATE sessions SET revoked_at = NOW() WHERE id = $1', [id]);
      }
      await client.query('COMMIT');
      return false;
    }
    await client.query('INSERT INTO used_refresh_tokens (token_hash, session_id) VALUES ($1, $2)', [
      currentHash,
      id,
    ]);
    await client.query(
      'UPDATE sessions SET refresh_token_hash = $1, last_used_at = NOW() WHERE id = $2',
      [nextHash, id],
    );
    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function revokeSession(id: string, tokenHash: string): Promise<void> {
  await pool.query(
    `UPDATE sessions SET revoked_at = NOW()
     WHERE id = $1 AND refresh_token_hash = $2 AND revoked_at IS NULL`,
    [id, tokenHash],
  );
}
