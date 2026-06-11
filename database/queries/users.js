/**
 * User queries for auth and profile.
 * All functions take (pool, ...args). Use parameterized queries only ($1, $2).
 */
import { rowToCamel, rowsToCamel } from '../helpers.js';

/** Get user by primary key. Returns null if not found. */
export async function getUserById(pool, userId) {
    const result = await pool.query(
        `SELECT id, username, email, password_hash, phone, role, avatar, last_seen, is_online, fcm_token,
                verified, verified_at, is_banned, created_at, updated_at
         FROM users WHERE id = $1`,
        [userId]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/** Get user by phone (for 1-1 chat by phone). Normalize/trim before call. Returns null if not found. */
export async function getUserByPhone(pool, phone) {
    const normalized = (phone ?? '').toString().trim();
    if (!normalized) return null;
    const result = await pool.query(
        `SELECT id, username, email, phone, role, avatar, last_seen, is_online,
                verified, is_banned, created_at
         FROM users WHERE phone = $1 AND is_banned = false`,
        [normalized]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/** Get user by email (for login, register duplicate check). */
export async function getUserByEmail(pool, email) {
    const result = await pool.query(
        `SELECT id, username, email, password_hash, phone, role, avatar, last_seen, is_online, fcm_token,
                verified, verified_at, is_banned, created_at, updated_at
         FROM users WHERE email = $1`,
        [email]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/**
 * Minimal user for auth middleware: only fields needed to check ban and build req.user.
 */
export async function getAuthUserById(pool, userId) {
    const result = await pool.query(
        `SELECT id, email, role, is_banned FROM users WHERE id = $1`,
        [userId]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/**
 * Create a new user. Pass hashed password as password_hash.
 * Returns the created user row (camelCase) with id.
 */
export async function createUser(pool, { username, email, passwordHash, phone, role = 'USER' }) {
    const result = await pool.query(
        `INSERT INTO users (username, email, password_hash, phone, role)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, username, email, phone, role, avatar, last_seen, is_online,
                   verified, verified_at, is_banned, created_at, updated_at`,
        [username, email, passwordHash, phone || null, role]
    );
    return rowToCamel(result.rows[0]);
}

/**
 * Update user fields. Only pass fields you want to update.
 */
export async function updateUser(pool, userId, updates) {
    const allowed = ['username', 'email', 'password_hash', 'phone', 'role', 'avatar', 'last_seen', 'is_online', 'verified', 'verified_at', 'is_banned', 'fcm_token'];
    const setClauses = [];
    const values = [];
    let i = 1;
    const toCol = (key) => {
        if (key === 'passwordHash') return 'password_hash';
        if (key === 'fcmToken') return 'fcm_token';
        if (key === 'isBanned') return 'is_banned';
        return key;
    };
    for (const [key, value] of Object.entries(updates)) {
        const col = toCol(key);
        if (allowed.includes(col) && value !== undefined) {
            setClauses.push(`${col} = $${i}`);
            values.push(value);
            i += 1;
        }
    }
    if (setClauses.length === 0) return getUserById(pool, userId);
    setClauses.push('updated_at = NOW()');
    values.push(userId);
    const result = await pool.query(
        `UPDATE users SET ${setClauses.join(', ')} WHERE id = $${i}
         RETURNING id, username, email, phone, role, avatar, last_seen, is_online, fcm_token,
                   verified, verified_at, is_banned, created_at, updated_at`,
        values
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/** Search users by username or email (e.g. for add-member). Limit for safety. */
export async function searchUsers(pool, query, limit = 20) {
    const pattern = `%${(query || '').trim().replace(/%/g, '\\%')}%`;
    const result = await pool.query(
        `SELECT id, username, email, avatar, last_seen, is_online, created_at
         FROM users
         WHERE (username ILIKE $1 OR email ILIKE $1) AND is_banned = false
         ORDER BY username
         LIMIT $2`,
        [pattern, limit]
    );
    return rowsToCamel(result.rows);
}

/** Update avatar URL. */
export async function updateAvatar(pool, userId, avatarUrl) {
    const result = await pool.query(
        `UPDATE users SET avatar = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING id, username, email, avatar, last_seen, is_online, created_at, updated_at`,
        [avatarUrl, userId]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/** Set last_seen timestamp (presence). */
export async function setLastSeen(pool, userId, at = new Date()) {
    const result = await pool.query(
        `UPDATE users SET last_seen = $1, updated_at = NOW() WHERE id = $2
         RETURNING id, last_seen, is_online`,
        [at, userId]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/** Set is_online (presence). */
export async function setOnlineStatus(pool, userId, isOnline) {
    const result = await pool.query(
        `UPDATE users SET is_online = $1, last_seen = NOW(), updated_at = NOW() WHERE id = $2
         RETURNING id, last_seen, is_online`,
        [!!isOnline, userId]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/** Get online users (id, username, avatar, last_seen). For presence list. */
export async function getOnlineUsers(pool) {
    const result = await pool.query(
        `SELECT id, username, avatar, last_seen, is_online
         FROM users WHERE is_online = true AND is_banned = false ORDER BY username`,
        []
    );
    return rowsToCamel(result.rows);
}

/** Get all users (admin list). Order by created_at desc. */
export async function getAllUsers(pool) {
    const result = await pool.query(
        `SELECT id, username, email, phone, role, avatar, last_seen, is_online, fcm_token,
                verified, verified_at, is_banned, created_at, updated_at
         FROM users ORDER BY created_at DESC`
    );
    return rowsToCamel(result.rows);
}

/** Delete user by id. Returns true if deleted. */
export async function deleteUser(pool, userId) {
    const result = await pool.query(`DELETE FROM users WHERE id = $1`, [userId]);
    return (result.rowCount ?? 0) > 0;
}

/** Get id and fcm_token for users by ids (for FCM). Only rows with non-null fcm_token. */
export async function getUsersFcmTokens(pool, userIds) {
    if (!Array.isArray(userIds) || userIds.length === 0) return [];
    const result = await pool.query(
        `SELECT id, fcm_token FROM users WHERE id = ANY($1::bigint[]) AND fcm_token IS NOT NULL AND is_banned = false`,
        [userIds]
    );
    return rowsToCamel(result.rows);
}
