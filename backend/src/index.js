import "dotenv/config";
import app from "./app.js";
import Logger from "./utils/logger.js";
import { registerDistributedPriceScheduler } from "./queues/priceCheck.queue.js";
import { closeAllRedisConnections } from "./config/redis.js";

const logger = new Logger('Server');
const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, async () => {
  logger.info(`Server is running on http://localhost:${PORT}`);
  console.log(`Server is running on http://localhost:${PORT}`);

  // Register distributed BullMQ Job Scheduler in Redis (idempotent across multiple API instances)
  if (process.env.ENABLE_SCHEDULER !== 'false') {
    try {
      const result = await registerDistributedPriceScheduler();
      logger.info('Distributed BullMQ price scheduler registered', result);
    } catch (error) {
      logger.error('Failed to register distributed scheduler (check Redis)', { error: error.message });
    }
  } else {
    logger.info('Scheduler disabled via ENABLE_SCHEDULER environment variable');
  }
});

// Graceful shutdown
const shutdown = async (signal) => {
  logger.info(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await closeAllRedisConnections();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
