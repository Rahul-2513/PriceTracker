import { Queue } from 'bullmq';
import { getSharedRedisConnection } from '../config/redis.js';
import { QUEUE_NAMES, DEFAULT_JOB_OPTIONS } from './queueNames.js';

let emailQueue = null;

export const getEmailQueue = () => {
    if (!emailQueue) {
        emailQueue = new Queue(QUEUE_NAMES.EMAIL, {
            connection: getSharedRedisConnection(),
            defaultJobOptions: {
                ...DEFAULT_JOB_OPTIONS,
                attempts: parseInt(process.env.EMAIL_MAX_ATTEMPTS, 10) || 3,
            },
        });
    }
    return emailQueue;
};

export const enqueueEmail = async ({ notificationId, recipientEmail, productTitle, currency = 'INR' }) => {
    const queue = getEmailQueue();
    return await queue.add(
        'send-alert-email',
        { notificationId, recipientEmail, productTitle, currency },
        { jobId: `email:${notificationId}` }
    );
};
