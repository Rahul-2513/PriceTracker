import prisma from '../utils/prisma.js';
import Logger from '../utils/logger.js';
import NotificationService from './notification.service.js';

const logger = new Logger('PriceAnalyticsService');

const isValidPositivePrice = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

/**
 * Pure helper to calculate historical price statistics from validated observations.
 */
export const computePriceStatistics = (historyRows, currentPrice = null, now = Date.now()) => {
    const valid = (historyRows || [])
        .filter((row) => isValidPositivePrice(row.price) && row.scrapedAt)
        .map((row) => ({
            price: Number(row.price),
            scrapedAt: new Date(row.scrapedAt),
        }))
        .sort((a, b) => a.scrapedAt.getTime() - b.scrapedAt.getTime());

    const hasCurrent = isValidPositivePrice(currentPrice);
    if (valid.length === 0 && !hasCurrent) {
        return {
            dataPoints: 0,
            currentPrice: null,
            allTimeLow: null,
            allTimeLowDate: null,
            allTimeHigh: null,
            allTimeHighDate: null,
            average: null,
            low7d: null,
            low30d: null,
            low90d: null,
            volatility: null,
            volatilityPercent: null,
            percentFromAverage: null,
            percentAboveLow: null,
            recentChangePercent: null,
            isAtAllTimeLow: false,
        };
    }

    const effectivePoints = valid.length > 0 ? valid : [{ price: currentPrice, scrapedAt: new Date(now) }];
    const prices = effectivePoints.map((p) => p.price);

    let lowEntry = effectivePoints[0];
    let highEntry = effectivePoints[0];
    let sum = 0;

    for (const pt of effectivePoints) {
        sum += pt.price;
        if (pt.price < lowEntry.price) lowEntry = pt;
        if (pt.price > highEntry.price) highEntry = pt;
    }

    const average = sum / prices.length;
    const variance = prices.reduce((acc, p) => acc + Math.pow(p - average, 2), 0) / prices.length;
    const stdDev = Math.sqrt(variance);
    const volatilityPercent = average > 0 ? (stdDev / average) * 100 : 0;

    const minInWindow = (days) => {
        const cutoff = now - days * 24 * 60 * 60 * 1000;
        const inWindow = effectivePoints.filter((p) => p.scrapedAt.getTime() >= cutoff);
        if (inWindow.length === 0) return null;
        return Math.min(...inWindow.map((p) => p.price));
    };

    const refPrice = hasCurrent ? Number(currentPrice) : effectivePoints[effectivePoints.length - 1].price;
    const percentFromAverage = average > 0 ? ((refPrice - average) / average) * 100 : null;
    const percentAboveLow = lowEntry.price > 0 ? ((refPrice - lowEntry.price) / lowEntry.price) * 100 : null;

    let recentChangePercent = null;
    if (effectivePoints.length >= 2) {
        const prev = effectivePoints[effectivePoints.length - 2].price;
        const latest = effectivePoints[effectivePoints.length - 1].price;
        if (prev > 0) {
            recentChangePercent = ((latest - prev) / prev) * 100;
        }
    }

    return {
        dataPoints: valid.length,
        currentPrice: refPrice,
        allTimeLow: round2(lowEntry.price),
        allTimeLowDate: lowEntry.scrapedAt.toISOString(),
        allTimeHigh: round2(highEntry.price),
        allTimeHighDate: highEntry.scrapedAt.toISOString(),
        average: round2(average),
        low7d: minInWindow(7) !== null ? round2(minInWindow(7)) : null,
        low30d: minInWindow(30) !== null ? round2(minInWindow(30)) : null,
        low90d: minInWindow(90) !== null ? round2(minInWindow(90)) : null,
        volatility: round2(stdDev),
        volatilityPercent: round2(volatilityPercent),
        percentFromAverage: percentFromAverage !== null ? round2(percentFromAverage) : null,
        percentAboveLow: percentAboveLow !== null ? round2(percentAboveLow) : null,
        recentChangePercent: recentChangePercent !== null ? round2(recentChangePercent) : null,
        isAtAllTimeLow: refPrice <= lowEntry.price,
    };
};

