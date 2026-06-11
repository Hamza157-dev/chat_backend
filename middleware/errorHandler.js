import { ServiceError } from '../utils/service.error.js';
import logger from '../config/logger.js';

/**
 * Central error handler. Maps known errors to status codes and messages;
 * logs unexpected errors and returns a safe 500 response.
 */
export function errorHandler(err, req, res, next) {
    let status = 500;
    let message = err.message || 'Internal server error';

    if (err instanceof ServiceError) {
        status = err.statusCode;
        message = err.message;
    } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
        status = 401;
        message = err.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token';
    } else if (err.statusCode && err.statusCode >= 400 && err.statusCode < 600) {
        status = err.statusCode;
    }

    if (status >= 500) {
        logger.error(`${req.method} ${req.url} ${status} - ${err.message || err}`);
        if (process.env.NODE_ENV !== 'production' && err.stack) {
            logger.error(err.stack);
        }
    }

    res.status(status).json({ message });
}
