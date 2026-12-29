import prisma from '../utils/prisma.js';
import Logger from '../utils/logger.js';
import { ApiError } from '../utils/ApiError.js';
import { findOwnedProductOrThrow } from '../utils/authorization.js';
import NotificationService from './notification.service.js';

const logger = new Logger('AlertService');

const isValidPositivePrice = (value) => (
    typeof value === 'number' && !Number.isNaN(value) && Number.isFinite(value) && value > 0
);

/**
 * Service for managing price alerts and atomic alert evaluation across the entire lifecycle.
 */
class AlertService {
    /**
     * Atomically trigger a single alert if eligible (currentPrice <= targetPrice and positive price).
     * Creates persistent in-app notification in the same transaction; sends email outside transaction.
     * Never marks alert as notified if notification creation fails.
     *
     * @returns {Promise<{ triggered: boolean, alert: Object, notification: Object|null }>}
     */
    static async evaluateAlert(alertId, { previousPrice = null, reason = 'TARGET_PRICE_REACHED', evaluationKey = null } = {}) {
        const alert = await prisma.alert.findUnique({
            where: { id: alertId },
            include: {
                product: true,
                user: { select: { id: true, email: true, preferences: true } }
            }
        });

        if (!alert || !alert.active || alert.notified) {
            return { triggered: false, alert, notification: null };
        }

        const product = alert.product;
        if (!product || !isValidPositivePrice(product.currentPrice) || !isValidPositivePrice(alert.targetPrice)) {
            return { triggered: false, alert, notification: null };
        }

        // Only evaluate target met condition: currentPrice <= targetPrice
        if (product.currentPrice > alert.targetPrice) {
            return { triggered: false, alert, notification: null };
        }

        const now = new Date();
        const dedupeKey = evaluationKey || `alert:${alert.id}:target:${alert.targetPrice}:price:${product.currentPrice}`;

        // Atomic transaction: conditional update prevents concurrent duplicate triggering
        const txResult = await prisma.$transaction(async (tx) => {
            const updatedCount = await tx.alert.updateMany({
                where: {
                    id: alert.id,
                    active: true,
                    notified: false
                },
                data: {
                    notified: true,
                    notifiedAt: now
                }
            });

            if (updatedCount.count === 0) {
                return null;
            }

            const sym = product.currency === 'USD' ? '$' : product.currency === 'EUR' ? '€' : product.currency === 'GBP' ? '£' : '₹';
            const notification = await NotificationService.createAndDispatch({
                userId: alert.userId,
                productId: product.id,
                alertId: alert.id,
                type: reason === 'PRICE_DROP' ? 'PRICE_DROP' : 'TARGET_PRICE_REACHED',
                title: `Target price reached: ${product.title}`,
                message: `Current price is ${sym}${product.currentPrice.toLocaleString('en-IN')}, meeting your target of ${sym}${alert.targetPrice.toLocaleString('en-IN')}.`,
                previousPrice: isValidPositivePrice(previousPrice) ? previousPrice : null,
                currentPrice: product.currentPrice,
                targetPrice: alert.targetPrice,
                productUrl: product.url,
                productTitle: product.title,
                currency: product.currency || 'INR',
                dedupeKey,
                tx,
                skipEmail: false
            });

            const refreshedAlert = await tx.alert.findUnique({
                where: { id: alert.id },
                include: { product: true }
            });

            return { alert: refreshedAlert, notification };
        });

        if (!txResult) {
            return { triggered: false, alert, notification: null };
        }

        // Dispatch email outside transaction so SMTP latency never blocks DB locks
        if (txResult.notification && txResult.notification.emailStatus === 'PENDING') {
            await NotificationService.deliverEmailForNotification(
                txResult.notification,
                alert.user.email,
                {
                    productTitle: product.title,
                    currency: product.currency || 'INR'
                }
            );
        }

        logger.info('Alert triggered and notification created', {
            alertId: alert.id,
            userId: alert.userId,
            productId: product.id,
            currentPrice: product.currentPrice,
            targetPrice: alert.targetPrice
        });

        return { triggered: true, alert: txResult.alert, notification: txResult.notification };
    }

    /**
     * Evaluate all eligible active un-notified alerts for a product.
     */
    static async evaluateAlertsForProduct(productId, { previousPrice = null } = {}) {
        const product = await prisma.product.findUnique({ where: { id: productId } });
        if (!product || !isValidPositivePrice(product.currentPrice)) {
            return [];
        }

        const alerts = await prisma.alert.findMany({
            where: {
                productId,
                active: true,
                notified: false,
                targetPrice: {
                    gte: product.currentPrice
                }
            }
        });

        const results = [];
        for (const alert of alerts) {
            const res = await this.evaluateAlert(alert.id, {
                previousPrice,
                reason: isValidPositivePrice(previousPrice) && product.currentPrice < previousPrice
                    ? 'PRICE_DROP'
                    : 'TARGET_PRICE_REACHED'
            });
            if (res.triggered) {
                results.push(res);
            }
        }
        return results;
    }

