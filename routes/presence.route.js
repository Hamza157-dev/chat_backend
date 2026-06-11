import express from 'express';
import { auth } from '../middleware/auth.js';
import {
    getOnlineUsers,
    getLastSeen,
    updateLastSeen,
    checkUserPresence,
} from '../controllers/presence.controller.js';

const router = express.Router();

// Presence online/offline is set by socket connection; no CRUD endpoints for /me/online, /me/offline
router.post('/me/activity', auth, updateLastSeen);
router.get('/online', auth, getOnlineUsers);
router.get('/:userId/last-seen', auth, getLastSeen);
router.get('/:userId/status', auth, checkUserPresence);

export default router;
