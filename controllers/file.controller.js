import { uploadFileService, getFileByIdService, deleteFileService } from '../services/file.service.js';

export async function uploadFile(req, res, next) {
    try {
        const messageId = req.body?.messageId ?? req.body?.message_id;
        if (!messageId) return res.status(400).send({ error: 'messageId is required' });
        if (!req.file) return res.status(400).send({ error: 'No file uploaded; use multipart field "file"' });
        const result = await uploadFileService(messageId, req.file, req.user._id);
        res.status(201).send(result);
    } catch (error) {
        next(error);
    }
}

export async function getFile(req, res, next) {
    try {
        const result = await getFileByIdService(req.params.fileId, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

/** Redirect to the Cloudinary CDN URL. Auth check still applies. */
export async function downloadFile(req, res, next) {
    try {
        const file = await getFileByIdService(req.params.fileId, req.user._id);
        res.redirect(file.url);
    } catch (error) {
        next(error);
    }
}

export async function deleteFile(req, res, next) {
    try {
        const result = await deleteFileService(req.params.fileId, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}