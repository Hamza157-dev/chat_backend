import pool from '../database/pool.js';
import * as fileQueries from '../database/queries/files.js';
import * as messageQueries from '../database/queries/messages.js';
import * as chatMemberQueries from '../database/queries/chat_members.js';
import * as cloudinary from './external/cloudinary.service.js';
import { ServiceError } from '../utils/service.error.js';

/** Check user can access file: uploader or chat admin/creator. */
export async function validateFileOwnership(fileId, userId) {
    const file = await fileQueries.getFileById(pool, fileId);
    if (!file) throw new ServiceError('File not found', 404);
    if (String(file.uploadedBy) === String(userId)) return file;
    const message = await messageQueries.getMessageById(pool, file.messageId);
    if (!message) return file;
    const member = await chatMemberQueries.getChatMember(pool, message.chatId, userId);
    if (member && (member.role === 'admin' || member.role === 'creator')) return file;
    throw new ServiceError('You do not have permission to manage this file', 403);
}

/**
 * Upload a file for a message to Cloudinary.
 * Validates that the message exists and the user is a chat member.
 * resource_type 'raw' stores any file type as-is (no processing).
 */
export async function uploadFileService(messageId, file, userId) {
    if (!file || !file.originalname) throw new ServiceError('No file provided', 400);

    const msg = await messageQueries.getMessageById(pool, messageId);
    if (!msg) throw new ServiceError('Message not found', 404);

    const member = await chatMemberQueries.getChatMember(pool, msg.chatId, userId);
    if (!member) throw new ServiceError('You are not a member of this chat', 403);

    const { publicId, url } = await cloudinary.uploadBuffer(file.buffer, {
        folder: `messages/${messageId}`,
        resourceType: 'raw',
    });

    return fileQueries.createFile(pool, {
        messageId,
        uploadedBy: userId,
        storageKey: publicId,
        url,
        filename: file.originalname,
        mimeType: file.mimetype || null,
        sizeBytes: file.size ?? null,
    });
}

/** Get file metadata; check user has access to the chat. */
export async function getFileByIdService(fileId, userId) {
    const file = await fileQueries.getFileById(pool, fileId);
    if (!file) throw new ServiceError('File not found', 404);
    const message = await messageQueries.getMessageById(pool, file.messageId);
    if (message) {
        const member = await chatMemberQueries.getChatMember(pool, message.chatId, userId);
        if (!member) throw new ServiceError('You do not have access to this file', 403);
    }
    return file;
}

/** Delete file from Cloudinary + DB. Only uploader or chat admin/creator. */
export async function deleteFileService(fileId, userId) {
    const file = await validateFileOwnership(fileId, userId);
    await cloudinary.deleteAsset(file.storageKey, 'raw');
    await fileQueries.deleteFile(pool, fileId);
    return { success: true };
}
