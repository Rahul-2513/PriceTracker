import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import ScraperService from '../services/scraper.service.js';
import ScraperFactory from '../utils/scrapers/ScraperFactory.js';
import { getAuthenticatedUserId } from '../utils/authorization.js';
import { validateMarketplaceUrl } from '../utils/urlValidator.js';

/**
 * @route POST /api/v1/scraper/scrape
 * @desc Scrape a product from URL and save it for authenticated user
 */
const scrapeProduct = asyncHandler(async (req, res) => {
    const { url } = req.body;
    const userId = getAuthenticatedUserId(req);

    if (!url) {
        throw new ApiError(400, 'Product URL is required');
    }

    const validation = await validateMarketplaceUrl(url);
    if (!validation.valid) {
        throw new ApiError(400, validation.reason || 'Unsupported or unsafe URL');
    }

    const product = await ScraperService.scrapeAndSaveProduct(url, userId);

    return res.status(201).json(
        new ApiResponse(201, product, 'Product scraped and saved successfully')
    );
});

/**
 * @route POST /api/v1/scraper/update/:productId
 * @desc Update product price by re-scraping (strictly owner-scoped)
 */
const updateProductPrice = asyncHandler(async (req, res) => {
    const { productId } = req.params;
    const userId = getAuthenticatedUserId(req);

    const product = await ScraperService.updateProductPrice(productId, userId);

    return res.status(200).json(
        new ApiResponse(200, product, 'Product price updated successfully')
    );
});

/**
 * @route POST /api/v1/scraper/bulk-update
 * @desc Bulk update products: scoped to authenticated user unless ADMIN or verified internal worker
 */
const bulkUpdateProducts = asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { limit = 50, scope = 'self' } = req.body || {};
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100);

    const workerKey = process.env.INTERNAL_WORKER_KEY;
    const isWorker = Boolean(workerKey && req.header('x-internal-worker-key') === workerKey);
    const isAdmin = req.user?.role === 'ADMIN';

    if (scope === 'global' && !isAdmin && !isWorker) {
        throw new ApiError(403, 'Forbidden: global bulk updates require administrator authorization');
    }

    const targetUserId = (scope === 'global' && (isAdmin || isWorker)) ? null : userId;
    const results = await ScraperService.bulkUpdateProducts(safeLimit, { userId: targetUserId });

    return res.status(200).json(
        new ApiResponse(200, results, 'Bulk update completed')
    );
});

/**
 * @route GET /api/v1/scraper/supported-platforms
 * @desc Get list of supported platforms
 */
const getSupportedPlatforms = asyncHandler(async (req, res) => {
    const platforms = ScraperFactory.getSupportedPlatforms();

    return res.status(200).json(
        new ApiResponse(200, { platforms }, 'Supported platforms retrieved')
    );
});

/**
 * @route POST /api/v1/scraper/scrape-multi-platform
 * @desc Scrape same product from multiple platforms (without saving)
 */
const scrapeMultiPlatform = asyncHandler(async (req, res) => {
    const { urls } = req.body;

    if (!urls || !Array.isArray(urls) || urls.length === 0) {
        throw new ApiError(400, 'URLs array is required');
    }

    const validatedUrls = [];
    for (const url of urls) {
        const validation = await validateMarketplaceUrl(url);
        if (validation.valid) {
            validatedUrls.push(url);
        }
    }

    if (validatedUrls.length === 0) {
        throw new ApiError(400, 'No valid supported marketplace URLs provided');
    }

    const products = await ScraperService.scrapeMultiplePlatforms(validatedUrls);

    return res.status(200).json(
        new ApiResponse(200, products, 'Products scraped from multiple platforms')
    );
});

/**
 * @route POST /api/v1/scraper/search-cross-platform
 * @desc Search and scrape similar products on other platforms
 */
const searchCrossPlatform = asyncHandler(async (req, res) => {
    const { url, platforms } = req.body;

    if (!url) {
        throw new ApiError(400, 'Product URL is required');
    }

    const validation = await validateMarketplaceUrl(url);
    if (!validation.valid) {
        throw new ApiError(400, validation.reason || 'Unsupported or unsafe URL');
    }

    try {
        const result = await ScraperService.searchCrossPlatform(url, platforms);

        return res.status(200).json(
            new ApiResponse(200, result, 'Cross-platform search completed successfully')
        );
    } catch (error) {
        console.error('Cross-platform search error:', error);
        throw new ApiError(500, `Failed to search across platforms: ${error.message}`);
    }
});

export {
    scrapeProduct,
    updateProductPrice,
    bulkUpdateProducts,
    getSupportedPlatforms,
    scrapeMultiPlatform,
    searchCrossPlatform
};
