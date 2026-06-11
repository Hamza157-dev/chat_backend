/**
 * Message read (read receipts) queries. All functions take (pool, ...args).
 */
import { rowToCamel, rowsToCamel } from '../helpers.js';

/** Mark a message as read by a user. Idempotent (upsert). */
export async function markMessageRead(pool, { messageId, userId }) {
    const result = await pool.query(
        `INSERT INTO message_reads (message_id, user_id) VALUES ($1, $2)
         ON CONFLICT (message_id, user_id) DO UPDATE SET read_at = NOW()
         RETURNING id, message_id, user_id, read_at`,
        [messageId, userId]
    );
    return rowToCamel(result.rows[0]);
}

/**
 * Count unread messages in a chat for a user (messages not in message_reads for this user,
 * excluding own messages and soft-deleted).
 */
export async function getUnreadMessageCount(pool, chatId, userId) {
    const result = await pool.query(
        `SELECT COUNT(m.id)::int AS count
         FROM messages m
         LEFT JOIN message_reads mr ON mr.message_id = m.id AND mr.user_id = $2
         WHERE m.chat_id = $1 AND m.deleted_at IS NULL AND m.sender_id != $2 AND mr.id IS NULL`,
        [chatId, userId]
    );
    return result.rows[0]?.count ?? 0;
}

/**
 * Bulk-mark all unread messages in a chat as read for a user.
 * Skips own messages and already-read messages. Idempotent.
 * Returns the array of messageIds that were newly marked (for socket notifications).
 */
export async function markAllMessagesRead(pool, { chatId, userId }) {
    const result = await pool.query(
        `WITH ins AS (
             INSERT INTO message_reads (message_id, user_id)
             SELECT m.id, $2
             FROM messages m
             LEFT JOIN message_reads mr ON mr.message_id = m.id AND mr.user_id = $2
             WHERE m.chat_id = $1 AND m.deleted_at IS NULL AND m.sender_id != $2 AND mr.id IS NULL
             ON CONFLICT (message_id, user_id) DO NOTHING
             RETURNING message_id
         )
         SELECT ins.message_id, m.sender_id
         FROM ins
         JOIN messages m ON m.id = ins.message_id`,
        [chatId, userId]
    );
    return result.rows.map((r) => ({ messageId: r.message_id, senderId: r.sender_id }));
}

/** Get read receipts for a message (who read at what time). */
export async function getMessageReadsByMessageId(pool, messageId) {
    const result = await pool.query(
        `SELECT id, message_id, user_id, read_at FROM message_reads WHERE message_id = $1 ORDER BY read_at ASC`,
        [messageId]
    );
    return rowsToCamel(result.rows);
}
