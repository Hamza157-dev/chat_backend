import jwt from 'jsonwebtoken';
import pool from '../database/pool.js';
import * as userQueries from '../database/queries/users.js';
import * as chatMemberQueries from '../database/queries/chat_members.js';
import logger from '../config/logger.js';

/**
 * Authentication middleware:
 * - Reads JWT from Authorization: Bearer <token>
 * - Verifies with JWT_SECRET_KEY
 * - Loads user from PostgreSQL to get latest role/ban state
 * - Attaches req.user = { _id, email, role, isBanned }
 */
export const auth = async (req, res, next) => {
    try {
        const authHeader = req.header('Authorization');
        const bearerToken = authHeader && authHeader.startsWith('Bearer ')
            ? authHeader.substring(7)
            : null;

        const token = bearerToken;

        if (!token) {
            return res.status(401).json({ message: 'Access denied. No token provided.' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);

        const user = await userQueries.getAuthUserById(pool, decoded._id);

        if (!user) {
            return res.status(401).json({ message: 'Invalid token user.' });
        }

        if (user.isBanned) {
            return res.status(403).json({ message: 'Your account is banned. Please contact support.' });
        }

        req.user = {
            _id: String(user.id),
            email: user.email,
            role: user.role,
            isBanned: user.isBanned,
        };

        next();
    } catch (err) {
        logger.error('Auth middleware error:', err.message);
        return res.status(401).json({ message: 'Invalid or expired token.' });
    }
};

// Generic role-based authorization helper (global roles: USER, MODERATOR, ADMIN, OWNER):
// Example usage:
//   router.post('/admin-only', auth, requireRoles('ADMIN'), handler);
export const requireRoles = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user || !allowedRoles.includes(req.user.role)) {
            return res.status(403).json({ message: 'Forbidden. Insufficient role.' });
        }
        next();
    };
};

/**
 * Per-chat role check. Use after auth. Chat roles: member, admin, creator.
 * Example: router.put('/chats/:chatId', auth, requireChatRole('chatId', 'creator', 'admin'), handler);
 * Optional: global ADMIN or OWNER bypass (set allowGlobalBypass true).
 */
export const requireChatRole = (paramName, ...allowedChatRoles) => {
    const allowGlobalBypass = true;
    return async (req, res, next) => {
        const chatId = req.params[paramName];
        if (!chatId) {
            return res.status(400).json({ message: 'Chat ID is required.' });
        }
        if (!req.user) {
            return res.status(401).json({ message: 'Authentication required.' });
        }
        if (allowGlobalBypass && ['ADMIN', 'OWNER'].includes(req.user.role)) {
            return next();
        }
        const member = await chatMemberQueries.getChatMember(pool, chatId, req.user._id);
        if (!member) {
            return res.status(403).json({ message: 'You are not a member of this chat.' });
        }
        if (!allowedChatRoles.includes(member.role)) {
            return res.status(403).json({ message: 'Forbidden. Insufficient chat role.' });
        }
        req.chatMember = member;
        next();
    };
};

