/**
 * Notification request validation (Joi).
 * Each function returns { error: string } or { error: null }.
 */
import Joi from 'joi';
import { validateWithJoi } from '../utils/validate.js';

const getNotificationsQuerySchema = Joi.object({
    limit: Joi.number().integer().min(1).max(100),
    unreadOnly: Joi.boolean().truthy('true').falsy('false'),
});

/** Validate get notifications query (GET /notifications). */
export function validateGetNotificationsQuery(query) {
    return validateWithJoi(getNotificationsQuerySchema, query || {});
}

const clearNotificationsSchema = Joi.object({
    markReadOnly: Joi.boolean(),
});

/** Validate clear notifications body (DELETE /notifications). */
export function validateClearNotifications(data) {
    return validateWithJoi(clearNotificationsSchema, data || {});
}

const adminNotificationSchema = Joi.object({
    title: Joi.string().trim().min(1).max(255).required(),
    body: Joi.string().trim().max(2000).allow('', null),
    userIds: Joi.array().items(Joi.alternatives().try(Joi.string(), Joi.number())).min(0),
});

/** Validate admin send notification body (POST /api/admin/notifications). */
export function validateAdminNotification(data) {
    return validateWithJoi(adminNotificationSchema, data);
}
