import {
    banUserService,
    unbanUserService,
    deleteMessageAdminService,
    getSystemStatsService,
} from '../services/admin.service.js';
import { sendAdminNotification as sendAdminNotificationService } from '../services/notification.service.js';
import { validateAdminNotification } from '../validators/notification.validator.js';
import { ServiceError } from '../utils/service.error.js';

export async function banUser(req, res, next) {
    try {
        const result = await banUserService(req.params.userId);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function unbanUser(req, res, next) {
    try {
        const result = await unbanUserService(req.params.userId);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function deleteMessageAdmin(req, res, next) {
    try {
        const result = await deleteMessageAdminService(req.params.messageId);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function getSystemStats(req, res, next) {
    try {
        const result = await getSystemStatsService();
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function sendAdminNotification(req, res, next) {
    try {
        const { error } = validateAdminNotification(req.body);
        if (error) throw new ServiceError(error, 400);
        await sendAdminNotificationService(req.body);
        res.status(201).send({ message: 'Notification sent' });
    } catch (error) {
        next(error);
    }
}