/**
 * User request validation (Joi).
 * Each function returns { error: string } or { error: null }.
 */
import Joi from 'joi';
import { validateWithJoi } from '../utils/validate.js';

const profileUpdateSchema = Joi.object({
    username: Joi.string().trim().max(255).allow(''),
    email: Joi.string().email().trim(),
    phone: Joi.string().trim().max(50).allow('', null),
});

/** Validate profile update (PUT /me). */
export function validateProfileUpdate(data) {
    const result = profileUpdateSchema.validate(data, { stripUnknown: true });
    if (result.error) {
        return { error: result.error.details.map((d) => d.message).join('; ') };
    }
    if (result.value?.username === '') return { error: 'Username cannot be empty' };
    if (result.value?.email === '') return { error: 'Email cannot be empty' };
    return { error: null };
}

const adminUserUpdateSchema = Joi.object({
    username: Joi.string().trim().max(255),
    email: Joi.string().email().trim(),
    phone: Joi.string().trim().max(50).allow('', null),
    role: Joi.string().valid('USER', 'MODERATOR', 'ADMIN', 'OWNER'),
    isBanned: Joi.boolean(),
}).min(1);

/** Validate admin user update (PUT /:userId). */
export function validateAdminUserUpdate(data) {
    return validateWithJoi(adminUserUpdateSchema, data);
}

const fcmTokenSchema = Joi.object({
    fcmToken: Joi.string().trim().min(1).required(),
});

/** Validate FCM token (POST /me/fcm-token). */
export function validateFcmToken(data) {
    return validateWithJoi(fcmTokenSchema, data);
}
