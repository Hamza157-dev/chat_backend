import {
    createMessageService,
    getMessagesByChatService,
    editMessageService,
    deleteMessageService,
    markMessageAsReadService,
    markAllMessagesAsReadService,
    markMessageAsDeliveredService,
    getMessageStatusService,
    getUnreadCountService,
} from '../services/message.service.js';

export async function sendMessage(req, res, next) {
    try { 
        const result = await createMessageService(req.body, req.user._id);
        res.status(201).send(result);
    } catch (error) {
        next(error);
    }
}

export async function getMessagesByChat(req, res, next) {
    try {
        const result = await getMessagesByChatService(req.params.chatId, req.user._id, req.query);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function editMessage(req, res, next) {
    try {
        const result = await editMessageService(req.params.messageId, req.body, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function deleteMessage(req, res, next) {
    try {
        const result = await deleteMessageService(req.params.messageId, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function markMessageAsRead(req, res, next) {
    try {
        const result = await markMessageAsReadService(req.params.messageId, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

/** POST /messages/chat/:chatId/read-all — mark all unread messages in a chat as read (blue ticks). */
export async function markAllMessagesAsRead(req, res, next) {
    try {
        const result = await markAllMessagesAsReadService(req.params.chatId, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

/** POST /messages/:messageId/delivered — REST fallback for delivery receipt. */
export async function markMessageAsDelivered(req, res, next) {
    try {
        const result = await markMessageAsDeliveredService(req.params.messageId, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

/** GET /messages/:messageId/status — tick status (sent / delivered / read). */
export async function getMessageStatus(req, res, next) {
    try {
        const result = await getMessageStatusService(req.params.messageId, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function getUnreadCount(req, res, next) {
    try {
        const chatId = req.query.chatId;
        if (!chatId) {
            return res.status(400).send({ error: 'chatId is required (query: ?chatId=...)' });
        }
        const result = await getUnreadCountService(chatId, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}
