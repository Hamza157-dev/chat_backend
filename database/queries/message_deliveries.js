/**
 * Message delivery queries. All functions take (pool, ...args).
 * A delivery row is inserted when the recipient's device acknowledges receiving the message.
 * This drives the double-tick (grey) indicator — distinct from read receipts (blue ticks).
 */
import { rowToCamel } from '../helpers.js';

/**
 * Mark a message as delivered to a user. Idempotent — safe to call multiple times.
 * Returns the delivery row, or null if the row already existed (DO NOTHING).
 */
export async function markMessageDelivered(pool, { messageId, userId }) {
    const result = await pool.query(
        `INSERT INTO message_deliveries (message_id, user_id) VALUES ($1, $2)
         ON CONFLICT (message_id, user_id) DO NOTHING
         RETURNING id, message_id, user_id, delivered_at`,
        [messageId, userId]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/**
 * Get the WhatsApp-style tick status for a message.
 * Returns { messageId, senderId, chatId, status: 'sent'|'delivered'|'read', deliveredCount, readCount }.
 * Returns null if message not found.
 */
export async function getMessageTickStatus(pool, messageId) {
    const result = await pool.query(
        `SELECT
            m.sender_id,
            m.chat_id,
            (SELECT COUNT(*)::int FROM message_deliveries WHERE message_id = $1) AS delivered_count,
            (SELECT COUNT(*)::int FROM message_reads     WHERE message_id = $1) AS read_count
         FROM messages m
         WHERE m.id = $1 AND m.deleted_at IS NULL`,
        [messageId]
    );
    if (!result.rows[0]) return null;
    const { sender_id, chat_id, delivered_count, read_count } = result.rows[0];

    let status = 'sent';
    if (delivered_count > 0) status = 'delivered';
    if (read_count > 0) status = 'read';

    return {
        messageId: Number(messageId),
        senderId: sender_id,
        chatId: chat_id,
        status,
        deliveredCount: delivered_count,
        readCount: read_count,
    };
}
