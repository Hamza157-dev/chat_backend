import express from 'express';
import {
    registerUser,
    loginUser,
    verifyEmail,
    resendOTP,
    forgotPassword,
    resetPassword,
    refreshToken,
    logout,
    logoutAll,
} from '../controllers/auth.controller.js';
import { auth } from '../middleware/auth.js';
import { loginLimiter, registerLimiter, otpLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

router.post('/register',       registerLimiter, registerUser);
router.post('/login',          loginLimiter,    loginUser);
router.post('/verify-email',   otpLimiter,      verifyEmail);
router.post('/resend-otp',     otpLimiter,      resendOTP);
router.post('/forgot-password', otpLimiter,     forgotPassword);
router.post('/reset-password', otpLimiter,      resetPassword);
router.post('/refresh-token',  refreshToken);
router.post('/logout',         logout);
router.post('/logout-all',     auth, logoutAll);

export default router;
