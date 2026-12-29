import { QUEUE_NAMES } from '../../../backend/src/queues/queueNames.js';
import { createManagedWorker } from './managedWorker.js';
import { processPriceCheckJob } from '../processors/jobProcessors.js';

export const startPriceCheckWorker = () =>
    createManagedWorker({
        queueName: QUEUE_NAMES.PRICE_CHECK,
        processor: processPriceCheckJob,
        concurrency: parseInt(process.env.PRICE_CHECK_CONCURRENCY, 10) || 2,
    });
