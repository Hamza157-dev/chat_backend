import pool from '../database/pool.js';
import * as userQueries from '../database/queries/users.js';
import { uploadBuffer } from './external/cloudinary.service.js';
import { validateProfileUpdate, validateAdminUserUpdate, validateFcmToken } from '../validators/user.validator.js';
import { ServiceError } from '../utils/service.error.js';
import { userResponse, userListResponse } from '../utils/responses/user.response.js';

/** Current user profile (no tokens). */
export async function getUserService(userId) {
    const user = await userQueries.getUserById(pool, userId);
    if (!user) throw new ServiceError('User not found', 404);
    return userResponse(user, 'Profile fetched successfully');
}

export async function getAllUsersService() {
    const users = await userQueries.getAllUsers(pool);
    return userListResponse(users, 'Users fetched successfully');
}

export async function getUserByIdService(id) {
    const user = await userQueries.getUserById(pool, id);
    if (!user) throw new ServiceError('User not found', 404);
    return userResponse(user, 'User fetched successfully');
}

export async function updateUserService(id, data) {
    const { error } = validateProfileUpdate(data);
    if (error) throw new ServiceError(error, 400);

    const updates = {};
    if (data?.username !== undefined) updates.username = data.username.trim();
    if (data?.email !== undefined) updates.email = data.email.trim().toLowerCase();
    if (data?.phone !== undefined) updates.phone = data.phone?.trim() || null;

    const user = await userQueries.updateUser(pool, id, updates);
    if (!user) throw new ServiceError('User not found', 404);
    return userResponse(user, 'Profile updated successfully');
}

/** Admin: update any user by id (can set role, isBanned, etc.). */
export async function updateUserByIdService(id, data) {
    const { error } = validateAdminUserUpdate(data);
    if (error) throw new ServiceError(error, 400);

    const updates = {};
    if (data?.username !== undefined) updates.username = data.username.trim();
    if (data?.email !== undefined) updates.email = data.email.trim().toLowerCase();
    if (data?.phone !== undefined) updates.phone = data.phone?.trim() ?? null;
    if (data?.role !== undefined) updates.role = data.role;
    if (data?.isBanned !== undefined) updates.isBanned = data.isBanned;

    const user = await userQueries.updateUser(pool, id, updates);
    if (!user) throw new ServiceError('User not found', 404);
    return userResponse(user, 'User updated successfully');
}

export async function deleteUserService(id) {
    const deleted = await userQueries.deleteUser(pool, id);
    if (!deleted) throw new ServiceError('User not found', 404);
    return userResponse(null, 'User deleted successfully');
}

export async function addFcmTokenService(userId, fcmToken) {
    const { error } = validateFcmToken({ fcmToken });
    if (error) throw new ServiceError(error, 400);

    const user = await userQueries.updateUser(pool, userId, { fcmToken: fcmToken.trim() });
    if (!user) throw new ServiceError('User not found', 404);
    return userResponse(null, 'FCM token added successfully');
}

/**
 * Upload or replace the user's avatar on Cloudinary.
 * Uses a deterministic public_id (avatars/user_{userId}) so each re-upload
 * automatically overwrites the previous one — no orphaned assets.
 */
export async function uploadAvatarService(userId, file) {
    if (!file) throw new ServiceError('No file provided', 400);
    if (!file.mimetype?.startsWith('image/')) throw new ServiceError('Only image files are allowed', 400);

    const { url } = await uploadBuffer(file.buffer, {
        folder: 'avatars',
        publicId: `user_${userId}`,
        resourceType: 'image',
        overwrite: true,
    });

    const user = await userQueries.updateAvatar(pool, userId, url);
    if (!user) throw new ServiceError('User not found', 404);
    return userResponse(user, 'Avatar updated successfully');
}
