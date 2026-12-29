import { QUEUE_NAMES } from '../../../backend/src/queues/queueNames.js';
import { createManagedWorker } from './managedWorker.js';
import { processNotificationJob } from '../processors/jobProcessors.js';

export const startNotificationWorker = () =>
    createManagedWorker({
        queueName: QUEUE_NAMES.NOTIFICATION,
        processor: processNotificationJob,
        concurrency: parseInt(process.env.NOTIFICATION_CONCURRENCY, 10) || 5,
    });
