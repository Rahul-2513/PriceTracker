import { chromium } from 'playwright';
import Logger from '../logger.js';
import { validateMarketplaceUrl, isSafePlaywrightUrl } from '../urlValidator.js';

const logger = new Logger('BaseScraper');

/**
 * Base Scraper class for web scraping using Playwright
 * Provides common functionality for all platform-specific scrapers
 */
class BaseScraper {
    constructor() {
        this.browser = null;
        this.context = null;
        this.page = null;
        this.timeout = 30000; // 30 seconds default timeout
    }

    /**
     * Initialize browser instance
     * @param {Object} options - Browser launch options
     */
    async init(options = {}) {
        try {
            logger.info('Initializing browser...');
            this.browser = await chromium.launch({
                headless: true,
                args: [
                    '--no-sandbox',
                    '--disable-setuid-sandbox',
                    '--disable-dev-shm-usage',
                    '--disable-accelerated-2d-canvas',
                    '--disable-gpu',
                    '--window-size=1920x1080',
                    '--disable-blink-features=AutomationControlled'
                ],
                ...options
            });

            this.context = await this.browser.newContext({
                userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                viewport: { width: 1920, height: 1080 },
                locale: 'en-IN',
                timezoneId: 'Asia/Kolkata',
                ignoreHTTPSErrors: true,
                extraHTTPHeaders: {
                    'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
                    'Accept-Encoding': 'gzip, deflate, br',
                    'Connection': 'keep-alive',
                    'Upgrade-Insecure-Requests': '1',
                    'Sec-Fetch-Dest': 'document',
                    'Sec-Fetch-Mode': 'navigate',
                    'Sec-Fetch-Site': 'none',
                    'Sec-Ch-Ua': '"Chromium";v="131", "Not_A Brand";v="8"',
                    'Sec-Ch-Ua-Mobile': '?0',
                    'Sec-Ch-Ua-Platform': '"Windows"'
                }
            });

            this.page = await this.context.newPage();
            await this.page.setDefaultTimeout(this.timeout);
            
            // Additional anti-bot stealth
            await this.page.addInitScript(() => {
                Object.defineProperty(navigator, 'webdriver', {
                    get: () => undefined,
                });
            });
            
            // Request interception: Block unnecessary resources and SSRF targets
            await this.page.route('**/*', route => {
                const request = route.request();
                const resourceType = request.resourceType();
                const reqUrl = request.url();

                if (['font', 'stylesheet', 'media'].includes(resourceType)) {
                    return route.abort();
                }

                // Enforce SSRF protection on all navigations and subresource requests
                const isDoc = resourceType === 'document' && request.isNavigationRequest();
                if (!isSafePlaywrightUrl(reqUrl, isDoc)) {
                    logger.warn('Blocked unsafe Playwright request', { resourceType, reqUrl });
                    return route.abort('blockedbyclient');
                }

                return route.continue();
            });
            
            logger.info('Browser initialized successfully');
        } catch (error) {
            logger.error('Failed to initialize browser', { error: error.message });
            throw error;
        }
    }

    /**
     * Navigate to URL with retry logic
     * @param {string} url - URL to navigate to
     * @param {number} maxRetries - Maximum retry attempts
     */
    async goto(url, maxRetries = 3) {
        // Strict SSRF validation before navigating
        const check = await validateMarketplaceUrl(url);
        if (!check.valid) {
            throw new Error(`Navigation blocked: ${check.reason}`);
        }

        let lastError;
        
        for (let i = 0; i < maxRetries; i++) {
            try {
                logger.info(`Navigating to ${url} (attempt ${i + 1}/${maxRetries})`);
                await this.page.goto(url, {
                    waitUntil: 'domcontentloaded',
                    timeout: this.timeout
                });

                // Re-validate final URL after any HTTP or client-side redirects
                const finalUrl = this.page.url();
                const finalCheck = await validateMarketplaceUrl(finalUrl);
                if (!finalCheck.valid) {
                    throw new Error(`Redirect blocked to unapproved destination: ${finalCheck.reason}`);
                }
                
                // Wait for network to be idle
                await this.page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
                
                // Detect bot protection
                await this.detectBotProtection();
                
                // Random delay to mimic human behavior
                await this.randomDelay(500, 1500);
                return;
            } catch (error) {
                lastError = error;
                logger.warn(`Navigation attempt ${i + 1} failed`, { error: error.message });
                
                if (i < maxRetries - 1) {
                    await this.randomDelay(2000, 5000);
                }
            }
        }
        
        throw new Error(`Failed to navigate to ${url} after ${maxRetries} attempts: ${lastError.message}`);
    }

    /**
     * Detect bot protection (CAPTCHA, access denied, etc.)
     * @throws {Error} if bot protection detected
     */
    async detectBotProtection() {
        try {
            const title = await this.page.title();
            const bodyText = await this.page.evaluate(() => 
                document.body?.innerText?.toLowerCase() || ''
            ).catch(() => '');

            if (
                title.toLowerCase().includes('captcha') ||
                title.toLowerCase().includes('access denied') ||
                bodyText.includes('enter the characters you see below') ||
                bodyText.includes('security check') ||
                bodyText.includes('unusual traffic') ||
                bodyText.includes('verify you are human')
            ) {
                logger.error('Bot protection detected', { title });
                throw new Error('Bot protection detected');
            }
        } catch (error) {
            if (error.message === 'Bot protection detected') {
                throw error;
            }
            // Ignore other errors during detection
        }
    }

