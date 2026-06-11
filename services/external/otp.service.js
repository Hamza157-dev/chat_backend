/**
 * OTP service — uses PostgreSQL via database/queries/otps.js.
 * Handles generate/send, verify, and resend with rate limiting and attempt limits.
 */
import pool from '../../database/pool.js';
import * as otpQueries from '../../database/queries/otps.js';
import { ServiceError } from '../../utils/service.error.js';
import { sendOTPEmail } from './email.service.js';
import logger from '../../config/logger.js';

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_OTP_REQUESTS = 3;
const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const MAX_VERIFY_ATTEMPTS = 5;

/** Generate a 6-digit numeric OTP string. */
function generateOTP() {
    return String(Math.floor(100000 + Math.random() * 900000));
}

/**
 * Check if email has exceeded rate limit (max N OTPs per 15 min per email/purpose).
 */
async function checkRateLimit(email, purpose) {
    const since = new Date(Date.now() - RATE_LIMIT_WINDOW_MS);
    const count = await otpQueries.countRecentOtpsByEmail(pool, email, purpose, since);
    if (count >= MAX_OTP_REQUESTS) {
        throw new ServiceError(
            'Too many OTP requests. Please wait 15 minutes before requesting a new code.',
            429
        );
    }
}

/**
 * Generate and send OTP: rate limit → invalidate old → insert new → send email.
 */
export async function generateAndSendOTP(email, purpose = 'email_verification') {
    const normalizedEmail = email.toLowerCase().trim();

    await checkRateLimit(normalizedEmail, purpose);
    await otpQueries.invalidateUnverifiedOtps(pool, normalizedEmail, purpose);

    const code = generateOTP();
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

    await otpQueries.createOtp(pool, {
        email: normalizedEmail,
        code,
        purpose,
        expiresAt,
    });

    try {
        await sendOTPEmail(normalizedEmail, code, purpose);
    } catch (emailError) {
        logger.error('[OTP] Email send failed — OTP was saved to DB but email was NOT delivered.');
        throw new ServiceError('Failed to send OTP email. Please try again later.', 502);
    }

    return {
        message: 'OTP has been sent to your email',
        code: process.env.NODE_ENV === 'development' ? code : undefined,
        expiresIn: '10 minutes',
    };
}

/**
 * Verify OTP: find valid record → check attempts → mark verified.
 * Throws ServiceError with clear message if invalid/expired/used/too many attempts.
 */
export async function verifyOTP(email, code, purpose = 'email_verification') {
    const normalizedEmail = email.toLowerCase().trim();
    const trimmedCode = String(code).trim();

    const otpRecord = await otpQueries.findValidOtp(pool, normalizedEmail, trimmedCode, purpose);

    if (!otpRecord) {
        const latest = await otpQueries.findLatestUnverifiedOtp(pool, normalizedEmail, purpose);
        if (latest && (latest.attempts || 0) >= MAX_VERIFY_ATTEMPTS) {
            throw new ServiceError(
                'Maximum verification attempts exceeded. Please request a new OTP.',
                400
            );
        }
        if (latest) {
            await otpQueries.incrementOtpAttempts(pool, latest.id);
        }
        throw new ServiceError('Invalid OTP code', 400);
    }

    if ((otpRecord.attempts || 0) >= MAX_VERIFY_ATTEMPTS) {
        throw new ServiceError(
            'Maximum verification attempts exceeded. Please request a new OTP.',
            400
        );
    }

    await otpQueries.markOtpVerified(pool, otpRecord.id);
    return true;
}

export async function resendOTP(email, purpose = 'email_verification') {
    return await generateAndSendOTP(email, purpose);
}
