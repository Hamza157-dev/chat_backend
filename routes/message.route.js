import express from 'express';
import { auth } from '../middleware/auth.js';
import {
    sendMessage,
    getMessagesByChat,
    editMessage,
    deleteMessage,
    markMessageAsRead,
    markAllMessagesAsRead,
    markMessageAsDelivered,
    getMessageStatus,
    getUnreadCount,
} from '../controllers/message.controller.js';

const router = express.Router();

router.post('/', auth, sendMessage);

// Unread count — must come before /:chatId to avoid param conflict
router.get('/unread/count', auth, getUnreadCount);

// Bulk read-all for a chat (WhatsApp-style: open chat → clear badge → blue ticks)
router.post('/chat/:chatId/read-all', auth, markAllMessagesAsRead);

// Messages list for a chat
router.get('/:chatId', auth, getMessagesByChat);

// Single message actions
router.put('/:messageId', auth, editMessage);
router.delete('/:messageId', auth, deleteMessage);

// Read & delivery receipts (tick system)
router.post('/:messageId/read', auth, markMessageAsRead);
router.post('/:messageId/delivered', auth, markMessageAsDelivered);
router.get('/:messageId/status', auth, getMessageStatus);

export default router;
