import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createSession,
  findSessionUser,
  isSessionActive,
  revokeSession,
  rotateSession,
} from './session.repository.js';

const { query, connect, client } = vi.hoisted(() => {
  const client = { query: vi.fn(), release: vi.fn() };
  return { query: vi.fn(), connect: vi.fn(), client };
});
vi.mock('../database/pool.js', () => ({ pool: { query, connect } }));

beforeEach(() => {
  vi.resetAllMocks();
  query.mockResolvedValue({ rows: [], rowCount: 0 });
  client.query.mockResolvedValue({ rows: [], rowCount: 0 });
  connect.mockResolvedValue(client);
});

describe('session repository', () => {
  it('creates a session with parameterized metadata and expiration', async () => {
    const expires = new Date('2030-01-01T00:00:00Z');
    const metadata = { userAgent: 'browser', ipAddress: '127.0.0.1' };
    await createSession('session', 'user', 'hash', expires, metadata);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('VALUES ($1, $2, $3, $4, $5, $6)'), [
      'session',
      'user',
      'hash',
      expires,
      'browser',
      '127.0.0.1',
    ]);
  });

  it('finds a session user or returns null', async () => {
    query.mockResolvedValueOnce({ rows: [{ user_id: 'user' }] });
    await expect(findSessionUser('session')).resolves.toBe('user');
    await expect(findSessionUser('missing')).resolves.toBeNull();
    expect(query).toHaveBeenCalledWith(expect.stringContaining('WHERE id = $1'), ['session']);
  });

  it('revokes only the matching current token', async () => {
    await revokeSession('session', 'hash');
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE id = $1 AND refresh_token_hash = $2'),
      ['session', 'hash'],
    );
  });

  it('accepts only an existing active session for the matching user', async () => {
    query.mockResolvedValueOnce({ rows: [{}] }).mockResolvedValueOnce({ rows: [] });
    await expect(isSessionActive('session', 'user')).resolves.toBe(true);
    await expect(isSessionActive('session', 'other')).resolves.toBe(false);
    expect(query).toHaveBeenCalledWith(
      expect.stringMatching(
        /id = \$1 AND user_id = \$2 AND revoked_at IS NULL AND expires_at > NOW\(\)/,
      ),
      ['session', 'user'],
    );
  });

  it('propagates failures from direct database operations', async () => {
    const error = new Error('unavailable');
    query.mockRejectedValue(error);
    await expect(
      createSession('s', 'u', 'h', new Date(), { userAgent: null, ipAddress: null }),
    ).rejects.toBe(error);
    await expect(findSessionUser('s')).rejects.toBe(error);
    await expect(isSessionActive('s', 'u')).rejects.toBe(error);
    await expect(revokeSession('s', 'h')).rejects.toBe(error);
  });
});

describe('refresh token rotation', () => {
  function sessionResult(rows: { refresh_token_hash: string; active: boolean }[]) {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows });
  }

  it('locks, records the consumed hash and commits the replacement', async () => {
    sessionResult([{ refresh_token_hash: 'current', active: true }]);
    await expect(rotateSession('session', 'current', 'next')).resolves.toBe(true);
    expect(client.query).toHaveBeenNthCalledWith(1, 'BEGIN');
    expect(client.query).toHaveBeenNthCalledWith(2, expect.stringContaining('FOR UPDATE'), [
      'session',
    ]);
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO used_refresh_tokens'),
      ['current', 'session'],
    );
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE sessions SET refresh_token_hash'),
      ['next', 'session'],
    );
    expect(client.query).toHaveBeenLastCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalledOnce();
  });

  it.each([[[]], [[{ refresh_token_hash: 'current', active: false }]]])(
    'rejects a missing or inactive session without modifying it',
    async (rows) => {
      sessionResult(rows);
      await expect(rotateSession('session', 'current', 'next')).resolves.toBe(false);
      expect(client.query).toHaveBeenCalledTimes(4);
      expect(client.query).toHaveBeenLastCalledWith('COMMIT');
      expect(client.release).toHaveBeenCalledOnce();
    },
  );

  it.each([
    [1, true],
    [0, false],
  ])('revokes on known reuse but not on an unknown token', async (rowCount, revoked) => {
    sessionResult([{ refresh_token_hash: 'current', active: true }]);
    client.query.mockResolvedValueOnce({ rowCount });
    await expect(rotateSession('session', 'old', 'next')).resolves.toBe(false);
    expect(client.query).toHaveBeenCalledWith(
      'SELECT 1 FROM used_refresh_tokens WHERE session_id = $1 AND token_hash = $2',
      ['session', 'old'],
    );
    const revocations = client.query.mock.calls.filter(
      ([sql]) => typeof sql === 'string' && sql.includes('SET revoked_at'),
    );
    expect(revocations).toHaveLength(revoked ? 1 : 0);
    expect(client.query).toHaveBeenLastCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('rolls back and releases the client when a transaction fails', async () => {
    const error = new Error('write failed');
    sessionResult([{ refresh_token_hash: 'current', active: true }]);
    client.query.mockRejectedValueOnce(error);
    await expect(rotateSession('session', 'current', 'next')).rejects.toBe(error);
    expect(client.query).toHaveBeenLastCalledWith('ROLLBACK');
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('propagates a connection failure without starting a transaction', async () => {
    const error = new Error('connection failed');
    connect.mockRejectedValueOnce(error);
    await expect(rotateSession('session', 'current', 'next')).rejects.toBe(error);
    expect(client.query).not.toHaveBeenCalled();
  });
});
