import { Queue } from 'bullmq';
import { getSharedRedisConnection } from '../config/redis.js';
import { QUEUE_NAMES, DEFAULT_JOB_OPTIONS } from './queueNames.js';
import Logger from '../utils/logger.js';

const logger = new Logger('DeadLetterQueue');

let dlqInstance = null;

export const getDeadLetterQueue = () => {
    if (!dlqInstance) {
        dlqInstance = new Queue(QUEUE_NAMES.DEAD_LETTER, {
            connection: getSharedRedisConnection(),
            defaultJobOptions: {
                attempts: 1,
                removeOnComplete: { count: 1000 },
                removeOnFail: { count: 1000 },
            },
        });
    }
    return dlqInstance;
};

/**
 * Push a terminally failed job into the dead-letter queue for inspection and manual retry.
 */
export const moveToDeadLetter = async ({ sourceQueue, originalJobId, name, data, error, category, attemptsMade }) => {
    try {
        const queue = getDeadLetterQueue();
        await queue.add(
            'dead-letter',
            {
                sourceQueue,
                originalJobId,
                originalName: name,
                payload: data,
                failureCategory: category,
                errorMessage: error?.message || String(error),
                attemptsMade,
                failedAt: new Date().toISOString(),
            },
            {
                jobId: `dlq:${sourceQueue}:${originalJobId}`,
            }
        );
        logger.warn('Moved job to dead-letter queue', { sourceQueue, originalJobId, category });
    } catch (err) {
        logger.error('Failed to enqueue dead-letter job', { sourceQueue, originalJobId, error: err.message });
    }
};
