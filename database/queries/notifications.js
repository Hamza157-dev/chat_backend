/**
 * Notification queries. All functions take (pool, ...args).
 */
import { rowToCamel, rowsToCamel } from '../helpers.js';

/** Create a notification. Optional message_id, chat_id for context. */
export async function createNotification(pool, { userId, type, title, body, messageId, chatId }) {
    const result = await pool.query(
        `INSERT INTO notifications (user_id, type, title, body, message_id, chat_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, user_id, type, title, body, message_id, chat_id, read_at, created_at`,
        [userId, type, title ?? null, body ?? null, messageId ?? null, chatId ?? null]
    );
    return rowToCamel(result.rows[0]);
}

/** Get notifications for a user. Unread first, then by created_at desc. Optional limit. */
export async function getUserNotifications(pool, userId, { limit = 50, unreadOnly = false } = {}) {
    let sql = `SELECT id, user_id, type, title, body, message_id, chat_id, read_at, created_at
               FROM notifications WHERE user_id = $1`;
    const values = [userId];
    if (unreadOnly) {
        sql += ` AND read_at IS NULL`;
    }
    sql += ` ORDER BY read_at NULLS FIRST, created_at DESC LIMIT $2`;
    values.push(limit);
    const result = await pool.query(sql, values);
    return rowsToCamel(result.rows);
}

/** Mark a notification as read. Returns updated row or null. */
export async function markNotificationRead(pool, notificationId, userId) {
    const result = await pool.query(
        `UPDATE notifications SET read_at = NOW() WHERE id = $1 AND user_id = $2 AND read_at IS NULL
         RETURNING id, user_id, type, title, body, message_id, chat_id, read_at, created_at`,
        [notificationId, userId]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/** Clear (mark all as read) or delete all notifications for a user. */
export async function clearUserNotifications(pool, userId, { markReadOnly = true } = {}) {
    if (markReadOnly) {
        const result = await pool.query(
            `UPDATE notifications SET read_at = NOW() WHERE user_id = $1 AND read_at IS NULL`,
            [userId]
        );
        return result.rowCount ?? 0;
    }
    const result = await pool.query(`DELETE FROM notifications WHERE user_id = $1`, [userId]);
    return result.rowCount ?? 0;
}
