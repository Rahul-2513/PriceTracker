import test from 'node:test';
import assert from 'node:assert/strict';
import { getRedisConnectionOptions, checkRedisHealth, closeAllRedisConnections } from '../src/config/redis.js';
import { classifyFailure, computeBackoffWithJitter, FailureCategory } from '../src/utils/failureClassifier.js';
import { getPriceCheckQueue, enqueuePriceCheck, registerDistributedPriceScheduler } from '../src/queues/priceCheck.queue.js';
import { moveToDeadLetter, getDeadLetterQueue } from '../src/queues/deadLetter.queue.js';
import { QUEUE_NAMES } from '../src/queues/queueNames.js';

test('Redis config supports host/port defaults and respects REDIS_URL', () => {
    const originalUrl = process.env.REDIS_URL;
    try {
        delete process.env.REDIS_URL;
        const hostCfg = getRedisConnectionOptions();
        assert.equal(hostCfg.url, null);
        assert.equal(hostCfg.options.maxRetriesPerRequest, null);

        process.env.REDIS_URL = 'redis://user:secret@localhost:6379/2';
        const urlCfg = getRedisConnectionOptions();
        assert.equal(urlCfg.url, 'redis://user:secret@localhost:6379/2');
    } finally {
        if (originalUrl === undefined) delete process.env.REDIS_URL;
        else process.env.REDIS_URL = originalUrl;
    }
});

test('Failure classifier separates retryable transient vs permanent failures', () => {
    assert.deepEqual(classifyFailure(new Error('Unsupported platform')), {
        category: FailureCategory.INVALID_URL,
        retryable: false,
    });
    assert.deepEqual(classifyFailure(new Error('Product not found')), {
        category: FailureCategory.PRODUCT_NOT_FOUND,
        retryable: false,
    });
    assert.deepEqual(classifyFailure(new Error('Bot protection detected')), {
        category: FailureCategory.CAPTCHA_OR_BLOCKED,
        retryable: false,
    });
    assert.deepEqual(classifyFailure(new Error('Navigation timeout exceeded')), {
        category: FailureCategory.MARKETPLACE_TIMEOUT,
        retryable: true,
    });
    assert.deepEqual(classifyFailure(new Error('HTTP 429 Too Many Requests')), {
        category: FailureCategory.RATE_LIMITED,
        retryable: true,
    });
    const delay1 = computeBackoffWithJitter(1, 1000, 10000);
    const delay2 = computeBackoffWithJitter(3, 1000, 10000);
    assert.ok(delay1 >= 1000 && delay1 <= 1500);
    assert.ok(delay2 >= 4000 && delay2 <= 6000);
});

test('Live Redis health, BullMQ deterministic deduplication, DLQ, and single distributed scheduler', async () => {
    const health = await checkRedisHealth();
    assert.equal(health.status, 'OK', `Redis must be reachable for live test: ${JSON.stringify(health)}`);

    const testProductId = `phase2-test-${Date.now()}`;
    const queue = getPriceCheckQueue();
    const dlq = getDeadLetterQueue();

    // 1. Enqueue twice within same window -> same deterministic jobId (deduplicated)
    const job1 = await enqueuePriceCheck({ productId: testProductId, userId: 'test-user', hasActiveAlert: true, windowMinutes: 30 });
    const job2 = await enqueuePriceCheck({ productId: testProductId, userId: 'test-user', hasActiveAlert: true, windowMinutes: 30 });
    assert.equal(job1.id, job2.id);

    // 2. Register distributed scheduler twice (simulating 2 backend instances) -> still 1 logical scheduler
    await registerDistributedPriceScheduler();
    await registerDistributedPriceScheduler();
    const schedulers = await queue.getJobSchedulers();
    const matching = schedulers.filter((s) => s.id === 'distributed-price-monitor-scheduler' || s.key === 'distributed-price-monitor-scheduler');
    assert.equal(matching.length, 1);

    // 3. Move synthetic failed job to DLQ and confirm it exists
    const fakeJobId = `fake-fail-${Date.now()}`;
    await moveToDeadLetter({
        sourceQueue: QUEUE_NAMES.PRICE_CHECK,
        originalJobId: fakeJobId,
        name: 'check-product-price',
        data: { productId: testProductId },
        error: new Error('Simulated permanent failure'),
        category: FailureCategory.INVALID_URL,
        attemptsMade: 1,
    });
    const dlqJob = await dlq.getJob(`dlq:${QUEUE_NAMES.PRICE_CHECK}:${fakeJobId}`);
    assert.ok(dlqJob);
    assert.equal(dlqJob.data.failureCategory, FailureCategory.INVALID_URL);

    // Cleanup test artifacts
    await job1.remove().catch(() => {});
    await dlqJob.remove().catch(() => {});
    await queue.close();
    await dlq.close();
    await closeAllRedisConnections();
});
