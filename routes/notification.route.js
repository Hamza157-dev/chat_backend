import express from 'express';
import { auth } from '../middleware/auth.js';
import { getNotifications, markNotificationRead, clearNotifications } from '../controllers/notification.controller.js';

const router = express.Router();

router.get('/', auth, getNotifications);
router.post('/:id/read', auth, markNotificationRead);
router.delete('/', auth, clearNotifications);

export default router;
