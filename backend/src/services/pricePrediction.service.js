import prisma from '../utils/prisma.js';

export const MIN_FORECAST_POINTS = 3;
const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Simple Moving Average forecast
 */
export const movingAverageForecast = (prices, window = 3) => {
    const w = Math.min(window, prices.length);
    const slice = prices.slice(-w);
    return slice.reduce((a, b) => a + b, 0) / slice.length;
};

/**
 * Single Exponential Smoothing (alpha between 0 and 1)
 */
export const exponentialSmoothingForecast = (prices, alpha = 0.35) => {
    let level = prices[0];
    for (let i = 1; i < prices.length; i++) {
        level = alpha * prices[i] + (1 - alpha) * level;
    }
    return level;
};

/**
 * Ordinary Least Squares Linear Regression
 */
export const linearRegressionForecast = (prices, stepsAhead = 1) => {
    const n = prices.length;
    if (n < 2) return prices[0];

    let sumX = 0;
    let sumY = 0;
    let sumXY = 0;
    let sumXX = 0;
    for (let i = 0; i < n; i++) {
        sumX += i;
        sumY += prices[i];
        sumXY += i * prices[i];
        sumXX += i * i;
    }

    const denom = n * sumXX - sumX * sumX;
    if (denom === 0) return sumY / n;

    const slope = (n * sumXY - sumX * sumY) / denom;
    const intercept = (sumY - slope * sumX) / n;
    return Math.max(0.01, intercept + slope * (n - 1 + stepsAhead));
};

/**
 * Evaluate a forecasting function using rolling one-step-ahead backtesting.
 * Returns MAE, RMSE, and MAPE (when prices > 0).
 */
export const backtestModel = (prices, predictFn) => {
    if (prices.length < 4) {
        return { mae: null, rmse: null, mape: null, backtestPoints: 0 };
    }

    const errors = [];
    const absPctErrors = [];
    const startIdx = Math.max(2, Math.floor(prices.length * 0.4));

    for (let i = startIdx; i < prices.length; i++) {
        const train = prices.slice(0, i);
        const actual = prices[i];
        const predicted = predictFn(train);
        const err = Math.abs(actual - predicted);
        errors.push(err);
        if (actual > 0) {
            absPctErrors.push((err / actual) * 100);
        }
    }

    if (errors.length === 0) {
        return { mae: null, rmse: null, mape: null, backtestPoints: 0 };
    }

    const mae = errors.reduce((a, b) => a + b, 0) / errors.length;
    const rmse = Math.sqrt(errors.reduce((a, b) => a + b * b, 0) / errors.length);
    const mape = absPctErrors.length > 0
        ? absPctErrors.reduce((a, b) => a + b, 0) / absPctErrors.length
        : null;

    return {
        mae: round2(mae),
        rmse: round2(rmse),
        mape: mape !== null ? round2(mape) : null,
        backtestPoints: errors.length,
    };
};

/**
 * Select best forecasting method based on data length and backtest MAE.
 */
