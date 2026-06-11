import pool from '../database/pool.js';
import * as messageQueries from '../database/queries/messages.js';
import * as chatQueries from '../database/queries/chats.js';
import * as chatMemberQueries from '../database/queries/chat_members.js';
import * as userQueries from '../database/queries/users.js';
import * as messageReadQueries from '../database/queries/message_reads.js';
import * as messageDeliveryQueries from '../database/queries/message_deliveries.js';
import { notifyNewMessage } from './notification.service.js';
import { emitToChatRoom, emitToUser } from './external/socket.service.js';
import { validateCreateMessage, validateEditMessage } from '../validators/message.validator.js';
import { ServiceError } from '../utils/service.error.js';

/**
 * Create a message and notify other chat members (WhatsApp-style).
 * senderId is the authenticated user (from req.user._id).
 * Supports reply_to_id for swipe-to-reply.
 */
export async function createMessageService(data, senderId) {
    const { error } = validateCreateMessage(data);
    if (error) throw new ServiceError(error, 400);

    const chatId = data.chatId;
    const chat = await chatQueries.getChatById(pool, chatId);
    if (!chat) throw new ServiceError('Chat not found', 404);

    const membership = await chatMemberQueries.getChatMember(pool, chatId, senderId);
    if (!membership) throw new ServiceError('You are not a member of this chat', 403);

    // Validate reply_to_id if provided; keep the reference to enrich the response later.
    let replied = null;
    if (data.replyToId) {
        replied = await messageQueries.getMessageById(pool, data.replyToId);
        if (!replied || String(replied.chatId) !== String(chatId)) {
            throw new ServiceError('Replied-to message not found in this chat', 404);
        }
    }

    const message = await messageQueries.createMessage(pool, {
        chatId,
        senderId,
        content: data.content,
        type: data.type ?? 'text',
        replyToId: data.replyToId ?? null,
    });

    // Enrich with reply snapshot so the POST response and socket event carry
    // replyToContent / replyToSenderId / replyToType (same fields the GET query joins in).
    if (replied) {
        message.replyToContent  = replied.content;
        message.replyToSenderId = replied.senderId;
        message.replyToType     = replied.type;
    }

    const sender = await userQueries.getUserById(pool, senderId);
    const members = await chatMemberQueries.getChatMembersByChatId(pool, chatId);
    const recipientUserIds = members
        .map((m) => m.userId)
        .filter((id) => String(id) !== String(senderId));

    if (recipientUserIds.length > 0) {
        await notifyNewMessage({
            chatId,
            messageId: message.id,
            senderId,
            senderUsername: sender?.username ?? 'Someone',
            content: message.content,
            type: message.type,
            chatName: chat.name || 'Group',
            isGroup: chat.isGroup,
            recipientUserIds,
        });
    }

    emitToChatRoom(chatId, 'new_message', message);

    // Push new_message + updated unread count to each recipient's personal room.
    // This ensures delivery even if they haven't joined the chat socket room yet.
    for (const recipientId of recipientUserIds) {
        emitToUser(String(recipientId), 'new_message', message);
        const unreadCount = await messageReadQueries.getUnreadMessageCount(pool, chatId, recipientId);
        emitToUser(String(recipientId), 'unread_count_update', {
            chatId: Number(chatId),
            unreadCount,
        });
    }

    return message;
}

export async function getMessagesByChatService(chatId, userId, options = {}) {
    const membership = await chatMemberQueries.getChatMember(pool, chatId, userId);
    if (!membership) throw new ServiceError('You are not a member of this chat', 403);
    // Cap limit to 100 to prevent expensive queries from unbounded ?limit= params
    const limit = Math.min(Math.max(Number(options.limit) || 50, 1), 100);
    return messageQueries.getMessagesByChat(pool, chatId, { ...options, limit });
}

export async function editMessageService(messageId, data, userId) {
    const { error } = validateEditMessage(data);
    if (error) throw new ServiceError(error, 400);

    const message = await messageQueries.getMessageById(pool, messageId);
    if (!message) throw new ServiceError('Message not found', 404);
    if (String(message.senderId) !== String(userId)) throw new ServiceError('You can only edit your own messages', 403);

    const updated = await messageQueries.editMessage(pool, messageId, data.content);
    if (updated) emitToChatRoom(updated.chatId, 'message_edited', updated);
    return updated;
}

