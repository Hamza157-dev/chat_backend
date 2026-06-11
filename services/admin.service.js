import pool from '../database/pool.js';
import * as userQueries from '../database/queries/users.js';
import * as messageQueries from '../database/queries/messages.js';
import { ServiceError } from '../utils/service.error.js';

/** Ban a user by id. Returns updated user. */
export async function banUserService(userId) {
    const user = await userQueries.getUserById(pool, userId);
    if (!user) throw new ServiceError('User not found', 404);
    const updated = await userQueries.updateUser(pool, userId, { isBanned: true });
    return updated ?? user;
}

/** Unban a user by id. Returns updated user. */
export async function unbanUserService(userId) {
    const user = await userQueries.getUserById(pool, userId);
    if (!user) throw new ServiceError('User not found', 404);
    const updated = await userQueries.updateUser(pool, userId, { isBanned: false });
    return updated ?? user;
}

/** Admin soft-delete a message (any message). Returns success. */
export async function deleteMessageAdminService(messageId) {
    const message = await messageQueries.getMessageById(pool, messageId, true);
    if (!message) throw new ServiceError('Message not found', 404);
    if (message.deletedAt) return { message: 'Message already deleted' };
    await messageQueries.deleteMessage(pool, messageId);
    return { message: 'Message deleted' };
}

/** Get system stats (counts for dashboard). */
export async function getSystemStatsService() {
    const [usersRes, chatsRes, messagesRes] = await Promise.all([
        pool.query('SELECT COUNT(*)::int AS count FROM users'),
        pool.query('SELECT COUNT(*)::int AS count FROM chats'),
        pool.query('SELECT COUNT(*)::int AS count FROM messages WHERE deleted_at IS NULL'),
    ]);
    return {
        users: usersRes.rows[0]?.count ?? 0,
        chats: chatsRes.rows[0]?.count ?? 0,
        messages: messagesRes.rows[0]?.count ?? 0,
    };
}
