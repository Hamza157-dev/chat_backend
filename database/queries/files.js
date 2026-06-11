/**
 * File (message attachment) queries. All functions take (pool, ...args).
 * storage_key = Cloudinary public_id (used for deletion).
 * url         = Cloudinary CDN URL (used for access).
 */
import { rowToCamel, rowsToCamel } from '../helpers.js';

/** Get file by id. Returns null if not found. */
export async function getFileById(pool, fileId) {
    const result = await pool.query(
        `SELECT id, message_id, uploaded_by, storage_key, url, filename, mime_type, size_bytes, created_at
         FROM files WHERE id = $1`,
        [fileId]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/** Create a file row (attachment linked to a message). */
export async function createFile(pool, { messageId, uploadedBy, storageKey, url, filename, mimeType, sizeBytes }) {
    const result = await pool.query(
        `INSERT INTO files (message_id, uploaded_by, storage_key, url, filename, mime_type, size_bytes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, message_id, uploaded_by, storage_key, url, filename, mime_type, size_bytes, created_at`,
        [messageId, uploadedBy, storageKey, url ?? null, filename, mimeType ?? null, sizeBytes ?? null]
    );
    return rowToCamel(result.rows[0]);
}

/** Delete a file by id. Returns true if deleted. */
export async function deleteFile(pool, fileId) {
    const result = await pool.query(`DELETE FROM files WHERE id = $1`, [fileId]);
    return (result.rowCount ?? 0) > 0;
}

/** Get files for a message (e.g. multiple attachments). */
export async function getFilesByMessageId(pool, messageId) {
    const result = await pool.query(
        `SELECT id, message_id, uploaded_by, storage_key, url, filename, mime_type, size_bytes, created_at
         FROM files WHERE message_id = $1 ORDER BY id ASC`,
        [messageId]
    );
    return rowsToCamel(result.rows);
}
