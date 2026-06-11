import {
    getOnlineUsers as getOnlineUsersService,
    getLastSeen as getLastSeenService,
    updateLastSeen as updateLastSeenService,
    checkUserPresence as checkUserPresenceService,
} from '../services/presence.service.js';

// setUserOnline / setUserOffline removed: presence is now set by socket connection in socket.service.js

export async function getOnlineUsers(req, res, next) {
    try {
        const result = await getOnlineUsersService();
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function getLastSeen(req, res, next) {
    try {
        const result = await getLastSeenService(req.params.userId);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function updateLastSeen(req, res, next) {
    try {
        const result = await updateLastSeenService(req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function checkUserPresence(req, res, next) {
    try {
        const result = await checkUserPresenceService(req.params.userId);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}