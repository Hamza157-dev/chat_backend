/**
 * Chat queries. All functions take (pool, ...args).
 */
import { rowToCamel } from '../helpers.js';

/** Get chat by id. Returns null if not found. Pass userId to include otherUserId for 1-1 chats. */
export async function getChatById(pool, chatId, userId = null) {
    const result = await pool.query(
        `SELECT c.id, c.name, c.is_group, c.created_by, c.created_at, c.updated_at,
                CASE WHEN NOT c.is_group AND $2::int IS NOT NULL THEN (
                    SELECT cm.user_id FROM chat_members cm
                    WHERE cm.chat_id = c.id AND cm.user_id != $2::int
                    LIMIT 1
                ) END AS other_user_id
         FROM chats c WHERE c.id = $1`,
        [chatId, userId]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/** Create a chat. Caller should then add creator to chat_members with role 'creator'. */
export async function createChat(pool, { name, isGroup, createdBy }) {
    const result = await pool.query(
        `INSERT INTO chats (name, is_group, created_by)
         VALUES ($1, $2, $3)
         RETURNING id, name, is_group, created_by, created_at, updated_at`,
        [name || null, isGroup ?? false, createdBy]
    );
    return rowToCamel(result.rows[0]);
}

/**
 * Get all chats for a user (via chat_members).
 * Includes lastMessage preview and unreadCount — WhatsApp-style chat list.
 * Ordered by last message activity (most recent first).
 */
export async function getUserChats(pool, userId) {
    const result = await pool.query(
        `SELECT
            c.id, c.is_group, c.created_by, c.created_at, c.updated_at,
            CASE
                WHEN NOT c.is_group THEN u_other.username
                ELSE c.name
            END AS name,
            other_cm.user_id   AS other_user_id,
            u_other.avatar     AS other_user_avatar,
            lm.id              AS last_message_id,
            lm.content         AS last_message_content,
            lm.type            AS last_message_type,
            lm.sender_id       AS last_message_sender_id,
            lm.created_at      AS last_message_created_at,
            (
                SELECT COUNT(m.id)::int
                FROM messages m
                LEFT JOIN message_reads mr ON mr.message_id = m.id AND mr.user_id = $1
                WHERE m.chat_id = c.id AND m.deleted_at IS NULL AND m.sender_id != $1 AND mr.id IS NULL
            ) AS unread_count
         FROM chats c
         INNER JOIN chat_members cm ON cm.chat_id = c.id AND cm.user_id = $1
         LEFT JOIN LATERAL (
             SELECT cm2.user_id
             FROM chat_members cm2
             WHERE cm2.chat_id = c.id AND cm2.user_id != $1
             LIMIT 1
         ) other_cm ON NOT c.is_group
         LEFT JOIN users u_other ON u_other.id = other_cm.user_id
         LEFT JOIN LATERAL (
             SELECT id, content, type, sender_id, created_at
             FROM messages
             WHERE chat_id = c.id AND deleted_at IS NULL
             ORDER BY created_at DESC, id DESC
             LIMIT 1
         ) lm ON true
         ORDER BY COALESCE(lm.created_at, c.created_at) DESC`,
        [userId]
    );

    return result.rows.map((row) => {
        const camel = rowToCamel(row);
        const lastMessage = camel.lastMessageId
            ? {
                  id: camel.lastMessageId,
                  content: camel.lastMessageContent,
                  type: camel.lastMessageType,
                  senderId: camel.lastMessageSenderId,
                  createdAt: camel.lastMessageCreatedAt,
              }
            : null;
        delete camel.lastMessageId;
        delete camel.lastMessageContent;
        delete camel.lastMessageType;
        delete camel.lastMessageSenderId;
        delete camel.lastMessageCreatedAt;
        return {
            ...camel,
            lastMessage,
            unreadCount: camel.unreadCount ?? 0,
            otherUserId: camel.otherUserId ?? null,
            otherUserAvatar: camel.otherUserAvatar ?? null,
        };
    });
}

/** Update chat name and other info. */
export async function updateChatInfo(pool, chatId, updates) {
    const allowed = ['name'];
    const setClauses = [];
    const values = [];
    let i = 1;
    for (const [key, value] of Object.entries(updates)) {
        if (allowed.includes(key) && value !== undefined) {
            setClauses.push(`${key} = $${i}`);
            values.push(value);
            i += 1;
        }
    }
    if (setClauses.length === 0) return getChatById(pool, chatId);
    setClauses.push('updated_at = NOW()');
    values.push(chatId);
    const result = await pool.query(
        `UPDATE chats SET ${setClauses.join(', ')} WHERE id = $${i}
         RETURNING id, name, is_group, created_by, created_at, updated_at`,
        values
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/**
 * Find an existing 1-1 chat between two users.
 * Used to prevent duplicate direct chats (same as WhatsApp — one chat per pair).
 * Returns the chat row or null.
 */
export async function findDirectChat(pool, userId1, userId2) {
    const result = await pool.query(
        `SELECT c.id FROM chats c
         INNER JOIN chat_members a ON a.chat_id = c.id AND a.user_id = $1
         INNER JOIN chat_members b ON b.chat_id = c.id AND b.user_id = $2
         WHERE NOT c.is_group
         LIMIT 1`,
        [userId1, userId2]
    );
    return result.rows[0] ?? null;
}

/** Delete a chat (cascades to chat_members, messages, etc.). Returns true if deleted. */
export async function deleteChat(pool, chatId) {
    const result = await pool.query(`DELETE FROM chats WHERE id = $1`, [chatId]);
    return (result.rowCount ?? 0) > 0;
}
