/**
 * Refresh token queries: create, find, revoke.
 * All functions take (pool, ...args).
 */
import { rowToCamel } from '../helpers.js';

/** Insert a refresh token. Returns the created row. */
export async function createRefreshToken(pool, { userId, token, expiresAt }) {
    const result = await pool.query(
        `INSERT INTO refresh_tokens (user_id, token, expires_at)
         VALUES ($1, $2, $3)
         RETURNING id, user_id, token, expires_at, revoked, revoked_at, created_at`,
        [userId, token, expiresAt]
    );
    return rowToCamel(result.rows[0]);
}

/**
 * Find a valid (non-revoked, not expired) refresh token by token string and user id.
 * Used in refresh-token flow to validate and then issue new access token.
 */
export async function findValidRefreshToken(pool, token, userId) {
    const result = await pool.query(
        `SELECT id, user_id, token, expires_at, revoked, revoked_at, created_at
         FROM refresh_tokens
         WHERE token = $1 AND user_id = $2 AND revoked = false AND expires_at > NOW()`,
        [token, userId]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/** Revoke a single token (logout). Returns number of rows updated (0 or 1). */
export async function revokeRefreshTokenByToken(pool, token) {
    const result = await pool.query(
        `UPDATE refresh_tokens SET revoked = true, revoked_at = NOW() WHERE token = $1 AND revoked = false`,
        [token]
    );
    return result.rowCount;
}

/** Revoke all refresh tokens for a user (logout-all, password reset). Returns count. */
export async function revokeAllRefreshTokensForUser(pool, userId) {
    const result = await pool.query(
        `UPDATE refresh_tokens SET revoked = true, revoked_at = NOW() WHERE user_id = $1 AND revoked = false`,
        [userId]
    );
    return result.rowCount;
}
