import prisma from '../utils/prisma.js';
import { checkRedisHealth } from '../config/redis.js';
import { getPriceCheckQueue } from '../queues/priceCheck.queue.js';
import { getScrapingQueue } from '../queues/scraping.queue.js';
import { getNotificationQueue } from '../queues/notification.queue.js';
import { getEmailQueue } from '../queues/email.queue.js';
import { getDeadLetterQueue } from '../queues/deadLetter.queue.js';
import { QUEUE_NAMES } from '../queues/queueNames.js';

const getQueueInstanceByName = (name) => {
    switch (name) {
        case QUEUE_NAMES.PRICE_CHECK: return getPriceCheckQueue();
        case QUEUE_NAMES.SCRAPING: return getScrapingQueue();
        case QUEUE_NAMES.NOTIFICATION: return getNotificationQueue();
        case QUEUE_NAMES.EMAIL: return getEmailQueue();
        case QUEUE_NAMES.DEAD_LETTER: return getDeadLetterQueue();
        default: return null;
    }
};

export const getQueueMetrics = async () => {
    const queueList = [
        { name: QUEUE_NAMES.PRICE_CHECK, queue: getPriceCheckQueue() },
        { name: QUEUE_NAMES.SCRAPING, queue: getScrapingQueue() },
        { name: QUEUE_NAMES.NOTIFICATION, queue: getNotificationQueue() },
        { name: QUEUE_NAMES.EMAIL, queue: getEmailQueue() },
        { name: QUEUE_NAMES.DEAD_LETTER, queue: getDeadLetterQueue() },
    ];

    const metrics = {};
    for (const { name, queue } of queueList) {
        const counts = await queue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed');
        const schedulers = name === QUEUE_NAMES.PRICE_CHECK
            ? await queue.getJobSchedulers()
            : [];
        metrics[name] = {
            counts,
            activeSchedulers: schedulers.length,
        };
    }

    return metrics;
};

export const getDeadLetterJobs = async (limit = 50) => {
    const dlq = getDeadLetterQueue();
    const jobs = await dlq.getJobs(['waiting', 'active', 'completed', 'failed'], 0, limit - 1, false);
    return jobs.map((j) => ({
        id: j.id,
        name: j.name,
        data: j.data,
        timestamp: j.timestamp,
    }));
};

export const retryDeadLetterJob = async (dlqJobId) => {
    const dlq = getDeadLetterQueue();
    const job = await dlq.getJob(dlqJobId);
    if (!job) {
        return null;
    }

    const { sourceQueue, originalName, payload } = job.data || {};
    const targetQueue = getQueueInstanceByName(sourceQueue);
    if (!targetQueue) {
        throw new Error(`Unknown source queue: ${sourceQueue}`);
    }

    const newJob = await targetQueue.add(originalName || 'manual-retry', payload || {});
    await job.remove();
    return { retriedJobId: newJob.id, sourceQueue };
};

export const getSystemHealth = async () => {
    let dbStatus = { status: 'OK' };
    try {
        const start = Date.now();
        await prisma.$queryRaw`SELECT 1`;
        dbStatus = { status: 'OK', latencyMs: Date.now() - start };
    } catch (error) {
        dbStatus = { status: 'ERROR', error: error.message };
    }

    const redisStatus = await checkRedisHealth();

    let queuesStatus = { status: 'OK' };
    if (redisStatus.status === 'OK') {
        try {
            const metrics = await getQueueMetrics();
            queuesStatus = { status: 'OK', queues: metrics };
        } catch (error) {
            queuesStatus = { status: 'ERROR', error: error.message };
        }
    } else {
        queuesStatus = { status: 'DEGRADED', error: 'Redis unavailable' };
    }

    const overall =
        dbStatus.status === 'OK' && redisStatus.status === 'OK'
            ? 'OK'
            : 'DEGRADED';

    return {
        status: overall,
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: process.env.NODE_ENV || 'development',
        services: {
            express: { status: 'OK' },
            postgresql: dbStatus,
            redis: redisStatus,
            queues: queuesStatus,
        },
    };
};
