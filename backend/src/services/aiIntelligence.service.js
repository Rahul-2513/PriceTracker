import { z } from 'zod';
import prisma from '../utils/prisma.js';
import Logger from '../utils/logger.js';
import { computePriceStatistics } from './priceAnalytics.service.js';

const logger = new Logger('AIIntelligenceService');

const MIN_RECOMMENDATION_POINTS = 2;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const GEMINI_TIMEOUT_MS = 12000;

const CURRENCY_SYMBOLS = {
    INR: '₹',
    USD: '$',
    EUR: '€',
    GBP: '£',
};

const getCurrencySymbol = (currency) => CURRENCY_SYMBOLS[String(currency || 'INR').toUpperCase()] || `${currency || 'INR'} `;

const formatMoney = (amount, currency = 'INR') => {
    if (typeof amount !== 'number' || !Number.isFinite(amount)) return 'unavailable';
    const sym = getCurrencySymbol(currency);
    const locale = String(currency || 'INR').toUpperCase() === 'INR' ? 'en-IN' : 'en-US';
    return `${sym}${amount.toLocaleString(locale)}`;
};

const sanitizeHistory = (history) => {
    if (!Array.isArray(history)) return [];
    return history
        .filter(
            (msg) =>
                msg &&
                (msg.role === 'user' || msg.role === 'assistant') &&
                typeof msg.content === 'string' &&
                msg.content.trim().length > 0
        )
        .slice(-8)
        .map((msg) => ({
            role: msg.role,
            content: msg.content.trim().slice(0, 600),
        }));
};

const getAvailabilityLabel = (product) => {
    const status = String(product?.metadata?.availabilityStatus || '').toUpperCase();
    if (status === 'OUT_OF_STOCK' || product?.inStock === false) return 'Out of stock';
    if (status === 'IN_STOCK' || product?.inStock === true) return 'In stock';
    if (status === 'PRICE_UNAVAILABLE') return 'Price unavailable';
    if (status === 'SCRAPING_FAILED') return 'Availability unconfirmed (last check failed)';
    return 'Unknown availability';
};

/**
 * Pure, grounded assistant answer builder that works meaningfully with 0, 1, or many observations.
 * Never fabricates prices, discounts, historical observations, or predictions.
 */
