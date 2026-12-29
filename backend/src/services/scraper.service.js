import ScraperFactory from '../utils/scrapers/ScraperFactory.js';
import AmazonSearchScraper from '../utils/scrapers/AmazonSearchScraper.js';
import FlipkartSearchScraper from '../utils/scrapers/FlipkartSearchScraper.js';
import EbaySearchScraper from '../utils/scrapers/EbaySearchScraper.js';
import pLimit from 'p-limit';
import prisma from '../utils/prisma.js';
import Logger from '../utils/logger.js';
import { findOwnedProductOrThrow } from '../utils/authorization.js';
import AlertService from './alert.service.js';
import NotificationService from './notification.service.js';
import PriceAnalyticsService, { recordPriceObservation } from './priceAnalytics.service.js';
import { classifyProductCategory } from '../utils/productCategory.js';

const logger = new Logger('ScraperService');

/**
 * Normalize legacy lowercase availability strings into canonical Phase 1 enum strings.
 */
const normalizeAvailabilityStatus = (rawStatus, hasValidPrice) => {
    const s = String(rawStatus || '').toUpperCase();
    if (s === 'OUT_OF_STOCK') return 'OUT_OF_STOCK';
    if (s === 'IN_STOCK' || s === 'AVAILABLE') return 'IN_STOCK';
    if (s === 'SCRAPING_FAILED') return 'SCRAPING_FAILED';
    if (s === 'PRICE_UNAVAILABLE') return 'PRICE_UNAVAILABLE';
    return hasValidPrice ? 'IN_STOCK' : 'UNKNOWN';
};

/**
 * Service for handling web scraping operations
 */
class ScraperService {
    /**
     * Scrape product data without saving to database
     * @param {string} url - Product URL
     * @returns {Promise<Object>} - Scraped product data
     */
    static async scrapeProductData(url) {
        try {
            logger.info('Scraping product data (without saving)', { url });
            const scrapedData = await ScraperFactory.scrapeProduct(url);
            logger.info('Product data scraped successfully');
            return scrapedData;
        } catch (error) {
            logger.error('Failed to scrape product data', { url, error: error.message });
            throw error;
        }
    }

