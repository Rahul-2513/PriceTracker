import prisma from '../utils/prisma.js';
import Logger from '../utils/logger.js';
import emailService from './email.service.js';
import { ApiError } from '../utils/ApiError.js';

const logger = new Logger('NotificationService');

const PREF_KEY_BY_TYPE = {
    PRICE_DROP: 'priceDrop',
    TARGET_PRICE_REACHED: 'priceDrop',
    OUT_OF_STOCK: 'outOfStock',
    BACK_IN_STOCK: 'backInStock'
};

/**
 * Determine whether a user preference allows a notification type.
 */
const isNotificationTypeEnabled = (preferences, type) => {
    const prefKey = PREF_KEY_BY_TYPE[type];
    if (!prefKey) return true;
    const notifications = preferences?.notifications;
    if (!notifications || typeof notifications !== 'object') return true;
    return notifications[prefKey] !== false;
};

const isEmailEnabled = (preferences) => {
    const notifications = preferences?.notifications;
    if (!notifications || typeof notifications !== 'object') return true;
    return notifications.email !== false;
};

class NotificationService {
    /**
     * Create a persistent in-app notification with deduplication and optional email delivery.
     * Supports running inside an existing Prisma transaction client (`tx`).
     */
    static async createAndDispatch({
        userId,
        productId = null,
        alertId = null,
        type,
        title,
        message,
        previousPrice = null,
        currentPrice = null,
        targetPrice = null,
        productUrl = null,
        productTitle = null,
        currency = 'INR',
        dedupeKey = null,
        tx = null,
        skipEmail = false
    }) {
        const db = tx || prisma;

        // Load user email & preferences
        const user = await db.user.findUnique({
            where: { id: userId },
            select: { email: true, preferences: true }
        });

        if (!user) {
            throw new ApiError(404, 'User not found');
        }

        // Respect user notification type preference
        if (!isNotificationTypeEnabled(user.preferences, type)) {
            logger.info('Notification skipped due to user preference', { userId, type });
            return null;
        }

        // Check duplicate key proactively
        if (dedupeKey) {
            const existing = await db.notification.findUnique({ where: { dedupeKey } });
            if (existing) {
                logger.info('Duplicate notification prevented', { dedupeKey });
                return existing;
            }
        }

        const shouldAttemptEmail = !skipEmail && isEmailEnabled(user.preferences) && ['PRICE_DROP', 'TARGET_PRICE_REACHED', 'BACK_IN_STOCK'].includes(type);

        let notification;
        try {
            notification = await db.notification.create({
                data: {
                    userId,
                    productId,
                    alertId,
                    type,
                    title,
                    message,
                    previousPrice,
                    currentPrice,
                    targetPrice,
                    productUrl,
                    inAppStatus: 'SENT',
                    emailStatus: shouldAttemptEmail ? 'PENDING' : 'SKIPPED',
                    dedupeKey
                }
            });
        } catch (error) {
            // Handle concurrent unique dedupeKey violation gracefully
            if (error?.code === 'P2002' && dedupeKey) {
                logger.info('Concurrent duplicate notification prevented', { dedupeKey });
                return await db.notification.findUnique({ where: { dedupeKey } });
            }
            throw error;
        }

        // Deliver email outside transaction so SMTP latency never blocks DB locks
        if (shouldAttemptEmail && !tx) {
            await this.deliverEmailForNotification(notification, user.email, {
                productTitle,
                currency
            });
        }

        return notification;
    }

    /**
     * Send email for an already-created notification and persist exact delivery status.
     */
    static async deliverEmailForNotification(notification, recipientEmail, { productTitle, currency = 'INR' } = {}) {
        if (!notification || notification.emailStatus === 'SENT') {
            return notification;
        }

        const emailResult = await emailService.sendAlertEmail({
            to: recipientEmail,
            type: notification.type,
            title: notification.title,
            message: notification.message,
            productTitle,
            previousPrice: notification.previousPrice,
            currentPrice: notification.currentPrice,
            targetPrice: notification.targetPrice,
            productUrl: notification.productUrl,
            currency
        });

        try {
            return await prisma.notification.update({
                where: { id: notification.id },
                data: {
                    emailStatus: emailResult.status,
                    emailError: emailResult.error || null,
                    emailSentAt: emailResult.status === 'SENT' ? new Date() : null
                }
            });
        } catch (err) {
            logger.warn('Failed to update email delivery status', { notificationId: notification.id, error: err.message });
            return notification;
        }
    }

    /**
     * List notifications belonging to the authenticated user.
     */
    static async getUserNotifications(userId, { unreadOnly = false, limit = 50 } = {}) {
        const where = { userId };
        if (unreadOnly) {
            where.isRead = false;
        }

        const [notifications, unreadCount] = await Promise.all([
            prisma.notification.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                take: Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100),
                include: {
                    product: {
                        select: {
                            id: true,
                            title: true,
                            platform: true,
                            imageUrl: true,
                            url: true,
                            currentPrice: true,
                            currency: true,
                            inStock: true
                        }
                    }
                }
            }),
            prisma.notification.count({
                where: { userId, isRead: false }
            })
        ]);

        return { notifications, unreadCount };
    }

    /**
     * Mark a single notification as read (owner-only).
     */
    static async markAsRead(notificationId, userId) {
        const existing = await prisma.notification.findFirst({
            where: { id: notificationId, userId }
        });

        if (!existing) {
            throw new ApiError(404, 'Notification not found');
        }

        if (existing.isRead) return existing;

        return await prisma.notification.update({
            where: { id: notificationId },
            data: { isRead: true, readAt: new Date() }
        });
    }

    /**
     * Mark all unread notifications for the user as read.
     */
    static async markAllAsRead(userId) {
        const result = await prisma.notification.updateMany({
            where: { userId, isRead: false },
            data: { isRead: true, readAt: new Date() }
        });
        return { updatedCount: result.count };
    }

    /**
     * Delete a notification (owner-only).
     */
    static async deleteNotification(notificationId, userId) {
        const existing = await prisma.notification.findFirst({
            where: { id: notificationId, userId }
        });

        if (!existing) {
            throw new ApiError(404, 'Notification not found');
        }

        await prisma.notification.delete({
            where: { id: notificationId }
        });
    }
}

export default NotificationService;