    /**
     * Create a new price alert (and evaluate immediately if currentPrice <= targetPrice).
     */
    static async createAlert(userId, productId, targetPrice) {
        if (!isValidPositivePrice(targetPrice)) {
            throw new ApiError(400, 'Target price must be a positive number');
        }

        // Strict ownership validation (throws 404 without leaking other users' products)
        const product = await findOwnedProductOrThrow(productId, userId);

        const existingAlert = await prisma.alert.findFirst({
            where: {
                userId,
                productId,
                active: true
            }
        });

        let alert;
        if (existingAlert) {
            alert = await prisma.alert.update({
                where: { id: existingAlert.id },
                data: {
                    targetPrice,
                    notified: false,
                    notifiedAt: null
                }
            });
        } else {
            alert = await prisma.alert.create({
                data: {
                    userId,
                    productId,
                    targetPrice
                }
            });
        }

        logger.info('Alert created/updated', { alertId: alert.id, userId, productId, targetPrice });

        // Immediately evaluate if the product has already reached the target price
        if (isValidPositivePrice(product.currentPrice) && product.currentPrice <= targetPrice) {
            const evalResult = await this.evaluateAlert(alert.id, {
                reason: 'TARGET_PRICE_REACHED',
                evaluationKey: `alert:${alert.id}:create:${targetPrice}:${product.currentPrice}`
            });
            return evalResult.alert || alert;
        }

        return alert;
    }

    /**
     * Get all alerts for the authenticated user.
     */
    static async getUserAlerts(userId, activeOnly = true) {
        const where = { userId };
        if (activeOnly) {
            where.active = true;
        }

        return await prisma.alert.findMany({
            where,
            include: {
                product: true
            },
            orderBy: { createdAt: 'desc' }
        });
    }

    /**
     * Update an alert (owner-only). Re-evaluates immediately if targetPrice changed or reactivated.
     */
    static async updateAlert(alertId, userId, updates) {
        const alert = await prisma.alert.findFirst({
            where: {
                id: alertId,
                userId
            },
            include: { product: true }
        });

        if (!alert) {
            throw new ApiError(404, 'Alert not found');
        }

        const safeData = {};
        const targetPriceChanged = updates.targetPrice !== undefined && updates.targetPrice !== alert.targetPrice;
        const reactivated = updates.active === true && alert.active === false;

        if (updates.targetPrice !== undefined) {
            if (!isValidPositivePrice(updates.targetPrice)) {
                throw new ApiError(400, 'Target price must be a positive number');
            }
            safeData.targetPrice = updates.targetPrice;
        }

        if (typeof updates.active === 'boolean') {
            safeData.active = updates.active;
        }

        // Explicitly reset notified flag when target changes or an alert is reactivated
        if (targetPriceChanged || reactivated) {
            safeData.notified = false;
            safeData.notifiedAt = null;
        }

        const updatedAlert = await prisma.alert.update({
            where: { id: alertId },
            data: safeData
        });

        logger.info('Alert updated', { alertId, userId, targetPriceChanged, reactivated });

        // Immediately evaluate if active & condition already met
        if (
            updatedAlert.active &&
            !updatedAlert.notified &&
            (targetPriceChanged || reactivated) &&
            alert.product &&
            isValidPositivePrice(alert.product.currentPrice) &&
            alert.product.currentPrice <= updatedAlert.targetPrice
        ) {
            const evalResult = await this.evaluateAlert(updatedAlert.id, {
                reason: 'TARGET_PRICE_REACHED',
                evaluationKey: `alert:${updatedAlert.id}:update:${updatedAlert.targetPrice}:${updatedAlert.updatedAt.getTime()}`
            });
            return evalResult.alert || updatedAlert;
        }

        return updatedAlert;
    }

    /**
     * Delete an alert (owner-only).
     */
    static async deleteAlert(alertId, userId) {
        const alert = await prisma.alert.findFirst({
            where: {
                id: alertId,
                userId
            }
        });

        if (!alert) {
            throw new ApiError(404, 'Alert not found');
        }

        await prisma.alert.delete({
            where: { id: alertId }
        });

        logger.info('Alert deleted', { alertId, userId });
    }

    /**
     * Deactivate an alert (owner-only).
     */
    static async deactivateAlert(alertId, userId) {
        return await this.updateAlert(alertId, userId, { active: false });
    }
}

export default AlertService;
