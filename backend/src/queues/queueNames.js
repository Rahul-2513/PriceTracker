export const QUEUE_NAMES = {
    PRICE_CHECK: 'price-check-queue',
    SCRAPING: 'scraping-queue',
    NOTIFICATION: 'notification-queue',
    EMAIL: 'email-queue',
    DEAD_LETTER: 'dead-letter-queue',
};

export const DEFAULT_JOB_OPTIONS = {
    attempts: parseInt(process.env.JOB_MAX_ATTEMPTS, 10) || 3,
    backoff: {
        type: 'exponential',
        delay: parseInt(process.env.JOB_BACKOFF_MS, 10) || 3000,
    },
    removeOnComplete: {
        age: 24 * 3600,
        count: 500,
    },
    removeOnFail: {
        age: 7 * 24 * 3600,
        count: 1000,
    },
};
