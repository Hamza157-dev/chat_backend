/**
 * Chat member queries. All functions take (pool, ...args).
 * Per-chat roles: member, admin, creator.
 */
import { rowToCamel, rowsToCamel } from '../helpers.js';

/** Get membership row for a user in a chat. Returns null if not a member. */
export async function getChatMember(pool, chatId, userId) {
    const result = await pool.query(
        `SELECT id, chat_id, user_id, role, joined_at
         FROM chat_members WHERE chat_id = $1 AND user_id = $2`,
        [chatId, userId]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/** Add a member to a chat with the given role (member, admin, creator). */
export async function createChatMember(pool, { chatId, userId, role = 'member' }) {
    const result = await pool.query(
        `INSERT INTO chat_members (chat_id, user_id, role)
         VALUES ($1, $2, $3)
         RETURNING id, chat_id, user_id, role, joined_at`,
        [chatId, userId, role]
    );
    return rowToCamel(result.rows[0]);
}

/** Remove a member from a chat (by another member or self). Returns true if removed. */
export async function removeMemberFromChat(pool, chatId, userId) {
    const result = await pool.query(
        `DELETE FROM chat_members WHERE chat_id = $1 AND user_id = $2`,
        [chatId, userId]
    );
    return (result.rowCount ?? 0) > 0;
}

/** Leave a chat (same as removeMemberFromChat for the current user). Returns true if left. */
export async function leaveChat(pool, chatId, userId) {
    return removeMemberFromChat(pool, chatId, userId);
}

/** List all members of a chat with user info (username, avatar, role). */
export async function getChatMembersByChatId(pool, chatId) {
    const result = await pool.query(
        `SELECT cm.id, cm.chat_id, cm.user_id, cm.role, cm.joined_at,
                u.username, u.avatar
         FROM chat_members cm
         JOIN users u ON u.id = cm.user_id
         WHERE cm.chat_id = $1
         ORDER BY cm.joined_at ASC`,
        [chatId]
    );
    return rowsToCamel(result.rows);
}
