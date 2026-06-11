import {
    getUserNotifications,
    markNotificationRead as markNotificationReadService,
    clearUserNotifications,
} from '../services/notification.service.js';
import { validateGetNotificationsQuery, validateClearNotifications } from '../validators/notification.validator.js';
import { ServiceError } from '../utils/service.error.js';

export async function getNotifications(req, res, next) {
    try {
        const { error } = validateGetNotificationsQuery(req.query);
        if (error) throw new ServiceError(error, 400);
        const result = await getUserNotifications(req.user._id, req.query);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function markNotificationRead(req, res, next) {
    try {
        const result = await markNotificationReadService(req.params.id, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function clearNotifications(req, res, next) {
    try {
        const { error } = validateClearNotifications(req.body || {});
        if (error) throw new ServiceError(error, 400);
        const result = await clearUserNotifications(req.user._id, req.body || {});
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}
