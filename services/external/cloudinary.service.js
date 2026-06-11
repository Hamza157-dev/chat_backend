import { v2 as cloudinary } from 'cloudinary';

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

/**
 * Upload a buffer to Cloudinary.
 * @param {Buffer} buffer - File buffer from multer memoryStorage.
 * @param {object} options
 * @param {string} options.folder - Cloudinary folder (e.g. 'avatars', 'messages/42').
 * @param {string} [options.publicId] - Optional public_id. Omit to let Cloudinary generate one.
 * @param {'image'|'video'|'raw'} [options.resourceType='raw'] - Cloudinary resource type.
 * @param {boolean} [options.overwrite=false] - Overwrite existing asset with same public_id.
 * @returns {Promise<{ publicId: string, url: string }>}
 */
export function uploadBuffer(buffer, { folder, publicId, resourceType = 'raw', overwrite = false }) {
    return new Promise((resolve, reject) => {
        const options = { folder, resource_type: resourceType, overwrite };
        if (publicId) options.public_id = publicId;

        const stream = cloudinary.uploader.upload_stream(options, (err, result) => {
            if (err) return reject(err);
            resolve({ publicId: result.public_id, url: result.secure_url });
        });

        stream.end(buffer);
    });
}

/**
 * Delete an asset from Cloudinary by public_id.
 * @param {string} publicId - Cloudinary public_id (as stored in files.storage_key).
 * @param {'image'|'video'|'raw'} resourceType - Must match the type used on upload.
 */
export async function deleteAsset(publicId, resourceType = 'raw') {
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
}
