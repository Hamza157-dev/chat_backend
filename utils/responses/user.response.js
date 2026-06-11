/**
 * Returns a safe user object for API responses (no password, no tokens).
 * Use for profile and admin user listing. For login/register use auth.response.js.
 */
export function userResponse(user, message) {
    if (!user && message) return { message };
    if (!user) return null;
    const doc = user?.toObject ? user.toObject() : user;
    const { password, passwordHash, __v, ...rest } = doc;
    return {
        id: rest.id ?? rest._id,
        username: rest.username,
        email: rest.email,
        role: rest.role,
        phone: rest.phone,
        isBanned: rest.isBanned,
        verified: rest.verified,
        fcmToken: rest.fcmToken,
        ...(message && { message }),
    };
}

/** Returns an array of user responses. Use for list endpoints. */
export function userListResponse(users, message) {
    if (!Array.isArray(users)) return null;
    const items = users.map((u) => userResponse(u));
    if (message) return { users: items, message };
    return { users: items };
}