export const generateForecastsFromHistory = (historyRows) => {
    const valid = (historyRows || [])
        .filter((r) => typeof r.price === 'number' && Number.isFinite(r.price) && r.price > 0)
        .map((r) => Number(r.price));

    if (valid.length < MIN_FORECAST_POINTS) {
        return {
            sufficientData: false,
            dataPointsUsed: valid.length,
            minimumRequired: MIN_FORECAST_POINTS,
            message: `Insufficient historical observations (${valid.length}/${MIN_FORECAST_POINTS}). Forecasts will be generated once more real prices are recorded.`,
            method: null,
            confidenceLevel: 'LOW',
            metrics: { mae: null, rmse: null, mape: null, backtestPoints: 0 },
            forecasts: [],
        };
    }

    const candidates = [
        { name: 'moving_average', fn: (arr) => movingAverageForecast(arr, 3) },
        { name: 'exponential_smoothing', fn: (arr) => exponentialSmoothingForecast(arr, 0.35) },
        { name: 'linear_regression', fn: (arr) => linearRegressionForecast(arr, 1) },
    ];

    let chosen = candidates[1]; // default exponential smoothing
    let bestMetrics = backtestModel(valid, chosen.fn);

    if (valid.length >= 4) {
        for (const candidate of candidates) {
            const m = backtestModel(valid, candidate.fn);
            if (m.mae !== null && (bestMetrics.mae === null || m.mae < bestMetrics.mae)) {
                chosen = candidate;
                bestMetrics = m;
            }
        }
    }

    // Confidence derived strictly from sample size and backtest error
    let confidenceLevel = 'LOW';
    if (valid.length >= 20 && bestMetrics.mape !== null && bestMetrics.mape <= 8) {
        confidenceLevel = 'HIGH';
    } else if (valid.length >= 8 && bestMetrics.mape !== null && bestMetrics.mape <= 15) {
        confidenceLevel = 'MEDIUM';
    }

    const avg = valid.reduce((a, b) => a + b, 0) / valid.length;
    const stdDev = Math.sqrt(valid.reduce((acc, p) => acc + Math.pow(p - avg, 2), 0) / valid.length);
    const baseUncertainty = Math.max(bestMetrics.rmse || 0, stdDev * 0.6, avg * 0.03);

    const lastPrice = valid[valid.length - 1];
    const horizons = [7, 14, 30];

    const forecasts = horizons.map((horizonDays) => {
        const steps = horizonDays === 7 ? 1 : horizonDays === 14 ? 2 : 4;
        let predictedPrice;
        if (chosen.name === 'linear_regression') {
            predictedPrice = linearRegressionForecast(valid, steps);
        } else {
            predictedPrice = chosen.fn(valid);
        }

        // Clamp unrealistic extreme jumps relative to observed price
        const maxSwing = lastPrice * 0.5;
        predictedPrice = Math.max(0.01, Math.min(lastPrice + maxSwing, Math.max(lastPrice - maxSwing, predictedPrice)));

        const margin = baseUncertainty * Math.sqrt(steps);
        return {
            horizonDays,
            predictedPrice: round2(predictedPrice),
            lowerBound: round2(Math.max(0.01, predictedPrice - margin)),
            upperBound: round2(predictedPrice + margin),
            method: chosen.name,
            dataPointsUsed: valid.length,
            confidenceLevel,
            mae: bestMetrics.mae,
            rmse: bestMetrics.rmse,
            mape: bestMetrics.mape,
        };
    });

    const trend =
        forecasts[0].predictedPrice < lastPrice * 0.99
            ? 'DOWNWARD'
            : forecasts[0].predictedPrice > lastPrice * 1.01
            ? 'UPWARD'
            : 'STABLE';

    return {
        sufficientData: true,
        dataPointsUsed: valid.length,
        minimumRequired: MIN_FORECAST_POINTS,
        method: chosen.name,
        confidenceLevel,
        trend,
        metrics: bestMetrics,
        forecasts,
        disclaimer: 'Forecasts are statistical estimates based on recorded price history and are not guaranteed future prices.',
    };
};

class PricePredictionService {
    /**
     * Generate and persist forecasts for a product.
     */
    static async generateAndSaveForecasts(productId) {
        const history = await prisma.priceHistory.findMany({
            where: { productId },
            orderBy: { scrapedAt: 'asc' },
            select: { price: true, scrapedAt: true },
        });

        const result = generateForecastsFromHistory(history);
        if (!result.sufficientData) {
            return result;
        }

        // Persist latest forecasts inside transaction
        await prisma.$transaction(async (tx) => {
            await tx.priceForecast.deleteMany({ where: { productId } });
            await tx.priceForecast.createMany({
                data: result.forecasts.map((f) => ({
                    productId,
                    horizonDays: f.horizonDays,
                    predictedPrice: f.predictedPrice,
                    lowerBound: f.lowerBound,
                    upperBound: f.upperBound,
                    method: f.method,
                    dataPointsUsed: f.dataPointsUsed,
                    confidenceLevel: f.confidenceLevel,
                    mae: f.mae,
                    rmse: f.rmse,
                    mape: f.mape,
                })),
            });
        });

        return result;
    }

    static async getLatestForecasts(productId) {
        return await this.generateAndSaveForecasts(productId);
    }
}

export default PricePredictionService;
