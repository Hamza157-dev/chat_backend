import pool from '../database/pool.js';
import * as userQueries from '../database/queries/users.js';
import * as refreshTokenQueries from '../database/queries/refresh_tokens.js';
import { validateRegister, validateLogin, validateResetPassword } from '../validators/auth.validator.js';
import bcrypt from 'bcrypt';
import { authResponse, authResponseNoTokens } from '../utils/responses/auth.response.js';
import { ServiceError } from '../utils/service.error.js';
import { generateAndSendOTP, verifyOTP } from './external/otp.service.js';
import { generateAccessToken, generateRefreshToken, refreshTokenExpiresAt } from './external/token.service.js';
import logger from '../config/logger.js';


// -----------------------------------------------------------------------------
// Register: validate → check duplicate email → hash password → insert user → send OTP
// -----------------------------------------------------------------------------
export async function registerUserService(data) {
    const { error } = validateRegister(data);
    if (error) throw new ServiceError(error, 400);

    const email = data.email.toLowerCase().trim();
    const existingUser = await userQueries.getUserByEmail(pool, email);
    if (existingUser) throw new ServiceError('User already exists', 400);

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(data.password, salt);

    const newUser = await userQueries.createUser(pool, {
        username: (data.username || data.name || '').trim(),
        email,
        passwordHash: hashedPassword,
        phone: data.phone?.trim() || null,
        role: 'USER',
    });

    try {
        await generateAndSendOTP(email, 'email_verification');
    } catch (otpError) {
        logger.error('[Registration] Failed to send OTP:', otpError.message);
    }

    return {
        user: authResponseNoTokens(newUser, 'Registration successful. Please verify your email with the OTP code sent to your inbox.'),
        message: 'Registration successful. Please verify your email with the OTP code sent to your inbox.',
        requiresVerification: true,
    };
}

// -----------------------------------------------------------------------------
// Login: validate → find user by email → compare password → check verified/banned → issue tokens
// -----------------------------------------------------------------------------
export async function loginUserService(data) {
    const { error } = validateLogin(data);
    if (error) throw new ServiceError(error, 400);

    const email = data.email.toLowerCase().trim();
    const user = await userQueries.getUserByEmail(pool, email);
    if (!user) throw new ServiceError('Invalid email or password', 401);

    const validPassword = await bcrypt.compare(data.password, user.passwordHash);
    if (!validPassword) throw new ServiceError('Invalid email or password', 401);

    if (!user.verified) {
        throw new ServiceError('Please verify your email address before logging in. Check your inbox for the OTP code.', 403);
    }
    if (user.isBanned) {
        throw new ServiceError('Your account is banned. Please contact support.', 403);
    }

    const accessToken = generateAccessToken(user.id);
    const refreshToken = generateRefreshToken(user.id);
    const expiresAt = refreshTokenExpiresAt();

    await refreshTokenQueries.createRefreshToken(pool, {
        userId: user.id,
        token: refreshToken,
        expiresAt,
    });

    return authResponse(user, 'User logged in successfully', { accessToken, refreshToken });
}

// -----------------------------------------------------------------------------
// Verify email: verify OTP → set user verified + verified_at
// -----------------------------------------------------------------------------
export async function verifyEmailService(data) {
    const email = data.email?.toLowerCase().trim();
    if (!email) throw new ServiceError('Email is required', 400);
    if (!data.code) throw new ServiceError('OTP code is required', 400);

    await verifyOTP(email, data.code, 'email_verification');

    const user = await userQueries.getUserByEmail(pool, email);
    if (!user) throw new ServiceError('User not found', 404);

    await userQueries.updateUser(pool, user.id, {
        verified: true,
        verified_at: new Date(),
    });
    const updatedUser = await userQueries.getUserById(pool, user.id);
    const accessToken = generateAccessToken(updatedUser.id);
    const refreshToken = generateRefreshToken(updatedUser.id);
    await refreshTokenQueries.createRefreshToken(pool, {
        userId: updatedUser.id,
        token: refreshToken,
        expiresAt: refreshTokenExpiresAt(),
    });
    return authResponse(updatedUser, 'Email verified successfully', {
        accessToken,
        refreshToken,
    });
}

export async function resendOTPService(data) {
    const email = data?.email?.toLowerCase().trim();
    if (!email) throw new ServiceError('Email is required', 400);
    await generateAndSendOTP(email, 'email_verification');
    return { message: 'OTP has been resent to your email' };
}

// -----------------------------------------------------------------------------
// Forgot password: send OTP only
// -----------------------------------------------------------------------------
export async function forgotPasswordService(data) {
    const email = data?.email?.toLowerCase().trim();
    if (!email) throw new ServiceError('Email is required', 400);
    await generateAndSendOTP(email, 'password_reset');
    return { message: 'OTP has been sent to your email' };
}

// -----------------------------------------------------------------------------
// Reset password: verify OTP → update password → revoke all refresh tokens for user
// -----------------------------------------------------------------------------
export async function resetPasswordService(data) {
    const { error } = validateResetPassword(data);
    if (error) throw new ServiceError(error, 400);

    const email = data.email.toLowerCase().trim();
    await verifyOTP(email, data.code, 'password_reset');

    const user = await userQueries.getUserByEmail(pool, email);
    if (!user) throw new ServiceError('User not found', 404);

    const hashedPassword = await bcrypt.hash(data.password, 10);
    await userQueries.updateUser(pool, user.id, { password_hash: hashedPassword });

    await refreshTokenQueries.revokeAllRefreshTokensForUser(pool, user.id);

    const updatedUser = await userQueries.getUserById(pool, user.id);
    const accessToken = generateAccessToken(updatedUser.id);
    const refreshToken = generateRefreshToken(updatedUser.id);
    await refreshTokenQueries.createRefreshToken(pool, {
        userId: updatedUser.id,
        token: refreshToken,
        expiresAt: refreshTokenExpiresAt(),
    });
    return authResponse(updatedUser, 'Password reset successfully', {
        accessToken,
        refreshToken,
    });
}


