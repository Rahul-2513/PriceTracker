import { QUEUE_NAMES } from '../../../backend/src/queues/queueNames.js';
import { createManagedWorker } from './managedWorker.js';
import { processScrapingJob } from '../processors/jobProcessors.js';

export const startScrapingWorker = () =>
    createManagedWorker({
        queueName: QUEUE_NAMES.SCRAPING,
        processor: processScrapingJob,
        concurrency: parseInt(process.env.SCRAPING_CONCURRENCY, 10) || 2,
    });
