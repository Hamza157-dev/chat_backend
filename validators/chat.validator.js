/**
 * Chat request validation (Joi).
 * Each function returns { error: string } or { error: null }.
 */
import Joi from 'joi';
import { validateWithJoi } from '../utils/validate.js';

const createChatSchema = Joi.object({
    otherUserPhone: Joi.string().trim().min(1).required(),
});

/** Validate create 1-1 chat (POST /chats). Body: otherUserPhone. */
export function validateCreateChat(data) {
    return validateWithJoi(createChatSchema, data || {});
}

const createGroupChatSchema = Joi.object({
    name: Joi.string().trim().max(255).required(),
    memberIds: Joi.array().items(Joi.alternatives().try(Joi.string(), Joi.number())),
});

/** Validate create group chat (POST /chats/group). */
export function validateCreateGroupChat(data) {
    return validateWithJoi(createGroupChatSchema, data);
}

const updateChatInfoSchema = Joi.object({
    name: Joi.string().trim().max(255).allow('', null),
});

/** Validate update chat info (PUT /chats/:chatId). */
export function validateUpdateChatInfo(data) {
    return validateWithJoi(updateChatInfoSchema, data || {});
}

const addMemberSchema = Joi.object({
    userId: Joi.alternatives().try(Joi.string(), Joi.number()).required(),
});

/** Validate add member (POST /chats/:chatId/members). */
export function validateAddMember(data) {
    return validateWithJoi(addMemberSchema, data);
}
