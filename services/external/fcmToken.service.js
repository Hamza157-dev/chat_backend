import pool from '../../database/pool.js';
import * as userQueries from '../../database/queries/users.js';

/** FCM error codes that mean the token is invalid and should be removed from the user. */
const REMOVABLE_TOKEN_ERROR_CODES = [
    'messaging/invalid-registration-token',
    'messaging/registration-token-not-registered',
    'messaging/invalid-argument',
];

/**
 * Returns true if the FCM response error indicates the token should be removed.
 * @param {{ code?: string }} error - response.error from sendEachForMulticast
 */
function shouldRemoveToken(error) {
    if (!error?.code) return false;
    const code = String(error.code).toLowerCase();
    return REMOVABLE_TOKEN_ERROR_CODES.some((c) => code.includes(c) || code.endsWith(c.replace('messaging/', '')));
}

/**
 * Clears invalid FCM tokens from users based on multicast response.
 * Call this after sendEachForMulticast when response.failureCount > 0.
 * Uses the DB pool; one fcm_token per user, so we set it to null for affected users.
 *
 * @param {{ fcmToken: string, userId: string }[]} tokenUserMap - Same order as tokens passed to send
 * @param {{ success: boolean, error?: { code: string } }[]} responses - response.responses from sendEachForMulticast
 */
export async function cleanupInvalidTokens(tokenUserMap, responses) {
    if (!Array.isArray(tokenUserMap) || !Array.isArray(responses) || tokenUserMap.length !== responses.length) {
        return;
    }

    const userIdsToClear = new Set();

    responses.forEach((r, i) => {
        if (!r.success && shouldRemoveToken(r.error)) {
            const entry = tokenUserMap[i];
            if (entry?.userId) {
                userIdsToClear.add(String(entry.userId));
            }
        }
    });

    await Promise.all(
        Array.from(userIdsToClear).map((userId) =>
            userQueries.updateUser(pool, userId, { fcmToken: null })
        )
    );
}
