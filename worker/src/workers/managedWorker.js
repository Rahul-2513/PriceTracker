import { Worker, UnrecoverableError } from 'bullmq';
import { createRedisConnection } from '../../../backend/src/config/redis.js';
import { moveToDeadLetter } from '../../../backend/src/queues/deadLetter.queue.js';
import { classifyFailure } from '../../../backend/src/utils/failureClassifier.js';
import Logger from '../../../backend/src/utils/logger.js';

/**
 * Create a standardized BullMQ Worker with failure classification,
 * permanent-error short-circuiting, dead-letter queue routing, and structured logging.
 */
export const createManagedWorker = ({ queueName, processor, concurrency = 2 }) => {
    const logger = new Logger(`Worker:${queueName}`);
    const connection = createRedisConnection(`worker:${queueName}`);

    const worker = new Worker(
        queueName,
        async (job) => {
            const startedAt = Date.now();
            logger.info('Processing job', { jobId: job.id, name: job.name, attempt: job.attemptsMade + 1 });

            try {
                const result = await processor(job);
                logger.info('Job completed', {
                    jobId: job.id,
                    name: job.name,
                    durationMs: Date.now() - startedAt,
                });
                return result;
            } catch (error) {
                const { category, retryable } = classifyFailure(error);
                logger.error('Job error', {
                    jobId: job.id,
                    name: job.name,
                    category,
                    retryable,
                    attempt: job.attemptsMade + 1,
                    error: error.message,
                });

                if (!retryable) {
                    throw new UnrecoverableError(`[${category}] ${error.message}`);
                }
                throw error;
            }
        },
        {
            connection,
            concurrency,
        }
    );

    worker.on('failed', async (job, error) => {
        if (!job) return;
        const maxAttempts = job.opts?.attempts || 1;
        const isUnrecoverable = error?.name === 'UnrecoverableError';
        const isExhausted = job.attemptsMade >= maxAttempts;

        if (isUnrecoverable || isExhausted) {
            const { category } = classifyFailure(error);
            await moveToDeadLetter({
                sourceQueue: queueName,
                originalJobId: job.id,
                name: job.name,
                data: job.data,
                error,
                category,
                attemptsMade: job.attemptsMade,
            });
        }
    });

    worker.on('error', (error) => {
        logger.error('Worker runtime error', { error: error.message });
    });

    return worker;
};
