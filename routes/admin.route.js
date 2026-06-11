import express from 'express';
import { auth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/roles.js';
import {
    getSystemStats,
    banUser,
    unbanUser,
    deleteMessageAdmin,
    sendAdminNotification,
} from '../controllers/admin.controller.js';

const router = express.Router();

router.get('/stats', auth, requireAdmin, getSystemStats);
router.post('/ban/:userId', auth, requireAdmin, banUser);
router.post('/unban/:userId', auth, requireAdmin, unbanUser);
router.delete('/message/:messageId', auth, requireAdmin, deleteMessageAdmin);
router.post('/notifications', auth, requireAdmin, sendAdminNotification);

export default router;
