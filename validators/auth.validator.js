/**
 * Auth request validation (Joi).
 * Each function returns { error: string } or { error: null }.
 * Use in services: if (result.error) throw new ServiceError(result.error, 400);
 */
import Joi from 'joi';
import { validateWithJoi } from '../utils/validate.js';

const registerSchema = Joi.object({
    username: Joi.string().trim().required().max(255),
    email: Joi.string().email().trim().required(),
    password: Joi.string().min(6).required(),
    phone: Joi.string().trim().max(50).allow('', null),
});

/** Validate register body: username (or name), email, password (and optional phone). */
export function validateRegister(data) {
    const normalized = { ...data, username: (data?.username ?? data?.name ?? '').toString().trim() };
    return validateWithJoi(registerSchema, normalized);
}

const loginSchema = Joi.object({
    email: Joi.string().email().trim().required(),
    password: Joi.string().required(),
});

/** Validate login body: email, password. */
export function validateLogin(data) {
    return validateWithJoi(loginSchema, data);
}

const resetPasswordSchema = Joi.object({
    email: Joi.string().email().trim().required(),
    code: Joi.string().required(),
    password: Joi.string().min(6).required(),
});

/** Validate reset password body: email, code, password. */
export function validateResetPassword(data) {
    return validateWithJoi(resetPasswordSchema, data);
}
