import test from 'node:test';
import assert from 'node:assert/strict';
import {
    validateMarketplaceUrlSync,
    detectPlatformFromHostname,
    isPrivateIP,
    isSafePlaywrightUrl
} from '../src/utils/urlValidator.js';
import BaseScraper from '../src/utils/scrapers/BaseScraper.js';
import emailService from '../src/services/email.service.js';

// === PART 2: SSRF & URL Validation Tests ===
test('accepts legitimate Amazon, Flipkart, and eBay URLs', () => {
    assert.equal(validateMarketplaceUrlSync('https://www.amazon.in/dp/B0CHX1W1XY').valid, true);
    assert.equal(validateMarketplaceUrlSync('https://www.amazon.in/dp/B0CHX1W1XY').platform, 'Amazon');
    assert.equal(validateMarketplaceUrlSync('https://www.flipkart.com/nothing-phone/p/itm123').valid, true);
    assert.equal(validateMarketplaceUrlSync('https://www.flipkart.com/nothing-phone/p/itm123').platform, 'Flipkart');
    assert.equal(validateMarketplaceUrlSync('https://www.ebay.com/itm/123456789').valid, true);
    assert.equal(validateMarketplaceUrlSync('https://www.ebay.com/itm/123456789').platform, 'eBay');
});

test('rejects lookalike domains, substring bypasses, localhost, and private IPs', () => {
    const malicious = [
        'http://amazon.in.evil.com/dp/B0123',
        'https://evil.com/?redirect=https://www.flipkart.com/item',
        'https://notflipkart.com/p/itm123',
        'http://localhost:4000/api/v1/auth/me?amazon.in',
        'http://127.0.0.1:4000/health?flipkart.com',
        'http://169.254.169.254/latest/meta-data/',
        'http://10.0.0.1/admin',
        'http://192.168.1.1/router',
        'http://[::1]:4000/test',
        'file:///etc/passwd?amazon.in',
        'javascript:alert(1)',
        'https://user:pass@www.amazon.in/dp/B0123',
        'https://www.amazon.in:8080/dp/B0123'
    ];
    for (const url of malicious) {
        const res = validateMarketplaceUrlSync(url);
        assert.equal(res.valid, false, `Expected URL to be rejected: ${url}`);
    }
});

test('isPrivateIP correctly classifies IPv4 and IPv6 ranges', () => {
    assert.equal(isPrivateIP('127.0.0.1'), true);
    assert.equal(isPrivateIP('10.2.3.4'), true);
    assert.equal(isPrivateIP('172.16.0.5'), true);
    assert.equal(isPrivateIP('192.168.1.10'), true);
    assert.equal(isPrivateIP('169.254.169.254'), true);
    assert.equal(isPrivateIP('::1'), true);
    assert.equal(isPrivateIP('::ffff:127.0.0.1'), true);
    assert.equal(isPrivateIP('8.8.8.8'), false);
    assert.equal(isPrivateIP('1.1.1.1'), false);
});

test('isSafePlaywrightUrl blocks internal redirects and metadata hosts', () => {
    assert.equal(isSafePlaywrightUrl('http://127.0.0.1:4000', true), false);
    assert.equal(isSafePlaywrightUrl('http://169.254.169.254/latest/meta-data/', false), false);
    assert.equal(isSafePlaywrightUrl('http://evil.com', true), false);
    assert.equal(isSafePlaywrightUrl('https://www.flipkart.com/p/itm1', true), true);
    assert.equal(isSafePlaywrightUrl('https://rukminim2.flixcart.com/image/832/832/a.jpeg', false), true);
    assert.equal(detectPlatformFromHostname('amazon.in.attacker.net'), 'Unknown');
});

// === PART 6 & 7: Stock Status & Product Image Validation Tests ===
test('BaseScraper stock classification never falsely treats empty/unknown as out_of_stock', () => {
    const scraper = new BaseScraper();
    assert.equal(scraper.classifyStockStatus(''), 'unknown');
    assert.equal(scraper.classifyStockStatus(null), 'unknown');
    assert.equal(scraper.checkInStock(''), true);
    assert.equal(scraper.checkInStock(null), true);
    assert.equal(scraper.classifyStockStatus('Currently unavailable'), 'out_of_stock');
    assert.equal(scraper.checkInStock('Currently unavailable'), false);
    assert.equal(scraper.classifyStockStatus('Out of stock'), 'out_of_stock');
    assert.equal(scraper.classifyStockStatus('In stock.'), 'available');
    assert.equal(scraper.checkInStock('In stock.'), true);
});

test('BaseScraper sanitizeImageUrl rejects payment SVGs and banners, resolves relative URLs', () => {
    const scraper = new BaseScraper();
    assert.equal(
        scraper.sanitizeImageUrl('https://static-assets-web.flixcart.com/batman-returns/p/images/payment-method-833c0d.svg'),
        null
    );
    assert.equal(
        scraper.sanitizeImageUrl('https://rukminim2.flixcart.com/fk-p-flap/1570/220/image/ac2e840b462c1afc.png?q=90'),
        null
    );
    assert.equal(
        scraper.sanitizeImageUrl('data:image/svg+xml;base64,PHN2Zz4='),
        null
    );
    assert.equal(
        scraper.sanitizeImageUrl([
            'https://static-assets-web.flixcart.com/x.svg',
            'https://rukminim2.flixcart.com/image/832/832/phone.jpeg?q=80'
        ]),
        'https://rukminim2.flixcart.com/image/832/832/phone.jpeg?q=80'
    );
    assert.equal(
        scraper.sanitizeImageUrl('/images/product.jpg', 'https://www.amazon.in/dp/B123'),
        'https://www.amazon.in/images/product.jpg'
    );
});

// === PART 4: Email Service Safety Tests ===
test('EmailService validates recipients and skips cleanly when SMTP is unconfigured', async () => {
    assert.equal(emailService.isValidEmail('user@example.com'), true);
    assert.equal(emailService.isValidEmail('not-an-email'), false);

    const invalid = await emailService.sendAlertEmail({
        to: 'bad-email',
        type: 'PRICE_DROP',
        title: 'Test',
        message: 'Test message'
    });
    assert.equal(invalid.status, 'FAILED');

    const html = emailService.buildAlertEmailHtml({
        type: 'TARGET_PRICE_REACHED',
        title: 'Target <reached>',
        message: 'Dropped!',
        productTitle: 'Test Phone',
        previousPrice: 50000,
        currentPrice: 44000,
        targetPrice: 45000,
        productUrl: 'https://www.amazon.in/dp/B123',
        currency: 'INR'
    });
    assert.ok(html.includes('Target &lt;reached&gt;'));
    assert.ok(html.includes('44,000'));
    assert.ok(html.includes('45,000'));
});