    /**
     * Clean and extract searchable product title
     * @param {string} title - Product title
     * @returns {string} - Cleaned search query
     */
    static cleanProductTitle(title) {
        // Remove common unnecessary words and special characters
        let cleaned = title
            .toLowerCase()
            .replace(/\([^)]*\)/g, '') // Remove parentheses and content
            .replace(/\[[^\]]*\]/g, '') // Remove brackets and content
            .replace(/[,|]/g, ' ') // Replace commas and pipes with spaces
            .replace(/\s+/g, ' ') // Replace multiple spaces with single space
            .trim();

        // Take first 5-7 significant words
        const words = cleaned.split(' ').filter(w => w.length > 2);
        return words.slice(0, 7).join(' ');
    }

    /**
     * Build search URL for a specific platform
     * @param {string} platform - Platform name (Amazon, Flipkart, eBay)
     * @param {string} searchQuery - Search query
     * @returns {string} - Search URL
     */
    static buildSearchUrl(platform, searchQuery) {
        const encodedQuery = encodeURIComponent(searchQuery);
        
        switch (platform.toLowerCase()) {
            case 'amazon':
                return `https://www.amazon.in/s?k=${encodedQuery}`;
            case 'flipkart':
                return `https://www.flipkart.com/search?q=${encodedQuery}`;
            case 'ebay':
                return `https://www.ebay.com/sch/i.html?_nkw=${encodedQuery}`;
            default:
                throw new Error(`Unsupported platform for search: ${platform}`);
        }
    }

    /**
     * Get search scraper for platform
     * @param {string} platform - Platform name
     * @returns {Object} - Search scraper instance
     */
    static getSearchScraper(platform) {
        switch (platform.toLowerCase()) {
            case 'amazon':
                return new AmazonSearchScraper();
            case 'flipkart':
                return new FlipkartSearchScraper();
            case 'ebay':
                return new EbaySearchScraper();
            default:
                throw new Error(`No search scraper for platform: ${platform}`);
        }
    }

    /**
     * Search and scrape products across multiple platforms
     * @param {string} url - Original product URL
     * @param {Array<string>} platformsToSearch - Platforms to search on (optional)
     * @param {number} limit - Maximum results per platform (default: 3)
     * @returns {Promise<Object>} - Main product and similar products from other platforms
     */
    static async searchCrossPlatform(url, platformsToSearch = null, limit = 3) {
        try {
            logger.info('Starting cross-platform search', { url });

            // Step 1: Scrape the main product
            const mainProduct = await this.scrapeProductData(url);
            const mainPlatform = ScraperFactory.detectPlatform(url);

            // Step 2: Extract and clean search query
            const searchQuery = this.cleanProductTitle(mainProduct.title);
            logger.info('Search query extracted', { searchQuery });

            // Step 3: Determine which platforms to search
            const allPlatforms = ScraperFactory.getSupportedPlatforms();
            const platformsToQuery = platformsToSearch || allPlatforms.filter(p => p.toLowerCase() !== mainPlatform.toLowerCase());

            // Step 4: Scrape search results from other platforms with concurrency limit
            const concurrencyLimit = pLimit(3); // Max 3 concurrent platform searches
            
            const searchPromises = platformsToQuery.map(platform =>
                concurrencyLimit(async () => {
                try {
                    logger.info(`Searching on ${platform}`, { searchQuery });

                    // Use the new search scrapers
                    const searchScraper = this.getSearchScraper(platform);
                    const products = await searchScraper.searchProducts(searchQuery, limit);
                    
                    const searchUrl = this.buildSearchUrl(platform, searchQuery);
                    
                    return {
                        success: true,
                        platform,
                        products,
                        searchUrl,
                        totalFound: products.length
                    };
                } catch (error) {
                    logger.error(`Failed to search ${platform}`, { error: error.message });
                    
                    // Still return search URL as fallback
                    const searchUrl = this.buildSearchUrl(platform, searchQuery);
                    return {
                        success: false,
                        platform,
                        products: [],
                        searchUrl,
                        error: error.message
                    };
                }
                })
            );

            // Wait for all searches to complete (with graceful error handling)
            const searchResults = await Promise.allSettled(searchPromises);
            const platformResults = searchResults.map(result => 
                result.status === 'fulfilled' ? result.value : {
                    success: false,
                    platform: 'Unknown',
                    products: [],
                    error: result.reason?.message || 'Unknown error'
                }
            );

            // Collect all similar products from all platforms
            const similarProducts = platformResults
                .filter(r => r.success && r.products.length > 0)
                .flatMap(r => r.products);

            const successfulSearches = platformResults.filter(r => r.success);
            const totalProductsFound = similarProducts.length;

            logger.info('Cross-platform search completed', {
                mainPlatform,
                searchedPlatforms: successfulSearches.length,
                totalProductsFound
            });

            return {
                mainProduct,
                searchQuery,
                platformResults,
                similarProducts,
                totalProductsFound,
                searchedPlatforms: platformsToQuery,
                successfulSearches: successfulSearches.length
            };

        } catch (error) {
            logger.error('Cross-platform search failed', { error: error.message, stack: error.stack });
            throw error;
        }
    }

    /**
     * Scrape and save product data
     * @param {string} url - Product URL
     * @param {string} userId - User ID
     * @returns {Promise<Object>} - Saved product data
     */
    static async scrapeAndSaveProduct(url, userId) {
        try {
            logger.info('Starting product scrape', { url, userId });

            // Check if product already exists for this user
            const existingProduct = await prisma.product.findFirst({
                where: {
                    url,
                    userId
                }
            });

            if (existingProduct) {
                logger.info('Product already tracked by user', { productId: existingProduct.id });
                // Update existing product price with strict ownership check
                return await this.updateProductPrice(existingProduct.id, userId);
            }

            // Scrape product data
            const scrapedData = await ScraperFactory.scrapeProduct(url);

            const hasValidPrice = typeof scrapedData.currentPrice === 'number' && !isNaN(scrapedData.currentPrice) && scrapedData.currentPrice > 0;
            const rawStatus = scrapedData.availabilityStatus || scrapedData.metadata?.availabilityStatus || 'UNKNOWN';
            const resolvedStatus = normalizeAvailabilityStatus(rawStatus, hasValidPrice);
            const resolvedInStock = resolvedStatus !== 'OUT_OF_STOCK';
            const resolvedMetadata = {
                ...(scrapedData.metadata || {}),
                availabilityStatus: resolvedStatus,
                category: scrapedData.metadata?.category || classifyProductCategory({ title: scrapedData.title, metadata: scrapedData.metadata })
            };

            // Save product to database
            const product = await prisma.product.create({
                data: {
                    url: scrapedData.url,
                    title: scrapedData.title,
                    platform: scrapedData.platform,
                    currentPrice: hasValidPrice ? scrapedData.currentPrice : null,
                    currency: scrapedData.currency,
                    imageUrl: scrapedData.imageUrl,
                    inStock: resolvedInStock,
                    productId: scrapedData.productId,
                    metadata: resolvedMetadata,
                    userId,
                    lastChecked: new Date()
                }
            });

            // Save initial validated price observation with deduplication
            if (hasValidPrice) {
                await recordPriceObservation({
                    product,
                    price: scrapedData.currentPrice,
                    inStock: resolvedInStock,
                    availabilityStatus: resolvedStatus,
                    source: 'INITIAL_SCRAPE',
                    priceChanged: false,
                    scrapedAt: product.lastChecked,
                });
            }

            logger.info('Product scraped and saved successfully', { productId: product.id });
            return product;

        } catch (error) {
            logger.error('Failed to scrape and save product', { url, error: error.message });
            throw error;
        }
    }

    /**
     * Update product price by scraping.
     * Strict ownership check: whenever `userId` is provided, only the owning user's product can be updated.
     * Pass `{ isSystemWorker: true }` ONLY from trusted internal background schedulers.
     */
    static async updateProductPrice(productId, userId = null, { isSystemWorker = false } = {}) {
        let product = null;
        try {
            logger.info('Updating product price', { productId, scoped: !isSystemWorker });

            if (isSystemWorker && !userId) {
                product = await prisma.product.findUnique({ where: { id: productId } });
                if (!product) {
                    throw new Error('Product not found');
                }
            } else {
                product = await findOwnedProductOrThrow(productId, userId);
            }

            const prevPrice = product.currentPrice;
            const prevMetadata = (product.metadata && typeof product.metadata === 'object') ? product.metadata : {};
            const prevStatus = normalizeAvailabilityStatus(prevMetadata.availabilityStatus, product.inStock);
            const wasExplicitlyOutOfStock = product.inStock === false && prevStatus === 'OUT_OF_STOCK';

            // Scrape latest data
            const scrapedData = await ScraperFactory.scrapeProduct(product.url);

            const hasValidPrice = typeof scrapedData.currentPrice === 'number' && !isNaN(scrapedData.currentPrice) && scrapedData.currentPrice > 0;
            const nextPrice = hasValidPrice ? scrapedData.currentPrice : product.currentPrice;
            const priceChanged = hasValidPrice && product.currentPrice !== scrapedData.currentPrice;

            const rawStatus = scrapedData.availabilityStatus || scrapedData.metadata?.availabilityStatus || 'UNKNOWN';
            const nextStatus = normalizeAvailabilityStatus(rawStatus, hasValidPrice);

            // Only change boolean inStock on explicit IN_STOCK or OUT_OF_STOCK confirmation
            const nextInStock =
                nextStatus === 'OUT_OF_STOCK'
                    ? false
                    : nextStatus === 'IN_STOCK'
                    ? true
                    : product.inStock;

            const nextMetadata = {
                ...prevMetadata,
                ...(scrapedData.metadata || {}),
                availabilityStatus: !hasValidPrice && nextStatus === 'UNKNOWN' ? 'PRICE_UNAVAILABLE' : nextStatus
            };

            // Update product without overwriting valid fields with null/invalid data
            const updatedProduct = await prisma.product.update({
                where: { id: productId },
                data: {
                    currentPrice: nextPrice,
                    inStock: nextInStock,
                    imageUrl: scrapedData.imageUrl || product.imageUrl,
                    metadata: nextMetadata,
                    lastChecked: new Date()
                }
            });

            // Save validated observation when price changed, OR at least once per UTC day for stable products.
            // Deterministic observationKey prevents duplicate rows across concurrent workers.
            if (hasValidPrice) {
                const recorded = await recordPriceObservation({
                    product: updatedProduct,
                    price: scrapedData.currentPrice,
                    inStock: nextInStock,
                    availabilityStatus: nextStatus,
                    source: isSystemWorker ? 'SCHEDULED_WORKER' : 'MANUAL_REFRESH',
                    priceChanged,
                    scrapedAt: updatedProduct.lastChecked,
                });

                if (recorded && priceChanged) {
                    logger.info('Price changed', {
                        productId,
                        oldPrice: prevPrice,
                        newPrice: scrapedData.currentPrice
                    });
                }
            }

            // Detect genuine OUT_OF_STOCK transition (explicit confirmation only)
            if (!wasExplicitlyOutOfStock && nextStatus === 'OUT_OF_STOCK') {
                await NotificationService.createAndDispatch({
                    userId: product.userId,
                    productId: product.id,
                    type: 'OUT_OF_STOCK',
                    title: `Out of stock: ${product.title}`,
                    message: `${product.title} is currently unavailable on ${product.platform}.`,
                    currentPrice: nextPrice,
                    productUrl: product.url,
                    productTitle: product.title,
                    currency: product.currency || 'INR',
                    dedupeKey: `stock:${product.id}:out:${updatedProduct.lastChecked.toISOString().slice(0, 13)}`
                });
            }

            // Detect BACK_IN_STOCK transition
            if (wasExplicitlyOutOfStock && nextStatus === 'IN_STOCK') {
                await NotificationService.createAndDispatch({
                    userId: product.userId,
                    productId: product.id,
                    type: 'BACK_IN_STOCK',
                    title: `Back in stock: ${product.title}`,
                    message: `${product.title} is available again on ${product.platform}.`,
                    previousPrice: prevPrice,
                    currentPrice: nextPrice,
                    productUrl: product.url,
                    productTitle: product.title,
                    currency: product.currency || 'INR',
                    dedupeKey: `stock:${product.id}:back:${updatedProduct.lastChecked.toISOString().slice(0, 13)}`
                });
            }

            // Always evaluate active un-notified alerts and detect new historical lows on verified prices
            if (hasValidPrice) {
                await PriceAnalyticsService.recordNewLowIfAchieved(product, scrapedData.currentPrice);
                await AlertService.evaluateAlertsForProduct(product.id, {
                    previousPrice: priceChanged ? prevPrice : null
                });
            }

            logger.info('Product price updated successfully', { productId, availabilityStatus: nextStatus });
            return updatedProduct;

        } catch (error) {
            // On scraping failure, preserve last valid price & availability and record SCRAPING_FAILED
            if (product) {
                try {
                    const existingMeta = (product.metadata && typeof product.metadata === 'object') ? product.metadata : {};
                    await prisma.product.update({
                        where: { id: product.id },
                        data: {
                            metadata: {
                                ...existingMeta,
                                lastScrapeStatus: 'SCRAPING_FAILED',
                                lastScrapeError: error.message
                            },
                            lastChecked: new Date()
                        }
                    });
                } catch (_) {
                    // Do not mask original error
                }
            }
            logger.error('Failed to update product price', { productId, error: error.message });
            throw error;
        }
    }

    /**
     * Check and trigger alerts for a product (delegates to atomic AlertService).
     */
    static async checkAndTriggerAlerts(productId, currentPrice, previousPrice = null) {
        if (typeof currentPrice !== 'number' || isNaN(currentPrice) || currentPrice <= 0) {
            return [];
        }
        return await AlertService.evaluateAlertsForProduct(productId, { previousPrice });
    }

    /**
     * Bulk update products.
     * When `userId` is provided, strictly scopes updates to that user's products.
     * Global mode (`userId === null`) is reserved for admin or internal scheduler.
     */
    static async bulkUpdateProducts(limit = 50, { userId = null } = {}) {
        try {
            logger.info('Starting bulk product update', { limit, scopedToUser: Boolean(userId) });

            const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
            const where = {
                lastChecked: {
                    lt: oneHourAgo
                }
            };
            if (userId) {
                where.userId = userId;
            }

            const products = await prisma.product.findMany({
                where,
                take: limit,
                orderBy: {
                    lastChecked: 'asc'
                }
            });

            const results = {
                total: products.length,
                successful: 0,
                failed: 0,
                errors: []
            };

            for (const product of products) {
                try {
                    await this.updateProductPrice(product.id, product.userId);
                    results.successful++;

                    await new Promise(resolve => setTimeout(resolve, 2000));
                } catch (error) {
                    results.failed++;
                    results.errors.push({
                        productId: product.id,
                        error: error.message
                    });
                    logger.error('Failed to update product in bulk', {
                        productId: product.id,
                        error: error.message
                    });
                }
            }

            logger.info('Bulk update completed', results);
            return results;

        } catch (error) {
            logger.error('Bulk update failed', { error: error.message });
            throw error;
        }
    }

    /**
     * Scrape product from multiple platforms
     * @param {Array<string>} urls - Array of product URLs from different platforms
     * @returns {Promise<Array>} - Array of scraped products with platform info
     */
    static async scrapeMultiplePlatforms(urls) {
        try {
            logger.info('Starting multi-platform scrape', { urlCount: urls.length });

            const scrapePromises = urls.map(async (url) => {
                try {
                    const scrapedData = await ScraperFactory.scrapeProduct(url);
                    return {
                        success: true,
                        platform: scrapedData.platform,
                        data: scrapedData
                    };
                } catch (error) {
                    logger.error('Failed to scrape from platform', { url, error: error.message });
                    return {
                        success: false,
                        platform: ScraperFactory.detectPlatform(url),
                        error: error.message,
                        url
                    };
                }
            });

            const results = await Promise.all(scrapePromises);
            
            const successfulResults = results.filter(r => r.success).map(r => r.data);
            const failedResults = results.filter(r => !r.success);

            logger.info('Multi-platform scrape completed', {
                total: results.length,
                successful: successfulResults.length,
                failed: failedResults.length
            });

            return {
                products: successfulResults,
                failed: failedResults,
                totalScraped: successfulResults.length
            };

        } catch (error) {
            logger.error('Multi-platform scrape failed', { error: error.message });
            throw error;
        }
    }
}

export default ScraperService;
