import pool from '../database/pool.js';
import * as chatQueries from '../database/queries/chats.js';
import * as chatMemberQueries from '../database/queries/chat_members.js';
import * as userQueries from '../database/queries/users.js';
import { validateCreateChat, validateCreateGroupChat } from '../validators/chat.validator.js';
import { ServiceError } from '../utils/service.error.js';

/** Ensure user is a member of the chat; throw 403 if not. */
export async function validateChatAccess(chatId, userId) {
    const member = await chatMemberQueries.getChatMember(pool, chatId, userId);
    if (!member) throw new ServiceError('You do not have access to this chat', 403);
    return member;
}

/** Fetch a chat by id and attach its full members array (with user info). */
async function getChatWithMembers(chatId, userId = null) {
    const chat = await chatQueries.getChatById(pool, chatId, userId);
    if (!chat) return null;
    const members = await chatMemberQueries.getChatMembersByChatId(pool, chatId);
    return { ...chat, members };
}

/**
 * Create a 1-1 direct chat by the other user's phone number.
 * Prevents duplicates — same as WhatsApp (one conversation per pair).
 * Wrapped in a transaction so no orphaned chat rows on failure.
 */
export async function createChatService(data, creatorId) {
    const { error } = validateCreateChat(data);
    if (error) throw new ServiceError(error, 400);

    const phone = (data.otherUserPhone ?? '').toString().trim();
    const otherUser = await userQueries.getUserByPhone(pool, phone);
    if (!otherUser) throw new ServiceError('No user found with this phone number', 404);
    if (String(otherUser.id) === String(creatorId)) throw new ServiceError('Cannot create a chat with yourself', 400);

    // Prevent duplicate 1-1 chats (WhatsApp behaviour)
    const existing = await chatQueries.findDirectChat(pool, creatorId, otherUser.id);
    if (existing) throw new ServiceError('A direct chat with this user already exists', 400);

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const chat = await chatQueries.createChat(client, { name: null, isGroup: false, createdBy: creatorId });
        await chatMemberQueries.createChatMember(client, { chatId: chat.id, userId: creatorId, role: 'creator' });
        await chatMemberQueries.createChatMember(client, { chatId: chat.id, userId: otherUser.id, role: 'member' });
        await client.query('COMMIT');
        return getChatWithMembers(chat.id, creatorId);
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

/**
 * Create a group chat. Body: { name (required), memberIds (optional array) }.
 * Validates that all provided memberIds exist before creating anything.
 * Wrapped in a transaction — either the full group is created or nothing is.
 */
export async function createGroupChatService(data, creatorId) {
    const { error } = validateCreateGroupChat(data);
    if (error) throw new ServiceError(error, 400);

    const name = (data?.name ?? '').toString().trim();

    // Parse, deduplicate, and exclude the creator (added separately as 'creator')
    const rawIds = Array.isArray(data?.memberIds) ? data.memberIds : [];
    const memberIds = [
        ...new Set(
            rawIds
                .map((id) => (typeof id === 'number' ? id : parseInt(id, 10)))
                .filter((uid) => !Number.isNaN(uid) && String(uid) !== String(creatorId))
        ),
    ];

    // Validate all memberIds exist in one query before touching the DB
    if (memberIds.length > 0) {
        const { rows } = await pool.query(
            `SELECT id FROM users WHERE id = ANY($1::bigint[])`,
            [memberIds]
        );
        if (rows.length !== memberIds.length) {
            throw new ServiceError('One or more member IDs do not exist', 400);
        }
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const chat = await chatQueries.createChat(client, { name: name || 'Group', isGroup: true, createdBy: creatorId });
        await chatMemberQueries.createChatMember(client, { chatId: chat.id, userId: creatorId, role: 'creator' });
        for (const uid of memberIds) {
            await chatMemberQueries.createChatMember(client, { chatId: chat.id, userId: uid, role: 'member' });
        }
        await client.query('COMMIT');
        return getChatWithMembers(chat.id);
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

export async function getChatByIdService(chatId, userId) {
    const chatIdInt = parseInt(chatId, 10);
    const userIdInt = parseInt(userId, 10);
    await validateChatAccess(chatIdInt, userIdInt);
    const chat = await getChatWithMembers(chatIdInt, userIdInt);
    if (!chat) throw new ServiceError('Chat not found', 404);
    return chat;
}

export async function getUserChatsService(userId) {
    return chatQueries.getUserChats(pool, parseInt(userId, 10));  // ensure it's a number
}

export async function getChatMembersService(chatId, userId) {
    const chatIdInt = parseInt(chatId, 10);
    const userIdInt = parseInt(userId, 10);
    await validateChatAccess(chatIdInt, userIdInt);
    return chatMemberQueries.getChatMembersByChatId(pool, chatIdInt);
}

export async function addMemberToChatService(chatId, userIdToAdd, requesterId) {
    const requester = await validateChatAccess(chatId, requesterId);
    if (requester.role !== 'admin' && requester.role !== 'creator') {
        throw new ServiceError('Only admins or the creator can add members', 403);
    }
    const user = await userQueries.getUserById(pool, userIdToAdd);
    if (!user) throw new ServiceError('User not found', 404);
    const existing = await chatMemberQueries.getChatMember(pool, chatId, userIdToAdd);
    if (existing) throw new ServiceError('User is already a member', 400);
    await chatMemberQueries.createChatMember(pool, { chatId, userId: userIdToAdd, role: 'member' });
    return getChatWithMembers(chatId);
}

export async function removeMemberFromChatService(chatId, userIdToRemove, requesterId) {
    const requester = await validateChatAccess(chatId, requesterId);
    const targetId = typeof userIdToRemove === 'number' ? userIdToRemove : parseInt(userIdToRemove, 10);
    if (Number.isNaN(targetId)) throw new ServiceError('Invalid member id', 400);

    const isSelf = String(targetId) === String(requesterId);
    const canRemove = isSelf || requester.role === 'admin' || requester.role === 'creator';
    if (!canRemove) throw new ServiceError('You can only remove yourself or be removed by an admin/creator', 403);

    const removed = await chatMemberQueries.removeMemberFromChat(pool, chatId, targetId);
    if (!removed) throw new ServiceError('Member not found in chat', 404);
    return { success: true };
}

export async function leaveChatService(chatId, userId) {
    await validateChatAccess(chatId, userId);
    const left = await chatMemberQueries.leaveChat(pool, chatId, userId);
    if (!left) throw new ServiceError('Could not leave chat', 400);
    return { success: true };
}

export async function updateChatInfoService(chatId, data, userId) {
    const member = await validateChatAccess(chatId, userId);
    if (member.role !== 'admin' && member.role !== 'creator') {
        throw new ServiceError('Only admins or the creator can update chat info', 403);
    }
    const updated = await chatQueries.updateChatInfo(pool, chatId, data);
    return updated ?? chatQueries.getChatById(pool, chatId);
}

export async function deleteChatService(chatId, userId) {
    const member = await validateChatAccess(chatId, userId);
    if (member.role !== 'creator') throw new ServiceError('Only the chat creator can delete the chat', 403);
    const deleted = await chatQueries.deleteChat(pool, chatId);
    if (!deleted) throw new ServiceError('Chat not found', 404);
    return { success: true };
}
