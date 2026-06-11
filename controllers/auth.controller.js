import {
    registerUserService,
    loginUserService,
    verifyEmailService,
    resendOTPService,
    forgotPasswordService,
    resetPasswordService,
} from '../services/auth.service.js';
import { refreshTokenService ,revokeRefreshTokenService, revokeAllUserRefreshTokensService } from '../services/external/token.service.js';

export async function registerUser(req, res, next) {
    try {
        const result = await registerUserService(req.body);
        res.status(201).send(result);
    } catch (error) {
        next(error);
    }
}

export async function loginUser(req, res, next) {
    try {
        const result = await loginUserService(req.body);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function verifyEmail(req, res, next) {
    try {
        const result = await verifyEmailService(req.body);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function resendOTP(req, res, next) {
    try {
        const result = await resendOTPService(req.body);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function forgotPassword(req, res, next) {
    try {
        const result = await forgotPasswordService(req.body);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function resetPassword(req, res, next) {
    try {
        const result = await resetPasswordService(req.body);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function refreshToken(req, res, next) {
    try {
        const result = await refreshTokenService(req.body);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function logout(req, res, next) {
    try {
        const result = await revokeRefreshTokenService(req.body.refreshToken);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function logoutAll(req, res, next) {
    try {
        const result = await revokeAllUserRefreshTokensService(req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}
