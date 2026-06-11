/**
 * File request validation (Joi).
 * Each function returns { error: string } or { error: null }.
 */
import Joi from 'joi';
import { validateWithJoi } from '../utils/validate.js';

const uploadFileSchema = Joi.object({
    messageId: Joi.alternatives().try(Joi.string(), Joi.number()).required(),
});

/** Validate upload file body (POST /upload). */
export function validateUploadFile(data) {
    return validateWithJoi(uploadFileSchema, data);
}