const round2 = (n) => Math.round(n * 100) / 100;

export const buildObservationKey = ({ productId, price, priceChanged = false, timestamp = new Date() }) => {
    const dt = timestamp instanceof Date ? timestamp : new Date(timestamp);
    const dayKey = dt.toISOString().slice(0, 10);
    if (priceChanged) {
        const fiveMinBucket = Math.floor(dt.getTime() / (5 * 60 * 1000));
        return `obs:${productId}:chg:${price}:${fiveMinBucket}`;
    }
    return `obs:${productId}:daily:${dayKey}:${price}`;
};

/**
 * Safely persist a validated price observation with deduplication against concurrent workers.
 * Returns null if the price is invalid or a duplicate observation for the same window already exists.
 */
export const recordPriceObservation = async ({
    product,
    price,
    inStock = true,
    availabilityStatus = 'IN_STOCK',
    source = 'SCRAPER',
    priceChanged = false,
    scrapedAt = new Date(),
}) => {
    if (!product?.id || !isValidPositivePrice(price)) {
        return null;
    }

    const observationKey = buildObservationKey({
        productId: product.id,
        price: Number(price),
        priceChanged,
        timestamp: scrapedAt,
    });

    try {
        return await prisma.priceHistory.create({
            data: {
                productId: product.id,
                price: Number(price),
                currency: product.currency || 'INR',
                platform: product.platform || null,
                availabilityStatus: availabilityStatus || null,
                source,
                observationKey,
                inStock: Boolean(inStock),
                scrapedAt,
            },
        });
    } catch (error) {
        if (error?.code === 'P2002') {
            return null;
        }
        throw error;
    }
};

class PriceAnalyticsService {
    /**
     * Compute full lowest-price and historical insights for a product.
     */
    static async getProductInsights(productId) {
        const product = await prisma.product.findUnique({
            where: { id: productId },
            include: {
                priceHistory: {
                    orderBy: { scrapedAt: 'asc' },
                },
                lowEvents: {
                    orderBy: { detectedAt: 'desc' },
                    take: 10,
                },
            },
        });

        if (!product) {
            return null;
        }

        const stats = computePriceStatistics(product.priceHistory, product.currentPrice);
        const lastObservation = product.priceHistory.length > 0
            ? product.priceHistory[product.priceHistory.length - 1]
            : null;

        return {
            productId: product.id,
            title: product.title,
            platform: product.platform,
            currency: product.currency || 'INR',
            inStock: product.inStock,
            availabilityStatus: product.metadata?.availabilityStatus || (product.inStock ? 'IN_STOCK' : 'OUT_OF_STOCK'),
            lastChecked: product.lastChecked,
            lastSuccessfulObservation: lastObservation ? lastObservation.scrapedAt : null,
            stats,
            recentLowEvents: product.lowEvents,
        };
    }

