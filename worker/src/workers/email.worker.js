import { QUEUE_NAMES } from '../../../backend/src/queues/queueNames.js';
import { createManagedWorker } from './managedWorker.js';
import { processEmailJob } from '../processors/jobProcessors.js';

export const startEmailWorker = () =>
    createManagedWorker({
        queueName: QUEUE_NAMES.EMAIL,
        processor: processEmailJob,
        concurrency: parseInt(process.env.EMAIL_CONCURRENCY, 10) || 3,
    });
