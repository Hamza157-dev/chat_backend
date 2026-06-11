/**
 * Centralized CORS configuration shared by Express (HTTP) and Socket.io (WS).
 *
 * Set CORS_ORIGIN in your .env:
 *   - Single origin:   CORS_ORIGIN=https://myapp.com
 *   - Multiple:        CORS_ORIGIN=https://myapp.com,https://www.myapp.com
 *   - Dev wildcard:    CORS_ORIGIN=*  (never use in production)
 */
import logger from './logger.js';

const raw = (process.env.CORS_ORIGIN || '').trim();

if (!raw) {
    logger.warn('[cors] CORS_ORIGIN is not set — cross-origin requests will be blocked. Add CORS_ORIGIN to your .env file.');
}

// Support comma-separated list of origins, or a single string (including '*').
const origin = raw
    ? raw.includes(',')
        ? raw.split(',').map((o) => o.trim()).filter(Boolean)
        : raw
    : false;

export const corsOptions = {
    origin,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    // credentials (cookies/auth headers) only works with explicit origins, not '*'
    credentials: Boolean(raw) && raw !== '*',
};
