/**
 * OTP queries: rate limit check, invalidate old, create, verify.
 * All functions take (pool, ...args). Purpose is 'email_verification' or 'password_reset'.
 */
import { rowToCamel } from '../helpers.js';

/** Count OTPs for this email in the last N minutes (for rate limiting). */
export async function countRecentOtpsByEmail(pool, email, purpose, since) {
    const result = await pool.query(
        `SELECT COUNT(*)::int AS count FROM otps WHERE email = $1 AND purpose = $2 AND created_at >= $3`,
        [email, purpose, since]
    );
    return result.rows[0].count;
}

/** Mark existing unverified OTPs for this email/purpose as verified (invalidate). */
export async function invalidateUnverifiedOtps(pool, email, purpose) {
    await pool.query(
        `UPDATE otps SET verified = true WHERE email = $1 AND purpose = $2 AND (verified = false OR verified IS NULL)`,
        [email, purpose]
    );
}

/** Insert a new OTP record. */
export async function createOtp(pool, { email, code, purpose, expiresAt }) {
    const result = await pool.query(
        `INSERT INTO otps (email, code, purpose, expires_at) VALUES ($1, $2, $3, $4)
         RETURNING id, email, purpose, expires_at, verified, attempts, created_at`,
        [email, code, purpose, expiresAt]
    );
    return rowToCamel(result.rows[0]);
}

/**
 * Find a valid OTP: same email, code, purpose, not verified, not expired.
 * Returns null if not found.
 */
export async function findValidOtp(pool, email, code, purpose) {
    const result = await pool.query(
        `SELECT id, email, code, purpose, expires_at, verified, attempts, created_at
         FROM otps
         WHERE email = $1 AND code = $2 AND purpose = $3
           AND (verified = false OR verified IS NULL) AND expires_at > NOW()`,
        [email, code, purpose]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/** Find latest unverified OTP for email/purpose (for attempt count and increment). */
export async function findLatestUnverifiedOtp(pool, email, purpose) {
    const result = await pool.query(
        `SELECT id, email, code, purpose, expires_at, verified, attempts, created_at
         FROM otps WHERE email = $1 AND purpose = $2 AND (verified = false OR verified IS NULL)
         ORDER BY created_at DESC LIMIT 1`,
        [email, purpose]
    );
    return result.rows[0] ? rowToCamel(result.rows[0]) : null;
}

/** Increment attempts for an OTP by id. */
export async function incrementOtpAttempts(pool, otpId) {
    await pool.query(`UPDATE otps SET attempts = attempts + 1 WHERE id = $1`, [otpId]);
}

/** Mark OTP as verified and optionally bump attempts. */
export async function markOtpVerified(pool, otpId) {
    await pool.query(
        `UPDATE otps SET verified = true, attempts = COALESCE(attempts, 0) + 1 WHERE id = $1`,
        [otpId]
    );
}