export const buildGroundedAssistantAnswer = ({
    product,
    stats,
    priceHistory = [],
    question,
    now = Date.now(),
}) => {
    const currency = product?.currency || 'INR';
    const title = product?.title || 'this product';
    const platform = product?.platform || 'the store';
    const q = String(question || '').toLowerCase().trim();
    const obsCount = stats?.dataPoints ?? 0;
    const validHistory = (Array.isArray(priceHistory) ? priceHistory : [])
        .filter((h) => typeof h?.price === 'number' && Number.isFinite(h.price) && h.price > 0 && h?.scrapedAt)
        .map((h) => ({ price: Number(h.price), scrapedAt: new Date(h.scrapedAt) }))
        .sort((a, b) => a.scrapedAt.getTime() - b.scrapedAt.getTime());

    const currentStr =
        stats?.currentPrice !== null && stats?.currentPrice !== undefined
            ? formatMoney(stats.currentPrice, currency)
            : 'not currently recorded';
    const availLabel = getAvailabilityLabel(product);

    // 1. Questions asking about a price N days ago / yesterday / last week / last month
    const daysAgoMatch = q.match(/(\d+)\s*days?\s*ago/);
    let requestedDays = null;
    if (daysAgoMatch) {
        requestedDays = parseInt(daysAgoMatch[1], 10);
    } else if (q.includes('yesterday')) {
        requestedDays = 1;
    } else if (q.includes('last week') || q.includes('a week ago')) {
        requestedDays = 7;
    } else if (q.includes('last month') || q.includes('a month ago')) {
        requestedDays = 30;
    }

    if (requestedDays !== null && Number.isFinite(requestedDays) && requestedDays > 0) {
        const targetMs = now - requestedDays * 24 * 60 * 60 * 1000;
        const toleranceMs = requestedDays <= 2 ? 18 * 60 * 60 * 1000 : 2.5 * 24 * 60 * 60 * 1000;
        const nearest = validHistory.reduce((best, item) => {
            const diff = Math.abs(item.scrapedAt.getTime() - targetMs);
            if (diff <= toleranceMs && (!best || diff < best.diff)) {
                return { item, diff };
            }
            return best;
        }, null);

        if (nearest) {
            return `The closest verified observation to ${requestedDays} day(s) ago was ${formatMoney(nearest.item.price, currency)} on ${nearest.item.scrapedAt.toISOString().slice(0, 10)}.`;
        }
        return `I don't have a recorded observation from ${requestedDays} day(s) ago yet.${obsCount > 0 ? ` Currently I have ${obsCount} recorded observation(s), starting from ${validHistory[0]?.scrapedAt.toISOString().slice(0, 10)}.` : ' No valid price observations have been recorded yet.'}`;
    }

    // 2. Availability / stock questions
    if (q.includes('stock') || q.includes('available') || q.includes('availability')) {
        const lastCheck = product?.lastChecked ? ` (last checked ${new Date(product.lastChecked).toISOString().slice(0, 10)})` : '';
        return `Availability status for ${title} on ${platform}: ${availLabel}${lastCheck}.${stats?.currentPrice !== null ? ` Current recorded price is ${currentStr}.` : ' No valid current price is recorded.'}`;
    }

    // 3. Lowest / highest / average price questions
    if (q.includes('lowest') || q.includes('minimum') || q.includes('cheapest') || q.includes('all-time low')) {
        if (obsCount === 0 && stats?.currentPrice === null) {
            return `I don't have any verified price observations recorded for ${title} yet.`;
        }
        if (obsCount <= 1) {
            return `The only recorded price for ${title} so far is ${currentStr}${validHistory[0] ? ` (recorded ${validHistory[0].scrapedAt.toISOString().slice(0, 10)})` : ''}. More observations are needed before I can tell if this is a historical low.`;
        }
        return `The lowest verified price recorded for ${title} is ${formatMoney(stats.allTimeLow, currency)} (recorded ${stats.allTimeLowDate?.slice(0, 10)}) across ${obsCount} observations.`;
    }

    if (q.includes('highest') || q.includes('maximum') || q.includes('max price')) {
        if (obsCount === 0 && stats?.currentPrice === null) {
            return `I don't have any verified price observations recorded for ${title} yet.`;
        }
        if (obsCount <= 1) {
            return `Only ${obsCount || 0} recorded observation exists (${currentStr}), so a historical high cannot be established yet.`;
        }
        return `The highest verified price recorded for ${title} is ${formatMoney(stats.allTimeHigh, currency)} (recorded ${stats.allTimeHighDate?.slice(0, 10)}) across ${obsCount} observations.`;
    }

    if (q.includes('average') || q.includes('avg') || q.includes('mean')) {
        if (obsCount < 2) {
            return `I only have ${obsCount} recorded observation(s) for ${title} (current: ${currentStr}), so a meaningful historical average is not available yet.`;
        }
        return `The average recorded price across ${obsCount} observations for ${title} is ${formatMoney(stats.average, currency)}. Current price is ${currentStr} (${Math.abs(stats.percentFromAverage || 0).toFixed(1)}% ${(stats.percentFromAverage || 0) >= 0 ? 'above' : 'below'} average).`;
    }

    // 4. Target price suggestion
    if (q.includes('target')) {
        if (obsCount < MIN_RECOMMENDATION_POINTS || stats?.allTimeLow === null || stats?.average === null) {
            return `The current recorded price is ${currentStr}. Because I only have ${obsCount} recorded observation(s), I cannot suggest a data-backed target price yet. Continue tracking to gather more history.`;
        }
        const target = Math.round(stats.allTimeLow * 0.6 + stats.average * 0.4);
        return `Based on ${obsCount} observation(s), a target around ${formatMoney(target, currency)} sits between the recorded low (${formatMoney(stats.allTimeLow, currency)}) and average (${formatMoney(stats.average, currency)}).`;
    }

    // 5. Price change / trend / history coverage questions
    if (q.includes('change') || q.includes('trend') || q.includes('history') || q.includes('observations') || q.includes('how many')) {
        if (obsCount === 0) {
            return `No valid historical price observations have been recorded for ${title} yet.`;
        }
        if (obsCount === 1) {
            return `There is 1 recorded price observation for ${title}: ${currentStr} on ${validHistory[0].scrapedAt.toISOString().slice(0, 10)}. At least 2 observations are needed to calculate a price change or trend.`;
        }
        const first = validHistory[0];
        const last = validHistory[validHistory.length - 1];
        const pctChange = first.price > 0 ? ((last.price - first.price) / first.price) * 100 : 0;
        return `I have ${obsCount} verified observations for ${title} from ${first.scrapedAt.toISOString().slice(0, 10)} to ${last.scrapedAt.toISOString().slice(0, 10)}. Price moved from ${formatMoney(first.price, currency)} to ${formatMoney(last.price, currency)} (${pctChange >= 0 ? '+' : ''}${pctChange.toFixed(2)}%).`;
    }

    // 6. Marketplace / product details / current price
    if (q.includes('where') || q.includes('marketplace') || q.includes('platform') || q.includes('store') || q.includes('site')) {
        return `${title} is tracked on ${platform}. Current recorded price is ${currentStr} and availability is ${availLabel.toLowerCase()}.`;
    }

    if (q.includes('current price') || q.includes('how much') || q.includes('cost') || q === 'price') {
        return `The current recorded price for ${title} on ${platform} is ${currentStr} (${availLabel.toLowerCase()}).${obsCount > 0 ? ` Based on ${obsCount} recorded observation(s).` : ' No historical observations have been saved yet.'}`;
    }

    // 7. Buy-or-wait / default conversational reply
    if (obsCount === 0) {
        return stats?.currentPrice !== null
            ? `The current recorded price for ${title} on ${platform} is ${currentStr}. I have no saved historical observations yet, so I cannot establish whether this is a good deal. I recommend continuing to track it before making a price-trend-based decision.`
            : `I don't have a valid price or historical observations recorded for ${title} on ${platform} yet (status: ${availLabel.toLowerCase()}).`;
    }

    if (obsCount === 1) {
        return `The current recorded price is ${currentStr}. I have only one recorded observation, so I cannot establish whether this is a good deal compared with its historical prices. I recommend continuing to track it before making a price-trend-based decision.`;
    }

    const rec = buildStatisticalRecommendation(stats, product);
    return `${rec.summary} Current price is ${currentStr} on ${platform} (${availLabel.toLowerCase()}), with ${obsCount} observations recorded (low: ${formatMoney(stats.allTimeLow, currency)}, average: ${formatMoney(stats.average, currency)}).`;
};