    /**
     * Random delay to mimic human behavior
     * @param {number} min - Minimum delay in ms
     * @param {number} max - Maximum delay in ms
     */
    async randomDelay(min = 1000, max = 3000) {
        const delay = Math.floor(Math.random() * (max - min + 1)) + min;
        await new Promise(resolve => setTimeout(resolve, delay));
    }

    /**
     * Wait for selector with error handling
     * @param {string} selector - CSS selector to wait for
     * @param {number} timeout - Timeout in ms
     */
    async waitForSelector(selector, timeout = this.timeout) {
        try {
            await this.page.waitForSelector(selector, { timeout });
            return true;
        } catch (error) {
            logger.warn(`Selector not found: ${selector}`);
            return false;
        }
    }

    /**
     * Extract text content from selector
     * @param {string} selector - CSS selector
     * @returns {Promise<string|null>} - Extracted text or null
     */
    async getTextContent(selector) {
        try {
            const element = await this.page.$(selector);
            if (!element) return null;
            
            const text = await element.textContent();
            return text ? text.trim() : null;
        } catch (error) {
            logger.warn(`Failed to get text content for ${selector}`, { error: error.message });
            return null;
        }
    }

    /**
     * Extract attribute from selector
     * @param {string} selector - CSS selector
     * @param {string} attribute - Attribute name
     * @returns {Promise<string|null>} - Attribute value or null
     */
    async getAttribute(selector, attribute) {
        try {
            const element = await this.page.$(selector);
            if (!element) return null;
            
            return await element.getAttribute(attribute);
        } catch (error) {
            logger.warn(`Failed to get attribute ${attribute} for ${selector}`, { error: error.message });
            return null;
        }
    }

    /**
     * Take screenshot for debugging
     * @param {string} filename - Screenshot filename
     */
    async screenshot(filename = 'screenshot.png') {
        try {
            await this.page.screenshot({ path: filename, fullPage: true });
            logger.info(`Screenshot saved: ${filename}`);
        } catch (error) {
            logger.error('Failed to take screenshot', { error: error.message });
        }
    }

    /**
     * Clean up resources
     */
    async close() {
        try {
            if (this.page) await this.page.close();
            if (this.context) await this.context.close();
            if (this.browser) await this.browser.close();
            
            logger.info('Browser closed successfully');
        } catch (error) {
            logger.error('Failed to close browser', { error: error.message });
        }
    }

    /**
     * Extract price from text (handles various formats)
     * @param {string} text - Text containing price
     * @returns {number|null} - Extracted price as number or null
     */
    extractPrice(text) {
        if (!text) return null;
        
        // Remove all non-digit and non-decimal characters
        const cleaned = text.replace(/[^\d.]/g, '');
        const price = parseFloat(cleaned);
        
        return isNaN(price) ? null : price;
    }

    /**
     * Validate whether an image URL is a real product photo (not an SVG, icon, payment badge, or data URI).
     * Resolves relative URLs against optional `baseUrl`.
     * @param {string|Array|null} url - Candidate image URL
     * @param {string|null} baseUrl - Optional base URL to resolve relative paths
     * @returns {string|null} - Clean URL or null
     */
    sanitizeImageUrl(url, baseUrl = null) {
        if (Array.isArray(url)) {
            for (const candidate of url) {
                const valid = this.sanitizeImageUrl(candidate, baseUrl);
                if (valid) return valid;
            }
            return null;
        }
        if (typeof url !== 'string') return null;

        let trimmed = url.trim();
        if (!trimmed) return null;

        if (trimmed.startsWith('//')) {
            trimmed = `https:${trimmed}`;
        } else if (!/^https?:\/\//i.test(trimmed) && baseUrl) {
            try {
                trimmed = new URL(trimmed, baseUrl).href;
            } catch {
                return null;
            }
        }

        if (!/^https?:\/\//i.test(trimmed)) return null;

        const lower = trimmed.toLowerCase();
        const invalidPatterns = [
            '.svg',
            'data:image/',
            'payment-method',
            'payment_method',
            'static-assets-web.flixcart.com',
            'fk-p-linchpin',
            'fk-p-flap',
            'sprite',
            'favicon',
            'logo',
            'assured',
            'badge',
            'icon',
            'transparent-pixel',
            'grey-pixel',
            '1x1',
            'placeholder'
        ];

        if (invalidPatterns.some(pattern => lower.includes(pattern))) {
            return null;
        }

        return trimmed;
    }

    /**
     * Classify stock availability from text without falsely assuming out-of-stock.
     * @param {string|null} text - Text to inspect
     * @returns {'available'|'out_of_stock'|'unknown'}
     */
    classifyStockStatus(text) {
        if (!text || typeof text !== 'string') return 'unknown';

        const lowerText = text.toLowerCase().trim();
        if (!lowerText) return 'unknown';

        const outOfStockKeywords = [
            'out of stock',
            'currently unavailable',
            'temporarily out of stock',
            'sold out',
            'this item is currently unavailable',
            'not available',
            'unavailable',
            'coming soon'
        ];

        if (outOfStockKeywords.some(keyword => lowerText.includes(keyword))) {
            return 'out_of_stock';
        }

        const inStockKeywords = [
            'in stock',
            'available',
            'left in stock',
            'add to cart',
            'buy now',
            'usually dispatched'
        ];

        if (inStockKeywords.some(keyword => lowerText.includes(keyword))) {
            return 'available';
        }

        return 'unknown';
    }

    /**
     * Check if product is in stock.
     * Only returns false when explicitly out of stock.
     * @param {string} text - Text to check for stock status
     * @returns {boolean} - True unless explicitly out of stock
     */
    checkInStock(text) {
        return this.classifyStockStatus(text) !== 'out_of_stock';
    }
}

export default BaseScraper;
