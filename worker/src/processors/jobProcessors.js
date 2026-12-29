import prisma from '../../../backend/src/utils/prisma.js';
import ScraperService from '../../../backend/src/services/scraper.service.js';
import NotificationService from '../../../backend/src/services/notification.service.js';
import { enqueuePriceCheck } from '../../../backend/src/queues/priceCheck.queue.js';
import Logger from '../../../backend/src/utils/logger.js';

const logger = new Logger('JobProcessors');

/**
 * Process recurring scheduler tick: find due products and enqueue deterministic jobs.
 * Skips products with paused/no active tracking if configured.
 * Prioritizes products with active alerts.
 */
export const processEnqueueDueProducts = async (job) => {
    const batchLimit = Math.min(Math.max(parseInt(job.data?.batchLimit, 10) || 50, 1), 500);
    const intervalMinutes = parseInt(process.env.PRICE_CHECK_INTERVAL_MINUTES, 10) || 30;
    const cutoff = new Date(Date.now() - intervalMinutes * 60 * 1000);

    const dueProducts = await prisma.product.findMany({
        where: {
            lastChecked: { lt: cutoff },
        },
        take: batchLimit,
        orderBy: { lastChecked: 'asc' },
        select: {
            id: true,
            userId: true,
            alerts: {
                where: { active: true, notified: false },
                select: { id: true },
                take: 1,
            },
        },
    });

    let enqueued = 0;
    for (const product of dueProducts) {
        const hasActiveAlert = product.alerts.length > 0;
        await enqueuePriceCheck({
            productId: product.id,
            userId: product.userId,
            hasActiveAlert,
            windowMinutes: intervalMinutes,
        });
        enqueued++;
    }

    logger.info('Enqueued due products for price check', { found: dueProducts.length, enqueued });
    return { found: dueProducts.length, enqueued };
};

/**
 * Process a single product price check job (owner-scoped & idempotent).
 */
export const processPriceCheckJob = async (job) => {
    if (job.name === 'enqueue-due-products') {
        return await processEnqueueDueProducts(job);
    }

    const { productId, userId } = job.data || {};
    if (!productId || !userId) {
        throw new Error('Product not found: missing productId or userId');
    }

    const updated = await ScraperService.updateProductPrice(productId, userId);
    return {
        productId: updated.id,
        currentPrice: updated.currentPrice,
        inStock: updated.inStock,
        availabilityStatus: updated.metadata?.availabilityStatus || 'UNKNOWN',
    };
};

/**
 * Process on-demand scraping or user/global bulk update jobs.
 */
export const processScrapingJob = async (job) => {
    if (job.name === 'bulk-update') {
        const { userId = null, limit = 50 } = job.data || {};
        return await ScraperService.bulkUpdateProducts(limit, { userId });
    }

    const { url, userId } = job.data || {};
    if (!url || !userId) {
        throw new Error('Invalid URL: missing url or userId');
    }

    const product = await ScraperService.scrapeAndSaveProduct(url, userId);
    return { productId: product.id, title: product.title };
};

/**
 * Process persistent in-app notification creation (idempotent via dedupeKey).
 */
export const processNotificationJob = async (job) => {
    const notification = await NotificationService.createAndDispatch(job.data || {});
    return { notificationId: notification?.id || null };
};

/**
 * Process alert email delivery and update delivery status in PostgreSQL.
 */
export const processEmailJob = async (job) => {
    const { notificationId, recipientEmail, productTitle, currency = 'INR' } = job.data || {};
    if (!notificationId || !recipientEmail) {
        throw new Error('Invalid email job payload');
    }

    const notification = await prisma.notification.findUnique({ where: { id: notificationId } });
    if (!notification) {
        throw new Error('Product not found: notification record missing');
    }

    if (notification.emailStatus === 'SENT') {
        return { skipped: true, reason: 'already_sent' };
    }

    const updated = await NotificationService.deliverEmailForNotification(notification, recipientEmail, {
        productTitle,
        currency,
    });

    if (updated?.emailStatus === 'FAILED') {
        throw new Error(updated.emailError || 'Email delivery failed');
    }

    return { notificationId, emailStatus: updated?.emailStatus };
};