export const aiRecommendationSchema = z.object({
    recommendation: z.enum(['BUY_NOW', 'WAIT', 'PRICE_IS_REASONABLE']),
    confidence: z.enum(['LOW', 'MEDIUM', 'HIGH']),
    summary: z.string().min(5).max(500),
    supportingEvidence: z.array(z.string()).max(6),
    risksAndLimitations: z.array(z.string()).max(5),
    suggestedTargetPrice: z.number().positive().nullable().optional(),
});

/**
 * Deterministic statistical recommendation grounded strictly in real DB data.
 * Used when GEMINI_API_KEY is not configured or if Gemini returns invalid output.
 */
export const buildStatisticalRecommendation = (stats, product) => {
    if (!stats || stats.dataPoints < MIN_RECOMMENDATION_POINTS || stats.currentPrice === null) {
        return {
            recommendation: 'INSUFFICIENT_DATA',
            confidence: 'LOW',
            source: 'statistical',
            currentPrice: stats?.currentPrice ?? product?.currentPrice ?? null,
            historicalAverage: stats?.average ?? null,
            lowestRecordedPrice: stats?.allTimeLow ?? null,
            percentageFromAverage: stats?.percentFromAverage ?? null,
            summary: `Not enough historical price data yet (${stats?.dataPoints || 0}/${MIN_RECOMMENDATION_POINTS} observations). Keep tracking to unlock a buy-or-wait recommendation.`,
            supportingEvidence: [],
            risksAndLimitations: [
                'Fewer than 2 verified historical price points have been recorded.',
                'Recommendations are not guaranteed future prices.',
            ],
            suggestedTargetPrice: null,
        };
    }

    const pct = stats.percentFromAverage ?? 0;
    let recommendation = 'PRICE_IS_REASONABLE';
    if (stats.isAtAllTimeLow || pct <= -5) {
        recommendation = 'BUY_NOW';
    } else if (pct >= 7) {
        recommendation = 'WAIT';
    }

    const confidence =
        stats.dataPoints >= 20 ? 'HIGH'
            : stats.dataPoints >= 7 ? 'MEDIUM'
            : 'LOW';

    const evidence = [
        `Current price is ${product.currency || 'INR'} ${stats.currentPrice.toLocaleString('en-IN')}.`,
        `Historical average across ${stats.dataPoints} observation(s) is ${product.currency || 'INR'} ${stats.average.toLocaleString('en-IN')}.`,
        `All-time recorded low is ${product.currency || 'INR'} ${stats.allTimeLow.toLocaleString('en-IN')}.`,
    ];

    if (stats.percentFromAverage !== null) {
        evidence.push(`Current price is ${Math.abs(stats.percentFromAverage).toFixed(1)}% ${stats.percentFromAverage >= 0 ? 'above' : 'below'} the historical average.`);
    }

    const suggestedTargetPrice = stats.allTimeLow && stats.average
        ? Math.round((stats.allTimeLow * 0.6 + stats.average * 0.4) * 100) / 100
        : null;

    return {
        recommendation,
        confidence,
        source: 'statistical',
        currentPrice: stats.currentPrice,
        historicalAverage: stats.average,
        lowestRecordedPrice: stats.allTimeLow,
        percentageFromAverage: stats.percentFromAverage,
        summary:
            recommendation === 'BUY_NOW'
                ? 'Current price is at or meaningfully below the recorded historical average.'
                : recommendation === 'WAIT'
                ? 'Current price is notably above the recorded historical average. Waiting for a dip may save money.'
                : 'Current price is close to the recorded historical average.',
        supportingEvidence: evidence,
        risksAndLimitations: [
            `Analysis is based on ${stats.dataPoints} recorded observation(s).`,
            'External sales, bank offers, and coupon codes are not included.',
            'Future prices are uncertain and not guaranteed.',
        ],
        suggestedTargetPrice,
    };
};