    /**
     * Return filtered real observations and currency-consistent statistics for the selected range.
     */
    static async getProductHistoryView(productId, range = '30d') {
        const product = await prisma.product.findUnique({
            where: { id: productId },
            include: {
                priceHistory: {
                    orderBy: { scrapedAt: 'asc' },
                },
            },
        });

        if (!product) {
            return null;
        }

        const normalizedRange = ['7d', '30d', '90d', 'all'].includes(range) ? range : '30d';
        const daysMap = { '7d': 7, '30d': 30, '90d': 90, all: null };
        const rangeDays = daysMap[normalizedRange];
        const now = Date.now();
        const cutoff = rangeDays ? now - rangeDays * 24 * 60 * 60 * 1000 : null;

        const baseCurrency = product.currency || 'INR';
        const allValid = (product.priceHistory || []).filter(
            (row) => isValidPositivePrice(row.price) && (!row.currency || row.currency === baseCurrency)
        );
        const filtered = cutoff
            ? allValid.filter((row) => new Date(row.scrapedAt).getTime() >= cutoff)
            : allValid;

        const stats = computePriceStatistics(filtered, product.currentPrice, now);
        const firstObs = filtered[0] || null;
        const lastObs = filtered[filtered.length - 1] || null;
        const lastSuccessfulAll = allValid[allValid.length - 1] || null;

        let spanDays = 0;
        if (firstObs && lastObs) {
            spanDays = Math.max(
                1,
                Math.round((new Date(lastObs.scrapedAt).getTime() - new Date(firstObs.scrapedAt).getTime()) / (24 * 60 * 60 * 1000)) + 1
            );
        } else if (filtered.length === 1) {
            spanDays = 1;
        }

        let periodChangePercent = null;
        if (filtered.length >= 2 && filtered[0].price > 0) {
            periodChangePercent = round2(
                ((filtered[filtered.length - 1].price - filtered[0].price) / filtered[0].price) * 100
            );
        }

        return {
            productId: product.id,
            title: product.title,
            platform: product.platform,
            currency: baseCurrency,
            range: normalizedRange,
            requestedDays: rangeDays,
            totalAllTimeObservations: allValid.length,
            observations: filtered.map((row) => ({
                id: row.id,
                price: row.price,
                currency: row.currency || baseCurrency,
                platform: row.platform || product.platform,
                availabilityStatus: row.availabilityStatus || (row.inStock ? 'IN_STOCK' : 'OUT_OF_STOCK'),
                source: row.source || 'SCRAPER',
                inStock: row.inStock,
                scrapedAt: row.scrapedAt,
            })),
            stats: {
                ...stats,
                dataPoints: filtered.length,
                periodChangePercent,
            },
            coverage: {
                observationCount: filtered.length,
                spanDays,
                isPartial: rangeDays ? spanDays < rangeDays : false,
                firstObservationAt: firstObs ? firstObs.scrapedAt : null,
                lastObservationAt: lastObs ? lastObs.scrapedAt : null,
            },
            lastChecked: product.lastChecked,
            lastSuccessfulObservation: lastSuccessfulAll ? lastSuccessfulAll.scrapedAt : null,
        };
    }

    /**
     * Detect and persist a genuine new historical low event with deduplication.
     * Triggers an in-app notification (and email if enabled) without duplicates.
     */
    static async recordNewLowIfAchieved(product, newPrice) {
        if (!product || !isValidPositivePrice(newPrice)) {
            return null;
        }

        const history = await prisma.priceHistory.findMany({
            where: { productId: product.id },
            select: { price: true },
        });

        const validPrices = history.map((h) => h.price).filter(isValidPositivePrice);
        if (validPrices.length === 0) {
            return null;
        }

        const previousLow = Math.min(...validPrices);
        if (newPrice >= previousLow) {
            return null;
        }

        const dedupeKey = `low:${product.id}:${newPrice}`;
        try {
            const event = await prisma.priceLowEvent.create({
                data: {
                    productId: product.id,
                    previousLow,
                    newLow: newPrice,
                    currency: product.currency || 'INR',
                    dedupeKey,
                },
            });

            const sym = product.currency === 'USD' ? '$' : product.currency === 'EUR' ? '€' : product.currency === 'GBP' ? '£' : '₹';
            await NotificationService.createAndDispatch({
                userId: product.userId,
                productId: product.id,
                type: 'PRICE_DROP',
                title: `New all-time low: ${product.title}`,
                message: `Price dropped to ${sym}${newPrice.toLocaleString('en-IN')}, beating the previous recorded low of ${sym}${previousLow.toLocaleString('en-IN')}.`,
                previousPrice: previousLow,
                currentPrice: newPrice,
                productUrl: product.url,
                productTitle: product.title,
                currency: product.currency || 'INR',
                dedupeKey: `notif:${dedupeKey}`,
            });

            logger.info('New historical low detected', { productId: product.id, previousLow, newLow: newPrice });
            return event;
        } catch (error) {
            if (error?.code === 'P2002') {
                return null; // Already recorded
            }
            logger.error('Failed to record new low event', { productId: product.id, error: error.message });
            throw error;
        }
    }
}

export default PriceAnalyticsService;
