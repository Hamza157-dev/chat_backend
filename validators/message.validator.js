/**
 * Message request validation (Joi).
 * Each function returns { error: string } or { error: null }.
 */
import Joi from 'joi';
import { validateWithJoi } from '../utils/validate.js';

const createMessageSchema = Joi.object({
    chatId: Joi.alternatives().try(Joi.string(), Joi.number()).required(),
    content: Joi.string().allow('', null),
    type: Joi.string().valid('text', 'image', 'file').default('text'),
    replyToId: Joi.alternatives().try(Joi.string(), Joi.number()).allow(null).optional(),
});

/** Validate create message (POST /messages). */
export function validateCreateMessage(data) {
    const base = validateWithJoi(createMessageSchema, data);
    if (base.error) return base;
    const type = data?.type ?? 'text';
    if (type === 'text' && (data?.content == null || String(data.content).trim() === '')) {
        return { error: 'Content is required for text messages' };
    }
    return { error: null };
}

const editMessageSchema = Joi.object({
    content: Joi.string().trim().required(),
});

/** Validate edit message (PUT /messages/:messageId). */
export function validateEditMessage(data) {
    return validateWithJoi(editMessageSchema, data);
}
