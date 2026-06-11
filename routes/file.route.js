import express from 'express';
import { auth } from '../middleware/auth.js';
import { uploadSingle } from '../middleware/upload.js';
import { uploadFile, getFile, downloadFile, deleteFile } from '../controllers/file.controller.js';

const router = express.Router();

router.post('/upload', auth, uploadSingle, uploadFile);
router.get('/:fileId/download', auth, downloadFile);
router.get('/:fileId', auth, getFile);
router.delete('/:fileId', auth, deleteFile);

export default router;