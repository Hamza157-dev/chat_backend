import { requireRoles } from './auth.js';

// Simple alias middleware for admin-only routes.
// You can also use requireRoles('ADMIN') directly, but this keeps
// the intent very explicit when reading the routes.
export const admin = requireRoles('ADMIN');

export default admin;

