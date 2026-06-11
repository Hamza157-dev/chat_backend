import multer from 'multer';

const storage = multer.memoryStorage();
const upload = multer({
    storage,
    limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
});

/** Single file upload; field name must be "file". */
export const uploadSingle = upload.single('file');
