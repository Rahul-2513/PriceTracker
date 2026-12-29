import { Queue } from 'bullmq';
import { getSharedRedisConnection } from '../config/redis.js';
import { QUEUE_NAMES, DEFAULT_JOB_OPTIONS } from './queueNames.js';

let notificationQueue = null;

export const getNotificationQueue = () => {
    if (!notificationQueue) {
        notificationQueue = new Queue(QUEUE_NAMES.NOTIFICATION, {
            connection: getSharedRedisConnection(),
            defaultJobOptions: DEFAULT_JOB_OPTIONS,
        });
    }
    return notificationQueue;
};

export const enqueueNotification = async (payload) => {
    const queue = getNotificationQueue();
    const opts = payload?.dedupeKey ? { jobId: `notif:${payload.dedupeKey}` } : {};
    return await queue.add('dispatch-notification', payload, opts);
};
