import { Router } from 'express';
import { verifyJWT } from '../middlewares/auth.middleware.js';
import { searchRateLimiter } from '../middlewares/rateLimit.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { getAuthenticatedUserId, findOwnedProductOrThrow } from '../utils/authorization.js';
import PriceAnalyticsService from '../services/priceAnalytics.service.js';
import PricePredictionService from '../services/pricePrediction.service.js';
import AIIntelligenceService from '../services/aiIntelligence.service.js';

const router = Router();

router.use(verifyJWT);

router.get('/:productId/insights', asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { productId } = req.params;
    await findOwnedProductOrThrow(productId, userId);

    const insights = await PriceAnalyticsService.getProductInsights(productId);
    return res.status(200).json(new ApiResponse(200, insights, 'Lowest-price insights retrieved'));
}));

router.get('/:productId/history', asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { productId } = req.params;
    const range = String(req.query?.range || '30d').toLowerCase();
    await findOwnedProductOrThrow(productId, userId);

    const history = await PriceAnalyticsService.getProductHistoryView(productId, range);
    return res.status(200).json(new ApiResponse(200, history, 'Product price history retrieved'));
}));

router.get('/:productId/forecast', asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { productId } = req.params;
    await findOwnedProductOrThrow(productId, userId);

    const forecast = await PricePredictionService.getLatestForecasts(productId);
    return res.status(200).json(new ApiResponse(200, forecast, 'Price forecast retrieved'));
}));

router.get('/:productId/analysis', searchRateLimiter, asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { productId } = req.params;
    const forceRefresh = req.query?.refresh === 'true';
    await findOwnedProductOrThrow(productId, userId);

    const analysis = await AIIntelligenceService.getProductAnalysis(productId, { forceRefresh });
    return res.status(200).json(new ApiResponse(200, analysis, 'AI price analysis retrieved'));
}));

router.post('/:productId/ask', searchRateLimiter, asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { productId } = req.params;
    const { question, history } = req.body || {};

    if (!question || typeof question !== 'string' || !question.trim()) {
        throw new ApiError(400, 'Question is required');
    }

    await findOwnedProductOrThrow(productId, userId);
    const answer = await AIIntelligenceService.askAssistant({ productId, question, history });
    return res.status(200).json(new ApiResponse(200, answer, 'Assistant response generated'));
}));

export default router;
