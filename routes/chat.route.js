import express from 'express';
import { auth } from '../middleware/auth.js';
import {
    createChat,
    createGroupChat,
    getUserChats,
    getChatById,
    getChatMembers,
    updateChatInfo,
    deleteChat,
    addMemberToChat,
    removeMemberFromChat,
    leaveChat,
} from '../controllers/chat.controller.js';

const router = express.Router();

router.post('/', auth, createChat);
router.post('/group', auth, createGroupChat);

router.get('/', auth, getUserChats);
router.get('/:chatId', auth, getChatById);
router.get('/:chatId/members', auth, getChatMembers);

router.put('/:chatId', auth, updateChatInfo);
router.delete('/:chatId', auth, deleteChat);

router.post('/:chatId/members', auth, addMemberToChat);
router.delete('/:chatId/members/:userId', auth, removeMemberFromChat);

router.post('/:chatId/leave', auth, leaveChat);

export default router;