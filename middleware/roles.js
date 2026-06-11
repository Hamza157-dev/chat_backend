import { requireRoles, requireChatRole } from './auth.js';

// Global roles: USER, MODERATOR, ADMIN, OWNER
export const requireModerator = requireRoles("MODERATOR");
export const requireAdmin = requireRoles("ADMIN");
export const requireOwner = requireRoles("OWNER");
export const requireAdminOrOwner = requireRoles("ADMIN", "OWNER");
export const requireAdminOrModerator = requireRoles("ADMIN", "MODERATOR");

// Per-chat roles: member, admin, creator. Use after auth. Example: requireChatRole('chatId', 'creator', 'admin')
export { requireChatRole };
