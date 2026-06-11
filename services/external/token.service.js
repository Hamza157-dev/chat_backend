import jwt from 'jsonwebtoken';
import pool from '../../database/pool.js';
import * as refreshTokenQueries from '../../database/queries/refresh_tokens.js';
import * as userQueries from '../../database/queries/users.js';
import { ServiceError } from '../../utils/service.error.js';

const REFRESH_TOKEN_DAYS = 30;
const ACCESS_TOKEN_EXPIRY = '15m';

 function getJwtSecret() {
    const secret = process.env.JWT_SECRET_KEY;
    if (!secret) throw new Error('JWT_SECRET_KEY is not set');
    return secret;
}

 function getRefreshSecret() {
    return process.env.JWT_REFRESH_SECRET_KEY || process.env.JWT_SECRET_KEY;
}

/** Build expiry date for refresh token (e.g. 7 days from now). */
export function refreshTokenExpiresAt() {
    const d = new Date();
    d.setDate(d.getDate() + REFRESH_TOKEN_DAYS);
    return d;
}

/** Generate access JWT (short-lived). Payload includes _id for compatibility with existing middleware. */
export function generateAccessToken(userId) {
    return jwt.sign(
        { _id: userId },
        getJwtSecret(),
        { expiresIn: ACCESS_TOKEN_EXPIRY }
    );
}

/** Generate refresh JWT (long-lived). Stored in DB and validated on refresh. */
export function generateRefreshToken(userId) {
    return jwt.sign(
        { _id: userId },
        getRefreshSecret(),
        { expiresIn: `${REFRESH_TOKEN_DAYS}d` }
    );
}

// -----------------------------------------------------------------------------
// Refresh token: validate stored refresh token → issue new access token
// -----------------------------------------------------------------------------
export async function refreshTokenService(data) {
    const refreshToken = data?.refreshToken;
    if (!refreshToken) throw new ServiceError('Refresh token is required', 400);

    try {
        const secret = getRefreshSecret();
        const decoded = jwt.verify(refreshToken, secret);

        const storedToken = await refreshTokenQueries.findValidRefreshToken(pool, refreshToken, decoded._id);
        if (!storedToken) throw new ServiceError('Invalid or revoked refresh token', 401);

        const user = await userQueries.getUserById(pool, decoded._id);
        if (!user) throw new ServiceError('User not found', 401);
        if (user.isBanned) throw new ServiceError('Your account is banned. Please contact support.', 403);

        const newAccessToken = generateAccessToken(user.id);

        // Rotate: revoke the old token and issue a new one so the session window slides forward.
        await refreshTokenQueries.revokeRefreshTokenByToken(pool, refreshToken);
        const newRefreshToken = generateRefreshToken(user.id);
        await refreshTokenQueries.createRefreshToken(pool, {
            userId: user.id,
            token: newRefreshToken,
            expiresAt: refreshTokenExpiresAt(),
        });

        return { accessToken: newAccessToken, refreshToken: newRefreshToken };
    } catch (err) {
        if (err instanceof jwt.JsonWebTokenError) throw new ServiceError('Invalid refresh token', 401);
        if (err instanceof jwt.TokenExpiredError) throw new ServiceError('Refresh token has expired', 401);
        throw err;
    }
}

// -----------------------------------------------------------------------------
// Logout: revoke the given refresh token
// -----------------------------------------------------------------------------
export async function revokeRefreshTokenService(refreshToken) {
    if (!refreshToken) throw new ServiceError('Refresh token is required', 400);

    const revoked = await refreshTokenQueries.revokeRefreshTokenByToken(pool, refreshToken);
    if (revoked === 0) {
        throw new ServiceError('Refresh token not found or already revoked', 404);
    }
    return { message: 'Token revoked successfully' };
}

// -----------------------------------------------------------------------------
// Logout all: revoke all refresh tokens for the current user
// -----------------------------------------------------------------------------
export async function revokeAllUserRefreshTokensService(userId) {
    const revokedCount = await refreshTokenQueries.revokeAllRefreshTokensForUser(pool, userId);
    return {
        message: 'All refresh tokens revoked successfully',
        revokedCount,
    };
}