/**
 * Call Google Gemini API with strict grounding prompt and Zod response validation.
 */
const callGeminiJson = async (prompt) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;

    const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                    temperature: 0.2,
                    responseMimeType: 'application/json',
                },
            }),
        });

        if (!response.ok) {
            throw new Error(`Gemini API HTTP ${response.status}`);
        }

        const data = await response.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) return null;

        return JSON.parse(rawText);
    } finally {
        clearTimeout(timeoutId);
    }
};

class AIIntelligenceService {
    /**
     * Get cached or fresh Buy Now / Wait recommendation strictly from real DB data.
     */
    static async getProductAnalysis(productId, { forceRefresh = false } = {}) {
        const product = await prisma.product.findUnique({
            where: { id: productId },
            include: {
                priceHistory: { orderBy: { scrapedAt: 'asc' } },
            },
        });

        if (!product) return null;

        const stats = computePriceStatistics(product.priceHistory, product.currentPrice);

        // Return cached analysis if price and history count have not changed and cache is unexpired
        if (!forceRefresh) {
            const cached = await prisma.aIAnalysisCache.findFirst({
                where: {
                    productId,
                    expiresAt: { gt: new Date() },
                    priceSnapshot: stats.currentPrice,
                    historyCount: stats.dataPoints,
                },
                orderBy: { createdAt: 'desc' },
            });
            if (cached) {
                return { ...cached.payload, cached: true };
            }
        }

        let analysis = buildStatisticalRecommendation(stats, product);

        // Enhance with Gemini only when enough real data exists AND GEMINI_API_KEY is configured
        if (stats.dataPoints >= MIN_RECOMMENDATION_POINTS && process.env.GEMINI_API_KEY) {
            try {
                const prompt = `You are a cautious price-tracking analyst. Analyze ONLY the verified JSON data below. NEVER invent prices, offers, or external facts.
Product: ${JSON.stringify({ title: product.title, platform: product.platform, currency: product.currency, inStock: product.inStock })}
Verified stats: ${JSON.stringify(stats)}
Return JSON matching exactly:
{
  "recommendation": "BUY_NOW" | "WAIT" | "PRICE_IS_REASONABLE",
  "confidence": "LOW" | "MEDIUM" | "HIGH",
  "summary": "concise grounded explanation",
  "supportingEvidence": ["bullet grounded in verified stats"],
  "risksAndLimitations": ["bullet noting limitations"],
  "suggestedTargetPrice": number or null
}`;
                const aiRaw = await callGeminiJson(prompt);
                const parsed = aiRecommendationSchema.safeParse(aiRaw);
                if (parsed.success) {
                    analysis = {
                        ...analysis,
                        ...parsed.data,
                        source: 'gemini',
                    };
                } else {
                    logger.warn('Gemini returned invalid schema; falling back to statistical analysis');
                }
            } catch (error) {
                logger.warn('Gemini request failed; falling back to statistical analysis', { error: error.message });
            }
        }

        // Persist cache entry
        await prisma.aIAnalysisCache.create({
            data: {
                productId,
                priceSnapshot: stats.currentPrice,
                historyCount: stats.dataPoints,
                recommendation: analysis.recommendation,
                confidence: analysis.confidence,
                source: analysis.source,
                payload: analysis,
                expiresAt: new Date(Date.now() + CACHE_TTL_MS),
            },
        });

        return { ...analysis, cached: false };
    }

