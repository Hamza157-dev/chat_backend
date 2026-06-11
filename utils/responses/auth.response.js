/**
 * Returns a safe user object for API responses (no password or internal fields).
 * Works with plain objects from PostgreSQL (id, passwordHash) or legacy _id/password.
 * Use for login, verify-email, reset-password. Always pass tokens from the service.
 */
export function authResponse(user, message, tokens = {}) {
    if (!user && message) return { message };
    if (!user) return null;
    const doc = user && typeof user === 'object' ? user : {};
    const { password, passwordHash, __v, ...rest } = doc;
    const id = rest.id ?? rest._id;
    return {
        id,
        username: rest.username,
        email: rest.email,
        role: rest.role,
        phone: rest.phone,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        ...(message && { message }),
    };
}

/**
 * Safe user without tokens. Use for registration (user must verify email before getting tokens).
 */
export function authResponseNoTokens(user, message) {
    if (!user && message) return { message };
    if (!user) return null;
    const doc = user && typeof user === 'object' ? user : {};
    const { password, passwordHash, __v, ...rest } = doc;
    const id = rest.id ?? rest._id;
    return {
        id,
        username: rest.username,
        email: rest.email,
        role: rest.role,
        phone: rest.phone,
        ...(message && { message }),
    };
}
