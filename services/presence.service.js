import pool from '../database/pool.js';
import * as userQueries from '../database/queries/users.js';
import { getIO } from './external/socket.service.js';
import { ServiceError } from '../utils/service.error.js';

const PRESENCE_EVENT = 'user_status';

function broadcastUserStatus(userId, online, lastSeen = null) {
    const io = getIO();
    if (io) io.to('presence').emit(PRESENCE_EVENT, { userId, online, lastSeen });
}

// --- CRUD-based presence (commented out; presence is now driven by socket connection) ---
// export async function setUserOnline(userId) {
//     const updated = await userQueries.setOnlineStatus(pool, userId, true);
//     if (updated) broadcastUserStatus(userId, true, updated.lastSeen);
//     return updated ?? { id: userId, isOnline: true, lastSeen: new Date() };
// }
//
// export async function setUserOffline(userId) {
//     const updated = await userQueries.setOnlineStatus(pool, userId, false);
//     const lastSeen = updated?.lastSeen ?? new Date();
//     broadcastUserStatus(userId, false, lastSeen);
//     return updated ?? { id: userId, isOnline: false, lastSeen };
// }

/** Set user online when their socket connects. Same effect as former setUserOnline. */
export async function setPresenceOnlineFromSocket(userId) {
    const updated = await userQueries.setOnlineStatus(pool, userId, true);
    if (updated) broadcastUserStatus(userId, true, updated.lastSeen);
    return updated ?? { id: userId, isOnline: true, lastSeen: new Date() };
}

/** Set user offline when their socket disconnects. Same effect as former setUserOffline. */
export async function setPresenceOfflineFromSocket(userId) {
    const updated = await userQueries.setOnlineStatus(pool, userId, false);
    const lastSeen = updated?.lastSeen ?? new Date();
    broadcastUserStatus(userId, false, lastSeen);
    return updated ?? { id: userId, isOnline: false, lastSeen };
}

export async function getOnlineUsers() {
    return userQueries.getOnlineUsers(pool);
}

export async function getLastSeen(userId) {
    const user = await userQueries.getUserById(pool, userId);
    if (!user) throw new ServiceError('User not found', 404);
    return { userId: user.id, lastSeen: user.lastSeen, isOnline: user.isOnline };
}

/** Update current user's last_seen (e.g. heartbeat while app is open). Optionally broadcasts to presence room. */
export async function updateLastSeen(userId) {
    const updated = await userQueries.setLastSeen(pool, userId);
    if (updated) broadcastUserStatus(userId, updated.isOnline ?? true, updated.lastSeen);
    return updated ?? { id: userId, lastSeen: new Date(), isOnline: true };
}

export async function checkUserPresence(userId) {
    const user = await userQueries.getUserById(pool, userId);
    if (!user) throw new ServiceError('User not found', 404);
    return { userId: user.id, isOnline: user.isOnline };
}