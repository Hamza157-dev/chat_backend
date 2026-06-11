/**
 * Rate limiters for sensitive auth endpoints.
 * Uses express-rate-limit keyed by IP address.
 * Response format matches the app's standard { message } shape.
 */
import rateLimit from 'express-rate-limit';

const make = (windowMinutes, max, message) =>
    rateLimit({
        windowMs: windowMinutes * 60 * 1000,
        max,
        message: { message },
        standardHeaders: true,  // RateLimit-* headers (RFC 9110)
        legacyHeaders: false,   // Drop X-RateLimit-* legacy headers
    });

/** 10 attempts / 15 min — login brute-force protection. */
export const loginLimiter = make(15, 10, 'Too many login attempts. Please try again in 15 minutes.');

/** 5 attempts / 15 min — prevents automated account creation. */
export const registerLimiter = make(15, 5, 'Too many registration attempts. Please try again later.');

/** 5 attempts / 15 min — OTP request / verification / password reset. */
export const otpLimiter = make(15, 5, 'Too many requests. Please try again in 15 minutes.');
