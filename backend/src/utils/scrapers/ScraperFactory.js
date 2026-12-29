import AmazonScraper from './AmazonScraper.js';
import FlipkartScraper from './FlipkartScraper.js';
import EbayScraper from './EbayScraper.js';
import Logger from '../logger.js';
import { validateMarketplaceUrlSync, validateMarketplaceUrl } from '../urlValidator.js';

const logger = new Logger('ScraperFactory');

/**
 * Factory class to get the appropriate scraper based on strictly validated URLs.
 */
class ScraperFactory {
    /**
     * Detect platform strictly from URL hostname allowlist (no substring matching).
     * @param {string} url - Product URL
     * @returns {string} - Platform name or 'Unknown'
     */
    static detectPlatform(url) {
        const result = validateMarketplaceUrlSync(url);
        return result.valid ? result.platform : 'Unknown';
    }

    /**
     * Validate marketplace URL synchronously and asynchronously (including DNS check).
     */
    static async validateUrl(url) {
        return await validateMarketplaceUrl(url);
    }

    /**
     * Get the appropriate scraper for a given URL
     * @param {string} url - Product URL
     * @returns {BaseScraper} - Platform-specific scraper instance
     */
    static getScraper(url) {
        const check = validateMarketplaceUrlSync(url);
        if (!check.valid) {
            throw new Error(`Unsupported or unsafe URL: ${check.reason}`);
        }

        const { platform } = check;
        logger.info(`Detected platform: ${platform}`, { url: check.url.origin + check.url.pathname });

        switch (platform) {
            case 'Amazon':
                return new AmazonScraper();
            case 'Flipkart':
                return new FlipkartScraper();
            case 'eBay':
                return new EbayScraper();
            default:
                throw new Error(`Unsupported platform: ${platform}`);
        }
    }

    /**
     * Scrape product from any supported platform (with async SSRF + DNS check)
     * @param {string} url - Product URL
     * @returns {Promise<Object>} - Scraped product data
     */
    static async scrapeProduct(url) {
        const check = await validateMarketplaceUrl(url);
        if (!check.valid) {
            throw new Error(`URL rejected: ${check.reason}`);
        }
        const scraper = this.getScraper(url);
        return await scraper.scrapeProduct(url);
    }

    /**
     * Scrape search results from any supported platform (with async SSRF + DNS check)
     * @param {string} searchUrl - Search URL
     * @param {number} limit - Maximum number of results
     * @returns {Promise<Array>} - Array of product data
     */
    static async scrapeSearchResults(searchUrl, limit = 5) {
        const check = await validateMarketplaceUrl(searchUrl);
        if (!check.valid) {
            throw new Error(`URL rejected: ${check.reason}`);
        }
        const scraper = this.getScraper(searchUrl);
        return await scraper.scrapeSearchResults(searchUrl, limit);
    }

    /**
     * Get list of supported platforms
     * @returns {Array<string>} - List of supported platforms
     */
    static getSupportedPlatforms() {
        return ['Amazon', 'Flipkart', 'eBay'];
    }
}

export default ScraperFactory;
