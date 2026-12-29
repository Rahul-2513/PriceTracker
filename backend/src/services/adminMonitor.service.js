import prisma from '../utils/prisma.js';
import { getQueueMetrics, getDeadLetterJobs, retryDeadLetterJob } from './queueMonitor.service.js';

export const getAdminOverview = async () => {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [
        totalUsers,
        activeUsers,
        totalProducts,
        inStockProducts,
        totalAlerts,
        activeAlerts,
        notificationsSent,
        emailSent,
        emailFailed,
        pendingNotifications,
    ] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { updatedAt: { gte: thirtyDaysAgo } } }),
        prisma.product.count(),
        prisma.product.count({ where: { inStock: true } }),
        prisma.alert.count(),
        prisma.alert.count({ where: { active: true } }),
        prisma.notification.count({ where: { inAppStatus: 'SENT' } }),
        prisma.notification.count({ where: { emailStatus: 'SENT' } }),
        prisma.notification.count({ where: { emailStatus: 'FAILED' } }),
        prisma.notification.count({ where: { emailStatus: 'PENDING' } }),
    ]);

    const emailTotal = emailSent + emailFailed;
    const emailDeliveryRate = emailTotal > 0 ? Math.round((emailSent / emailTotal) * 1000) / 10 : null;

    return {
        users: { total: totalUsers, activeLast30d: activeUsers },
        products: { total: totalProducts, inStock: inStockProducts },
        alerts: { total: totalAlerts, active: activeAlerts },
        notifications: {
            inAppSent: notificationsSent,
            emailPending: pendingNotifications,
            emailSent,
            emailFailed,
            emailDeliveryRate,
        },
    };
};

export const getScraperStatsByPlatform = async () => {
    const products = await prisma.product.findMany({
        select: {
            platform: true,
            lastChecked: true,
            metadata: true,
        },
    });

    const stats = {};
    for (const p of products) {
        const key = p.platform || 'Unknown';
        if (!stats[key]) {
            stats[key] = {
                platform: key,
                totalProducts: 0,
                failedLastScrape: 0,
                lastSuccessfulCheck: null,
            };
        }
        stats[key].totalProducts++;
        const meta = (p.metadata && typeof p.metadata === 'object') ? p.metadata : {};
        if (meta.lastScrapeStatus === 'SCRAPING_FAILED') {
            stats[key].failedLastScrape++;
        } else if (p.lastChecked) {
            if (!stats[key].lastSuccessfulCheck || p.lastChecked > stats[key].lastSuccessfulCheck) {
                stats[key].lastSuccessfulCheck = p.lastChecked;
            }
        }
    }

    return Object.values(stats).map((s) => ({
        ...s,
        successRate: s.totalProducts > 0
            ? Math.round(((s.totalProducts - s.failedLastScrape) / s.totalProducts) * 1000) / 10
            : 100,
    }));
};

export const getAdminQueues = async () => await getQueueMetrics();
export const getAdminDlq = async () => await getDeadLetterJobs(50);

export const retryDlqWithAudit = async (adminUserId, jobId) => {
    const result = await retryDeadLetterJob(jobId);
    if (!result) return null;

    await prisma.adminAuditLog.create({
        data: {
            adminUserId,
            action: 'RETRY_DLQ_JOB',
            targetType: 'BULLMQ_JOB',
            targetId: jobId,
            details: { sourceQueue: result.sourceQueue, retriedJobId: result.retriedJobId },
        },
    });

    return result;
};

export const getAdminAuditLogs = async (limit = 50) => {
    return await prisma.adminAuditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200),
        include: {
            adminUser: {
                select: { id: true, email: true, username: true },
            },
        },
    });
};
