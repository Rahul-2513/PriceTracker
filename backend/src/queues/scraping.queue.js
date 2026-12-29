import { Queue } from 'bullmq';
import { getSharedRedisConnection } from '../config/redis.js';
import { QUEUE_NAMES, DEFAULT_JOB_OPTIONS } from './queueNames.js';

let scrapingQueue = null;

export const getScrapingQueue = () => {
    if (!scrapingQueue) {
        scrapingQueue = new Queue(QUEUE_NAMES.SCRAPING, {
            connection: getSharedRedisConnection(),
            defaultJobOptions: DEFAULT_JOB_OPTIONS,
        });
    }
    return scrapingQueue;
};

export const enqueueProductScrape = async ({ url, userId }) => {
    const queue = getScrapingQueue();
    return await queue.add('scrape-and-save', {
        url,
        userId,
        requestedAt: new Date().toISOString(),
    });
};

export const enqueueBulkPriceUpdate = async ({ userId = null, limit = 50 }) => {
    const queue = getScrapingQueue();
    return await queue.add('bulk-update', {
        userId,
        limit,
        requestedAt: new Date().toISOString(),
    });
};
