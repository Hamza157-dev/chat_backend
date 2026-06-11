import pool from '../database/pool.js';
import * as notificationQueries from '../database/queries/notifications.js';
import * as userQueries from '../database/queries/users.js';
import { getFirebaseAdmin } from '../config/firebase.js';
import { cleanupInvalidTokens } from './external/fcmToken.service.js';
import { ServiceError } from '../utils/service.error.js';
import logger from '../config/logger.js';

/** Fixed notification types for filtering and scalability. */
export const NotificationType = Object.freeze({
    NEW_MESSAGE: 'new_message',
    ADMIN_BROADCAST: 'admin_broadcast',
    ADMIN_TARGETED: 'admin_targeted',
});

const BODY_PREVIEW_MAX_LEN = 80;

/**
 * Build body preview for a message notification: truncated text or "[Photo]" / "[File]".
 */
function messageBodyPreview(content, type) {
    if (type === 'image') return '[Photo]';
    if (type === 'file') return '[File]';
    const text = (content ?? '').toString().trim();
    if (!text) return '[Message]';
    return text.length <= BODY_PREVIEW_MAX_LEN ? text : text.slice(0, BODY_PREVIEW_MAX_LEN) + '…';
}

/**
 * Send FCM to a list of tokens. tokenUserMap = [{ userId, fcmToken }] (same order as tokens).
 * Cleans up invalid tokens on failure.
 */
async function sendFcmToTokens(tokenUserMap, title, body, data = {}) {
    const admin = getFirebaseAdmin();
    if (!admin?.messaging) {
        logger.warn('[Notification] Firebase not available; skipping FCM send');
        return;
    }
    const tokens = tokenUserMap.map((e) => e.fcmToken).filter(Boolean);
    if (tokens.length === 0) return;

    try {
        const response = await admin.messaging().sendEachForMulticast({
            tokens,
            notification: { title: title || 'Notification', body: body || '' },
            data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v ?? '')])),
        });
        if (response.failureCount > 0 && response.responses) {
            await cleanupInvalidTokens(tokenUserMap, response.responses);
        }
    } catch (err) {
        logger.error('[Notification] FCM send failed:', err.message);
    }
}

/**
 * Create a notification row and optionally send FCM. Used internally and for admin.
 */
export async function createNotification(userId, { type, title, body, messageId, chatId }) {
    const row = await notificationQueries.createNotification(pool, {
        userId,
        type,
        title,
        body,
        messageId,
        chatId,
    });
    return row;
}

/**
 * Get notifications for the current user.
 */
export async function getUserNotifications(userId, options = {}) {
    const { limit = 50, unreadOnly = false } = options;
    return notificationQueries.getUserNotifications(pool, userId, { limit, unreadOnly });
}

/**
 * Mark a notification as read. Ensures ownership (user can only mark own).
 */
export async function markNotificationRead(notificationId, userId) {
    const updated = await notificationQueries.markNotificationRead(pool, notificationId, userId);
    if (!updated) throw new ServiceError('Notification not found or already read', 404);
    return updated;
}

/**
 * Clear user notifications (mark all read or delete).
 */
export async function clearUserNotifications(userId, options = {}) {
    const count = await notificationQueries.clearUserNotifications(pool, userId, options);
    return { clearedCount: count };
}

/**
 * Notify recipients of a new message (WhatsApp-style).
 * - 1-1: title = sender name, body = message preview.
 * - Group: title = "ChatName: SenderName", body = message preview.
 * Sender is excluded; only other chat members are notified.
 */
export async function notifyNewMessage(payload) {
    const { chatId, messageId, senderId, senderUsername, content, type, chatName, isGroup, recipientUserIds } = payload;
    if (!recipientUserIds?.length) return;

    const bodyPreview = messageBodyPreview(content, type);
    const title = isGroup ? `${chatName || 'Group'}: ${senderUsername || 'Someone'}` : (senderUsername || 'Someone');

    for (const userId of recipientUserIds) {
        await createNotification(userId, {
            type: NotificationType.NEW_MESSAGE,
            title,
            body: bodyPreview,
            messageId,
            chatId,
        });
    }

    const fcmRows = await userQueries.getUsersFcmTokens(pool, recipientUserIds);
    const tokenUserMap = fcmRows.map((r) => ({ userId: r.id, fcmToken: r.fcmToken }));
    await sendFcmToTokens(tokenUserMap, title, bodyPreview, {
        type: NotificationType.NEW_MESSAGE,
        messageId,
        chatId,
    });
}

/**
 * Admin: send custom notification to all users or to specific user ids.
 * userIds missing or empty = broadcast to all; otherwise targeted.
 */
export async function sendAdminNotification(data) {
    const { title, body, userIds } = data;
    let targetIds = Array.isArray(userIds) && userIds.length > 0
        ? userIds.map((id) => (typeof id === 'string' ? parseInt(id, 10) : id)).filter((n) => !Number.isNaN(n))
        : null;

    if (!targetIds?.length) {
        const all = await userQueries.getAllUsers(pool);
        targetIds = all.map((u) => u.id);
    }

    const notifType = Array.isArray(userIds) && userIds.length > 0
        ? NotificationType.ADMIN_TARGETED
        : NotificationType.ADMIN_BROADCAST;

    for (const userId of targetIds) {
        await createNotification(userId, {
            type: notifType,
            title,
            body: body ?? '',
        });
    }

    const fcmRows = await userQueries.getUsersFcmTokens(pool, targetIds);
    const tokenUserMap = fcmRows.map((r) => ({ userId: r.id, fcmToken: r.fcmToken }));
    await sendFcmToTokens(tokenUserMap, title, body ?? '');
}