    /**
     * Answer a user question grounded strictly in verified database product & history data.
     * Works meaningfully even with 0 or 1 recorded observation, and preserves per-product conversation context.
     */
    static async askAssistant({ productId, question, history = [] }) {
        if (!question || typeof question !== 'string' || !question.trim()) {
            throw new Error('Question is required');
        }

        const product = await prisma.product.findUnique({
            where: { id: productId },
            include: {
                priceHistory: { orderBy: { scrapedAt: 'asc' } },
            },
        });

        if (!product) return null;

        const stats = computePriceStatistics(product.priceHistory, product.currentPrice);
        const safeHistory = sanitizeHistory(history);
        const recentObservations = (product.priceHistory || []).slice(-30).map((row) => ({
            price: row.price,
            currency: row.currency || product.currency || 'INR',
            scrapedAt: row.scrapedAt,
            inStock: row.inStock,
        }));

        // Try Gemini first if configured
        if (process.env.GEMINI_API_KEY) {
            try {
                const prompt = `You are a helpful, cautious AI shopping assistant for ONE specific tracked product.
Answer the user's question concisely using ONLY the verified database snapshot below.
Rules:
- Never invent prices, dates, discounts, stores, or predictions.
- If only 0 or 1 observation exists, still answer clearly about the current price, product details, marketplace, availability, and observation count — do NOT refuse to answer. Explicitly note the lack of history when trend/deal comparisons are asked.
- If the user asks about a date/period with no recorded observation, explicitly state that you don't have a recorded observation from that time yet.
- Do not mention or reference any other product.

Product: ${JSON.stringify({
    title: product.title,
    platform: product.platform,
    brand: product.metadata?.brand || null,
    currency: product.currency || 'INR',
    currentPrice: stats.currentPrice,
    availability: getAvailabilityLabel(product),
    lastChecked: product.lastChecked,
})}
Verified Stats: ${JSON.stringify(stats)}
Recorded Observations (${recentObservations.length} shown of ${product.priceHistory.length}): ${JSON.stringify(recentObservations)}
Conversation Context (this product only): ${JSON.stringify(safeHistory)}
User Question: ${question.trim()}

Return JSON: { "answer": "string" }`;
                const aiRes = await callGeminiJson(prompt);
                if (typeof aiRes?.answer === 'string' && aiRes.answer.trim()) {
                    return {
                        answer: aiRes.answer.trim(),
                        source: 'gemini',
                        observationCount: stats.dataPoints,
                        stats,
                    };
                }
            } catch (err) {
                logger.warn('Assistant Gemini call failed; using grounded fallback', { error: err.message });
            }
        }

        const answer = buildGroundedAssistantAnswer({
            product,
            stats,
            priceHistory: product.priceHistory,
            question,
        });

        return {
            answer,
            source: 'statistical',
            observationCount: stats.dataPoints,
            stats,
        };
    }
}

export default AIIntelligenceService;
