import { Queue } from 'bullmq';
import { getSharedRedisConnection } from '../config/redis.js';
import { QUEUE_NAMES, DEFAULT_JOB_OPTIONS } from './queueNames.js';

let priceCheckQueue = null;

export const getPriceCheckQueue = () => {
    if (!priceCheckQueue) {
        priceCheckQueue = new Queue(QUEUE_NAMES.PRICE_CHECK, {
            connection: getSharedRedisConnection(),
            defaultJobOptions: DEFAULT_JOB_OPTIONS,
        });
    }
    return priceCheckQueue;
};

/**
 * Enqueue a single product price check with deterministic deduplication ID.
 * Uses higher priority when the product has active alerts.
 */
export const enqueuePriceCheck = async ({ productId, userId, hasActiveAlert = false, windowMinutes = 30 }) => {
    const queue = getPriceCheckQueue();
    const bucket = Math.floor(Date.now() / (windowMinutes * 60 * 1000));
    const jobId = `price-check:${productId}:${bucket}`;

    return await queue.add(
        'check-product-price',
        { productId, userId, requestedAt: new Date().toISOString() },
        {
            jobId,
            priority: hasActiveAlert ? 1 : 5,
        }
    );
};

/**
 * Register the single distributed recurring BullMQ Job Scheduler in Redis.
 * Multiple API instances calling this share the same scheduler ID without duplicating work.
 */
export const registerDistributedPriceScheduler = async () => {
    const queue = getPriceCheckQueue();
    const intervalMs = parseInt(process.env.PRICE_SCHEDULER_INTERVAL_MS, 10) || 30 * 60 * 1000;

    await queue.upsertJobScheduler(
        'distributed-price-monitor-scheduler',
        { every: intervalMs },
        {
            name: 'enqueue-due-products',
            data: { batchLimit: parseInt(process.env.PRICE_SCHEDULER_BATCH_LIMIT, 10) || 50 },
            opts: {
                priority: 2,
                removeOnComplete: { count: 100 },
                removeOnFail: { count: 200 },
            },
        }
    );

    return { schedulerId: 'distributed-price-monitor-scheduler', intervalMs };
};