export async function deleteMessageService(messageId, userId) {
    const message = await messageQueries.getMessageById(pool, messageId);
    if (!message) throw new ServiceError('Message not found', 404);
    if (String(message.senderId) !== String(userId)) throw new ServiceError('You can only delete your own messages', 403);

    const deleted = await messageQueries.deleteMessage(pool, messageId);
    if (!deleted) throw new ServiceError('Message not found or already deleted', 404);

    emitToChatRoom(message.chatId, 'message_deleted', { messageId: Number(messageId), chatId: message.chatId });
    return { message: 'Message deleted' };
}

/**
 * Mark a single message as read (blue tick).
 * Emits message_status_update to the original sender so their UI updates instantly.
 */
export async function markMessageAsReadService(messageId, userId) {
    const message = await messageQueries.getMessageById(pool, messageId);
    if (!message) throw new ServiceError('Message not found', 404);

    const membership = await chatMemberQueries.getChatMember(pool, message.chatId, userId);
    if (!membership) throw new ServiceError('You are not a member of this chat', 403);

    await messageReadQueries.markMessageRead(pool, { messageId, userId });

    // Only notify sender if it's not the sender reading their own message
    if (String(message.senderId) !== String(userId)) {
        emitToUser(String(message.senderId), 'message_status_update', {
            messageId: Number(messageId),
            chatId: message.chatId,
            status: 'read',
            readBy: userId,
        });
    }

    // Push updated unread count to the reader
    const unreadCount = await messageReadQueries.getUnreadMessageCount(pool, message.chatId, userId);
    emitToUser(String(userId), 'unread_count_update', {
        chatId: message.chatId,
        unreadCount,
    });

    return { message: 'Marked as read' };
}

/**
 * Bulk-mark all unread messages in a chat as read.
 * Called when user opens a chat — same as WhatsApp clearing the unread badge.
 * Groups notifications by sender to minimize socket events.
 */
export async function markAllMessagesAsReadService(chatId, userId) {
    // Validate membership
    const membership = await chatMemberQueries.getChatMember(pool, chatId, userId);
    if (!membership) throw new ServiceError('You are not a member of this chat', 403);

    const marked = await messageReadQueries.markAllMessagesRead(pool, { chatId, userId });
    if (marked.length === 0) return { markedCount: 0 };

    // Group by sender and emit one event per sender (no extra DB queries needed)
    const bySender = new Map();
    for (const { messageId, senderId } of marked) {
        const sid = String(senderId);
        if (!bySender.has(sid)) bySender.set(sid, []);
        bySender.get(sid).push(messageId);
    }
    for (const [senderIdStr, msgIds] of bySender) {
        emitToUser(senderIdStr, 'messages_read_bulk', {
            chatId: Number(chatId),
            messageIds: msgIds,
            readBy: userId,
        });
    }

    // All messages in this chat are now read — push count=0 to the reader
    emitToUser(String(userId), 'unread_count_update', {
        chatId: Number(chatId),
        unreadCount: 0,
    });

    return { markedCount: marked.length };
}

/**
 * Mark a message as delivered (double grey tick).
 * Typically called server-side via socket; this REST variant is a fallback.
 */
export async function markMessageAsDeliveredService(messageId, userId) {
    const message = await messageQueries.getMessageById(pool, messageId);
    if (!message) throw new ServiceError('Message not found', 404);

    await messageDeliveryQueries.markMessageDelivered(pool, { messageId, userId });

    if (String(message.senderId) !== String(userId)) {
        emitToUser(String(message.senderId), 'message_status_update', {
            messageId: Number(messageId),
            chatId: message.chatId,
            status: 'delivered',
            userId,
        });
    }

    return { message: 'Marked as delivered' };
}

/** Get WhatsApp-style tick status for a message (sent / delivered / read). */
export async function getMessageStatusService(messageId, userId) {
    const message = await messageQueries.getMessageById(pool, messageId);
    if (!message) throw new ServiceError('Message not found', 404);
    if (String(message.senderId) !== String(userId)) {
        throw new ServiceError('You can only check status of your own messages', 403);
    }
    const status = await messageDeliveryQueries.getMessageTickStatus(pool, messageId);
    return status;
}

export async function getUnreadCountService(chatId, userId) {
    const membership = await chatMemberQueries.getChatMember(pool, chatId, userId);
    if (!membership) throw new ServiceError('You are not a member of this chat', 403);
    const count = await messageReadQueries.getUnreadMessageCount(pool, chatId, userId);
    return { count };
}
