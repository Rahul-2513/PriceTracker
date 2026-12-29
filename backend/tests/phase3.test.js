import test from 'node:test';
import assert from 'node:assert/strict';
import { computePriceStatistics, buildObservationKey, recordPriceObservation } from '../src/services/priceAnalytics.service.js';
import {
    generateForecastsFromHistory,
    backtestModel,
    movingAverageForecast,
    exponentialSmoothingForecast,
    linearRegressionForecast,
} from '../src/services/pricePrediction.service.js';
import {
    buildStatisticalRecommendation,
    buildGroundedAssistantAnswer,
    aiRecommendationSchema,
} from '../src/services/aiIntelligence.service.js';
import { normalizeProductAttributes, evaluateProductMatch } from '../src/utils/productNormalizer.js';
import { classifyProductCategory, resolveProductCategory, PRODUCT_CATEGORIES } from '../src/utils/productCategory.js';

// === FEATURE 3: Lowest-Price & Historical Analytics ===
test('computePriceStatistics calculates lows, highs, averages, and volatility from real history', () => {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const history = [
        { price: 50000, scrapedAt: new Date(now - 20 * day) },
        { price: 48000, scrapedAt: new Date(now - 10 * day) },
        { price: 45000, scrapedAt: new Date(now - 3 * day) },
    ];
    const stats = computePriceStatistics(history, 45000, now);
    assert.equal(stats.dataPoints, 3);
    assert.equal(stats.allTimeLow, 45000);
    assert.equal(stats.allTimeHigh, 50000);
    assert.equal(stats.low7d, 45000);
    assert.equal(stats.low30d, 45000);
    assert.equal(stats.isAtAllTimeLow, true);
    assert.ok(stats.percentFromAverage < 0);
});

// === FEATURE 2: Time-Series Price Forecasting & Backtesting ===
test('forecasting refuses insufficient history and produces bounded 7/14/30d estimates with backtest metrics', () => {
    const sparse = generateForecastsFromHistory([{ price: 100 }, { price: 105 }]);
    assert.equal(sparse.sufficientData, false);
    assert.equal(sparse.forecasts.length, 0);

    const series = [100, 98, 97, 95, 94, 92, 91, 90].map((price, idx) => ({
        price,
        scrapedAt: new Date(Date.now() - (8 - idx) * 86400000),
    }));
    const result = generateForecastsFromHistory(series);
    assert.equal(result.sufficientData, true);
    assert.equal(result.forecasts.length, 3);
    assert.deepEqual(result.forecasts.map((f) => f.horizonDays), [7, 14, 30]);
    for (const f of result.forecasts) {
        assert.ok(f.lowerBound <= f.predictedPrice && f.predictedPrice <= f.upperBound);
    }
    assert.ok(result.metrics.mae !== null && result.metrics.rmse !== null);
    assert.ok(backtestModel([100, 98, 96, 94, 92], (a) => movingAverageForecast(a, 2)).mae >= 0);
    assert.ok(exponentialSmoothingForecast([100, 90, 80]) > 0);
    assert.ok(linearRegressionForecast([100, 95, 90], 2) > 0);
});

// === FEATURE 1: AI Recommendation Validation & Insufficient Data ===
test('AI recommendation returns INSUFFICIENT_DATA when too few observations exist and validates schema', () => {
    const stats = computePriceStatistics([{ price: 1000, scrapedAt: new Date() }], 1000);
    const rec = buildStatisticalRecommendation(stats, { title: 'Test', currency: 'INR' });
    assert.equal(rec.recommendation, 'INSUFFICIENT_DATA');

    const valid = aiRecommendationSchema.safeParse({
        recommendation: 'BUY_NOW',
        confidence: 'MEDIUM',
        summary: 'Current price is well below average.',
        supportingEvidence: ['Current price is ₹45,000.'],
        risksAndLimitations: ['Only 8 observations available.'],
        suggestedTargetPrice: 44000,
    });
    assert.equal(valid.success, true);

    const invalid = aiRecommendationSchema.safeParse({ recommendation: 'MAYBE_LATER' });
    assert.equal(invalid.success, false);
});

// === FEATURE 4: Advanced Variant-Aware Product Matching ===
test('product matcher distinguishes exact match vs incompatible variant (256GB White vs 128GB Black)', () => {
    const src = { title: 'Apple iPhone 17e (White, 256 GB)', platform: 'Flipkart' };
    const exactCand = { title: 'Apple iPhone 17e 256GB White', platform: 'Amazon' };
    const wrongVariant = { title: 'Apple iPhone 17e (Black, 128 GB)', platform: 'Amazon' };

    const attr = normalizeProductAttributes(src.title);
    assert.equal(attr.brand, 'apple');
    assert.equal(attr.storage, '256gb');
    assert.equal(attr.color, 'white');
    assert.equal(attr.modelNumber, 'iphone 17e');

    const exact = evaluateProductMatch(src, exactCand, { imageSimilarity: 90 });
    assert.equal(exact.classification, 'EXACT_MATCH');
    assert.equal(exact.conflicts.length, 0);

    const incompatible = evaluateProductMatch(src, wrongVariant, { imageSimilarity: 85 });
    assert.equal(incompatible.classification, 'INCOMPATIBLE_VARIANT');
    assert.ok(incompatible.conflicts.some((c) => c.startsWith('storage:')));
    assert.ok(incompatible.conflicts.some((c) => c.startsWith('color:')));
});

