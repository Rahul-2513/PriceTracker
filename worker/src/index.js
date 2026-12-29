import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../backend/.env') });

import { startPriceCheckWorker } from './workers/priceCheck.worker.js';
import { startScrapingWorker } from './workers/scraping.worker.js';
import { startNotificationWorker } from './workers/notification.worker.js';
import { startEmailWorker } from './workers/email.worker.js';
import { registerDistributedPriceScheduler } from '../../backend/src/queues/priceCheck.queue.js';
import { closeAllRedisConnections } from '../../backend/src/config/redis.js';
import Logger from '../../backend/src/utils/logger.js';

const logger = new Logger('WorkerBootstrap');

const workers = [
    startPriceCheckWorker(),
    startScrapingWorker(),
    startNotificationWorker(),
    startEmailWorker(),
];

registerDistributedPriceScheduler()
    .then((info) => logger.info('Verified distributed price scheduler in Redis', info))
    .catch((err) => logger.error('Failed to register distributed scheduler', { error: err.message }));

logger.info('All background workers started', { count: workers.length });

const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down workers gracefully...`);
    await Promise.allSettled(workers.map((w) => w.close()));
    await closeAllRedisConnections();
    process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
