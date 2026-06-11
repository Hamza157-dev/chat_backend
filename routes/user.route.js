import express from 'express';
import {
  getUser,
  getAllUsers,
  getUserById,
  deleteUser,
  updateUser,
  updateUserById,
  addFcmToken,
  uploadAvatar,
} from '../controllers/user.controller.js';
import { auth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/roles.js';
import { uploadSingle } from '../middleware/upload.js';

const router = express.Router();

// Current user
router.get('/me', auth, getUser);
router.put('/me', auth, updateUser);
router.post('/me/avatar', auth, uploadSingle, uploadAvatar);
router.post('/me/fcm-token', auth, addFcmToken);

// Admin only
router.get('/', auth, requireAdmin, getAllUsers);
router.get('/:userId', auth, requireAdmin, getUserById);
router.put('/:userId', auth, requireAdmin, updateUserById);
router.delete('/:userId', auth, requireAdmin, deleteUser);

export default router;
