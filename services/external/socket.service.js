import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import * as presenceService from '../presence.service.js';
import * as messageDeliveryQueries from '../../database/queries/message_deliveries.js';
import * as messageQueries from '../../database/queries/messages.js';
import * as chatMemberQueries from '../../database/queries/chat_members.js';
import pool from '../../database/pool.js';
import logger from '../../config/logger.js';
import { corsOptions } from '../../config/cors.js';

let io = null;

const USER_ROOM = (userId) => `user:${userId}`;
const CHAT_ROOM = (chatId) => `chat:${chatId}`;

/**
 * Initialize Socket.io on the HTTP server. Verifies JWT from handshake (auth.token or query.token).
 * Attaches userId to socket and joins socket to user:userId room.
 */
export function init(server) {
    io = new Server(server, {
        cors: corsOptions,
    });

    io.use((socket, next) => {
        const token = socket.handshake.auth?.token || socket.handshake.query?.token;
        if (!token) return next(new Error('Authentication required'));
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);
            socket.userId = String(decoded._id);
            next();
        } catch (e) {
            next(new Error('Invalid or expired token'));
        }
    });

    io.on('connection', (socket) => {
        const userId = socket.userId;
        logger.info(`[socket] connect userId=${userId} socketId=${socket.id}`);

        socket.join(USER_ROOM(userId));
        socket.join('presence');

        presenceService.setPresenceOnlineFromSocket(userId).catch((err) => {
            logger.error('[socket] set presence online failed:', err);
        });

        // ── Chat room management ──────────────────────────────────────────────
        socket.on('join_chat', async (chatId) => {
            if (!chatId) return;
            try {
                const member = await chatMemberQueries.getChatMember(pool, chatId, userId);
                if (member) socket.join(CHAT_ROOM(chatId));
            } catch (err) {
                logger.error('[socket] join_chat membership check failed:', err);
            }
        });
        socket.on('leave_chat', (chatId) => {
            if (chatId) socket.leave(CHAT_ROOM(chatId));
        });

        // ── Typing indicators ─────────────────────────────────────────────────
        // Only broadcast if the socket has joined the room (which requires membership).
        socket.on('typing_start', ({ chatId } = {}) => {
            if (!chatId || !socket.rooms.has(CHAT_ROOM(chatId))) return;
            socket.to(CHAT_ROOM(chatId)).emit('user_typing', { chatId, userId });
        });

        socket.on('typing_stop', ({ chatId } = {}) => {
            if (!chatId || !socket.rooms.has(CHAT_ROOM(chatId))) return;
            socket.to(CHAT_ROOM(chatId)).emit('user_stop_typing', { chatId, userId });
        });

        // ── Message delivery receipts (double grey tick) ──────────────────────
        // Client emits { messageId, chatId } after receiving new_message.
        // Server marks the message as delivered and notifies the original sender.
        socket.on('message_delivered', async ({ messageId, chatId } = {}) => {
            if (!messageId || !chatId) return;
            try {
                await messageDeliveryQueries.markMessageDelivered(pool, { messageId, userId });

                // Notify sender so they can update their tick to double-grey.
                // Validate chatId matches the actual message to prevent spoofed payloads.
                const message = await messageQueries.getMessageById(pool, messageId);
                if (
                    message &&
                    String(message.senderId) !== userId &&
                    Number(message.chatId) === Number(chatId)
                ) {
                    emitToUser(String(message.senderId), 'message_status_update', {
                        messageId: Number(messageId),
                        chatId: Number(chatId),
                        status: 'delivered',
                        userId,
                    });
                }
            } catch (err) {
                logger.error('[socket] message_delivered error:', err);
            }
        });

        // ── Disconnect ────────────────────────────────────────────────────────
        socket.on('disconnect', (reason) => {
            logger.info(`[socket] disconnect userId=${userId} socketId=${socket.id} reason=${reason}`);
            // Only mark offline if this was the user's last active socket (multi-device support).
            const userRoom = io.sockets.adapter.rooms.get(USER_ROOM(userId));
            if (!userRoom || userRoom.size === 0) {
                presenceService.setPresenceOfflineFromSocket(userId).catch((err) => {
                    logger.error('[socket] set presence offline failed:', err);
                });
            }
        });
    });

    return io;
}

export function getIO() {
    return io;
}

/** Emit to all sockets for a user (room user:userId). */
export function emitToUser(userId, event, data) {
    if (io) io.to(USER_ROOM(userId)).emit(event, data);
}

/** Emit to all sockets in a chat room. */
export function emitToChatRoom(chatId, event, data) {
    if (io) io.to(CHAT_ROOM(chatId)).emit(event, data);
}

/** Join a socket to a room (call from server; client uses join_chat event). */
export function joinRoom(socket, roomName) {
    if (socket) socket.join(roomName);
}

export function leaveRoom(socket, roomName) {
    if (socket) socket.leave(roomName);
}

/** Disconnect all sockets for a user. */
export function disconnectUser(userId) {
    if (!io) return;
    const room = io.sockets.adapter.rooms.get(USER_ROOM(userId));
    if (room) {
        for (const sid of room) {
            io.sockets.sockets.get(sid)?.disconnect(true);
        }
    }
}
