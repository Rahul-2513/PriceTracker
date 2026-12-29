import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { getSharedRedisConnection } from '../config/redis.js';

/**
 * Create a Redis-backed express-rate-limit store so limits are shared across API instances.
 * Falls back gracefully to in-memory if explicitly disabled via RATE_LIMIT_STORE=memory.
 */
const buildStore = (prefix) => {
    if (process.env.RATE_LIMIT_STORE === 'memory') {
        return undefined;
    }

    const client = getSharedRedisConnection();
    return new RedisStore({
        sendCommand: (...args) => client.call(...args),
        prefix: `rl:${prefix}:`,
    });
};

const ipKey = (req) => ipKeyGenerator(req.ip || req.socket?.remoteAddress || '127.0.0.1');
const userOrIpKey = (req) => (req.user?.id ? `user:${req.user.id}` : `ip:${ipKey(req)}`);

const createLimiter = ({ prefix, windowMs, max, keyGenerator, message }) =>
    rateLimit({
        windowMs,
        max,
        standardHeaders: true,
        legacyHeaders: false,
        passOnStoreError: true,
        store: buildStore(prefix),
        keyGenerator,
        handler: (req, res, next, options) => {
            res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
            return res.status(429).json({
                success: false,
                message: message || 'Too many requests. Please try again later.',
                retryAfterSeconds: Math.ceil(options.windowMs / 1000),
            });
        },
    });

// Unauthenticated auth routes (login, signup, password reset)
export const authRateLimiter = createLimiter({
    prefix: 'auth',
    windowMs: parseInt(process.env.RL_AUTH_WINDOW_MS, 10) || 15 * 60 * 1000,
    max: parseInt(process.env.RL_AUTH_MAX, 10) || 30,
    keyGenerator: ipKey,
    message: 'Too many authentication attempts. Please try again in a few minutes.',
});

// Authenticated scraping endpoints (user-scoped)
export const scrapeRateLimiter = createLimiter({
    prefix: 'scrape',
    windowMs: parseInt(process.env.RL_SCRAPE_WINDOW_MS, 10) || 60 * 1000,
    max: parseInt(process.env.RL_SCRAPE_MAX, 10) || 15,
    keyGenerator: userOrIpKey,
    message: 'Scraping rate limit exceeded. Please wait before submitting another URL.',
});

// Product search / matching endpoints (user-scoped)
export const searchRateLimiter = createLimiter({
    prefix: 'search',
    windowMs: parseInt(process.env.RL_SEARCH_WINDOW_MS, 10) || 60 * 1000,
    max: parseInt(process.env.RL_SEARCH_MAX, 10) || 20,
    keyGenerator: userOrIpKey,
    message: 'Search rate limit exceeded. Please try again shortly.',
});

// Bulk operations (strict limit)
export const bulkRateLimiter = createLimiter({
    prefix: 'bulk',
    windowMs: parseInt(process.env.RL_BULK_WINDOW_MS, 10) || 5 * 60 * 1000,
    max: parseInt(process.env.RL_BULK_MAX, 10) || 5,
    keyGenerator: userOrIpKey,
    message: 'Too many bulk update requests. Please wait before trying again.',
});

// Alert creation/mutation
export const alertRateLimiter = createLimiter({
    prefix: 'alert',
    windowMs: parseInt(process.env.RL_ALERT_WINDOW_MS, 10) || 60 * 1000,
    max: parseInt(process.env.RL_ALERT_MAX, 10) || 30,
    keyGenerator: userOrIpKey,
    message: 'Too many alert requests. Please try again shortly.',
});

// Notification endpoints (generous for ordinary dashboard usage)
export const notificationRateLimiter = createLimiter({
    prefix: 'notif',
    windowMs: parseInt(process.env.RL_NOTIF_WINDOW_MS, 10) || 60 * 1000,
    max: parseInt(process.env.RL_NOTIF_MAX, 10) || 60,
    keyGenerator: userOrIpKey,
    message: 'Too many notification requests. Please slow down.',
});
