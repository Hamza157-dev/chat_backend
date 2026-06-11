/**
 * Message queries. All functions take (pool, ...args).
 * Soft delete via deleted_at. Cursor-based pagination for getMessagesByChat.
 */
import { rowToCamel, rowsToCamel } from '../helpers.js';

const MESSAGE_COLS = `id, chat_id, sender_id, content, type, reply_to_id, created_at, edited_at, deleted_at`;

/** Get message by id. Returns null if not found. Excludes soft-deleted by default. */
export async function getMessageById(pool, messageId, includeDeleted = false) {
    const result = await pool.query(
        `SELECT ${MESSAGE_COLS}
         FROM messages WHERE id = $1 ${includeDeleted ? '' : 'AND deleted_at IS NULL'}`,
        [messageId]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/** Create a message. type: text, image, file. Optionally links to a replied-to message. */
export async function createMessage(pool, { chatId, senderId, content, type = 'text', replyToId = null }) {
    const result = await pool.query(
        `INSERT INTO messages (chat_id, sender_id, content, type, reply_to_id)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING ${MESSAGE_COLS}`,
        [chatId, senderId, content ?? null, type, replyToId ?? null]
    );
    return rowToCamel(result.rows[0]);
}

/**
 * Get messages for a chat with cursor-based pagination (professional, no offset drift).
 * Pass cursor: { id, createdAt } from the last item (oldest in list) for next page; null for latest.
 * Limit default 50. Returns newest first (desc), so cursor is "before this message".
 * Each row also includes a snapshot of the replied-to message (reply_to_content, reply_to_sender_id).
 */
export async function getMessagesByChat(pool, chatId, { limit = 50, cursor = null }) {
    let sql = `
        SELECT
            m.id, m.chat_id, m.sender_id, m.content, m.type, m.reply_to_id,
            m.created_at, m.edited_at, m.deleted_at,
            rm.content   AS reply_to_content,
            rm.sender_id AS reply_to_sender_id,
            rm.type      AS reply_to_type
        FROM messages m
        LEFT JOIN messages rm ON rm.id = m.reply_to_id AND rm.deleted_at IS NULL
        WHERE m.chat_id = $1 AND m.deleted_at IS NULL`;
    const values = [chatId];
    if (cursor && cursor.id != null && cursor.createdAt != null) {
        sql += ` AND (m.created_at, m.id) < ($2, $3)`;
        values.push(cursor.createdAt, cursor.id);
    }
    sql += ` ORDER BY m.created_at DESC, m.id DESC LIMIT $${values.length + 1}`;
    values.push(limit);
    const result = await pool.query(sql, values);
    return rowsToCamel(result.rows);
}

/** Edit message content (sets edited_at). Returns updated row or null. */
export async function editMessage(pool, messageId, content) {
    const result = await pool.query(
        `UPDATE messages SET content = $1, edited_at = NOW() WHERE id = $2 AND deleted_at IS NULL
         RETURNING ${MESSAGE_COLS}`,
        [content, messageId]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/** Soft delete a message (set deleted_at). Returns true if updated. */
export async function deleteMessage(pool, messageId) {
    const result = await pool.query(
        `UPDATE messages SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL`,
        [messageId]
    );
    return (result.rowCount ?? 0) > 0;
}
