import IORedis from 'ioredis';
import Logger from '../utils/logger.js';

const logger = new Logger('RedisConfig');

let sharedConnection = null;
const activeConnections = new Set();

/**
 * Build ioredis connection options from environment variables.
 * Never logs credentials.
 */
export const getRedisConnectionOptions = () => {
    const baseOptions = {
        maxRetriesPerRequest: null, // Required by BullMQ
        enableReadyCheck: true,
        connectTimeout: parseInt(process.env.REDIS_CONNECT_TIMEOUT_MS, 10) || 10000,
        commandTimeout: parseInt(process.env.REDIS_COMMAND_TIMEOUT_MS, 10) || 10000,
        retryStrategy: (times) => Math.min(times * 200, 3000),
        lazyConnect: false,
    };

    if (process.env.REDIS_URL) {
        return { url: process.env.REDIS_URL, options: baseOptions };
    }

    return {
        url: null,
        options: {
            ...baseOptions,
            host: process.env.REDIS_HOST || '127.0.0.1',
            port: parseInt(process.env.REDIS_PORT, 10) || 6379,
            username: process.env.REDIS_USERNAME || undefined,
            password: process.env.REDIS_PASSWORD || undefined,
            db: parseInt(process.env.REDIS_DB, 10) || 0,
        }
    };
};

/**
 * Create a dedicated Redis connection (e.g., for BullMQ Workers which require blocking connections).
 */
export const createRedisConnection = (name = 'default') => {
    const { url, options } = getRedisConnectionOptions();
    const client = url ? new IORedis(url, options) : new IORedis(options);

    client.on('connect', () => {
        logger.info('Redis connected', { name });
    });

    client.on('error', (error) => {
        // Log message only; never expose REDIS_URL or passwords
        logger.error('Redis connection error', { name, error: error.message });
    });

    client.on('close', () => {
        logger.info('Redis connection closed', { name });
    });

    activeConnections.add(client);
    return client;
};

/**
 * Get a shared Redis connection for BullMQ Queue producers, health checks, and rate limiting.
 */
export const getSharedRedisConnection = () => {
    if (!sharedConnection || sharedConnection.status === 'end') {
        sharedConnection = createRedisConnection('shared');
    }
    return sharedConnection;
};

/**
 * Check Redis connectivity safely without exposing credentials.
 */
export const checkRedisHealth = async () => {
    try {
        const client = getSharedRedisConnection();
        const start = Date.now();
        const pong = await client.ping();
        return {
            status: pong === 'PONG' ? 'OK' : 'DEGRADED',
            latencyMs: Date.now() - start
        };
    } catch (error) {
        return {
            status: 'ERROR',
            error: error.message
        };
    }
};

/**
 * Gracefully close all managed Redis connections.
 */
export const closeAllRedisConnections = async () => {
    const clients = Array.from(activeConnections);
    activeConnections.clear();
    sharedConnection = null;

    await Promise.allSettled(
        clients.map(async (client) => {
            try {
                if (client.status !== 'end') {
                    await client.quit();
                }
            } catch {
                client.disconnect();
            }
        })
    );
};