// === Phase 3 Improvement: AI Shopping Assistant (0, 1, and sufficient observations) ===
test('AI shopping assistant answers meaningfully with 1 observation and refuses to fabricate 30-day-ago prices', () => {
    const now = Date.now();
    const product = {
        id: 'p1',
        title: 'MTR Mix',
        platform: 'Flipkart',
        currency: 'INR',
        currentPrice: 179,
        inStock: true,
        metadata: { availabilityStatus: 'IN_STOCK' },
        lastChecked: new Date(now),
    };
    const history = [{ price: 179, scrapedAt: new Date(now) }];
    const stats = computePriceStatistics(history, 179, now);

    const buyReply = buildGroundedAssistantAnswer({
        product,
        stats,
        priceHistory: history,
        question: 'Should I buy this product?',
        now,
    });
    assert.match(buyReply, /₹179/);
    assert.match(buyReply, /only one recorded observation/i);

    const pastReply = buildGroundedAssistantAnswer({
        product,
        stats,
        priceHistory: history,
        question: 'What was its price 30 days ago?',
        now,
    });
    assert.match(pastReply, /don't have a recorded observation from 30 day/i);

    const stockReply = buildGroundedAssistantAnswer({
        product,
        stats,
        priceHistory: history,
        question: 'Is it in stock?',
        now,
    });
    assert.match(stockReply, /In stock/i);
});

test('AI shopping assistant handles 0 observations without crashing or fabricating prices', () => {
    const product = {
        id: 'p0',
        title: 'Unknown Item',
        platform: 'Amazon',
        currency: 'INR',
        currentPrice: null,
        inStock: false,
        metadata: { availabilityStatus: 'OUT_OF_STOCK' },
    };
    const stats = computePriceStatistics([], null);

    const reply = buildGroundedAssistantAnswer({
        product,
        stats,
        priceHistory: [],
        question: 'Should I buy this product?',
    });
    assert.match(reply, /don't have a valid price/i);

    const lowReply = buildGroundedAssistantAnswer({
        product,
        stats,
        priceHistory: [],
        question: 'What is the lowest price?',
    });
    assert.match(lowReply, /don't have any verified price observations/i);
});

test('AI shopping assistant uses real 30-day history when sufficient observations exist', () => {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const product = {
        id: 'p30',
        title: 'Phone X',
        platform: 'Flipkart',
        currency: 'INR',
        currentPrice: 25000,
        inStock: true,
        metadata: { availabilityStatus: 'IN_STOCK' },
    };
    const history = [
        { price: 30000, scrapedAt: new Date(now - 30 * day) },
        { price: 28000, scrapedAt: new Date(now - 15 * day) },
        { price: 25000, scrapedAt: new Date(now - 1 * day) },
    ];
    const stats = computePriceStatistics(history, 25000, now);

    const pastReply = buildGroundedAssistantAnswer({
        product,
        stats,
        priceHistory: history,
        question: 'What was its price 30 days ago?',
        now,
    });
    assert.match(pastReply, /30,000/);

    const lowReply = buildGroundedAssistantAnswer({
        product,
        stats,
        priceHistory: history,
        question: 'What is the lowest recorded price?',
        now,
    });
    assert.match(lowReply, /25,000/);
});

// === Phase 3 Improvement: Observation Deduplication & Invalid Price Guard ===
test('buildObservationKey deduplicates unchanged daily checks and captures price changes', async () => {
    const t1 = new Date('2026-12-29T08:00:00.000Z');
    const t2 = new Date('2026-12-29T18:00:00.000Z');
    const k1 = buildObservationKey({ productId: 'prod1', price: 179, priceChanged: false, timestamp: t1 });
    const k2 = buildObservationKey({ productId: 'prod1', price: 179, priceChanged: false, timestamp: t2 });
    assert.equal(k1, k2);

    const chg1 = buildObservationKey({ productId: 'prod1', price: 169, priceChanged: true, timestamp: t1 });
    const chg2 = buildObservationKey({ productId: 'prod1', price: 169, priceChanged: true, timestamp: t2 });
    assert.notEqual(chg1, chg2);

    const invalid = await recordPriceObservation({
        product: { id: 'prod1', currency: 'INR', platform: 'Flipkart' },
        price: null,
    });
    assert.equal(invalid, null);

    const zero = await recordPriceObservation({
        product: { id: 'prod1', currency: 'INR', platform: 'Flipkart' },
        price: 0,
    });
    assert.equal(zero, null);
});

// === Product Categories auto-assignment & manual override ===
test('classifyProductCategory assigns expected categories and honors manual override', () => {
    assert.equal(PRODUCT_CATEGORIES.length, 8);
    assert.equal(classifyProductCategory({ title: 'Nothing Phone (4b) (White, 128 GB)' }), 'Mobiles & Smartphones');
    assert.equal(classifyProductCategory({ title: 'Apple iPhone 17e (White, 256 GB)' }), 'Mobiles & Smartphones');
    assert.equal(classifyProductCategory({ title: 'Cetaphil Gentle Skin Cleanser Face Wash 250ml' }), 'Beauty & Personal Care');
    assert.equal(classifyProductCategory({ title: 'HP Pavilion 15 Laptop 16GB RAM 512GB SSD' }), 'Computers & Laptops');
    assert.equal(classifyProductCategory({ title: 'Mystery Unlisted Widget XYZ' }), 'General');

    // Manual override beats auto-classification (even when explicitly set to General)
    assert.equal(
        resolveProductCategory({
            title: 'Apple iPhone 17e',
            metadata: { category: 'Electronics & Gadgets', categoryManual: true },
        }),
        'Electronics & Gadgets'
    );
    assert.equal(
        resolveProductCategory({
            title: 'Apple iPhone 17e',
            metadata: { category: 'General', categoryManual: true },
        }),
        'General'
    );
    // Non-manual legacy "General" still gets auto-classified
    assert.equal(
        resolveProductCategory({
            title: 'Apple iPhone 17e',
            metadata: { category: 'General' },
        }),
        'Mobiles & Smartphones'
    );
});
