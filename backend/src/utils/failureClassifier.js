/**
 * Classify scraping, network, and processing failures into retryable (transient)
 * vs permanent errors so permanent failures are not retried indefinitely.
 */
export const FailureCategory = {
    TRANSIENT_NETWORK: 'TRANSIENT_NETWORK',
    MARKETPLACE_TIMEOUT: 'MARKETPLACE_TIMEOUT',
    RATE_LIMITED: 'RATE_LIMITED',
    CAPTCHA_OR_BLOCKED: 'CAPTCHA_OR_BLOCKED',
    INVALID_URL: 'INVALID_URL',
    PRODUCT_NOT_FOUND: 'PRODUCT_NOT_FOUND',
    INVALID_SCRAPE_RESULT: 'INVALID_SCRAPE_RESULT',
    DATABASE_ERROR: 'DATABASE_ERROR',
    EXTERNAL_API_ERROR: 'EXTERNAL_API_ERROR',
};

const PERMANENT_CATEGORIES = new Set([
    FailureCategory.INVALID_URL,
    FailureCategory.PRODUCT_NOT_FOUND,
]);

export const classifyFailure = (error) => {
    const msg = String(error?.message || error || '').toLowerCase();
    const code = String(error?.code || '').toUpperCase();

    if (
        msg.includes('unsupported platform') ||
        msg.includes('invalid url') ||
        msg.includes('navigation blocked') ||
        msg.includes('url rejected') ||
        msg.includes('disallowed private') ||
        msg.includes('unapproved')
    ) {
        return { category: FailureCategory.INVALID_URL, retryable: false };
    }

    if (msg.includes('product not found') || code === 'P2025') {
        return { category: FailureCategory.PRODUCT_NOT_FOUND, retryable: false };
    }

    if (msg.includes('captcha') || msg.includes('bot protection') || msg.includes('access denied') || msg.includes('blocked')) {
        return { category: FailureCategory.CAPTCHA_OR_BLOCKED, retryable: false };
    }

    if (msg.includes('429') || msg.includes('rate limit') || msg.includes('too many requests')) {
        return { category: FailureCategory.RATE_LIMITED, retryable: true };
    }

    if (msg.includes('timeout') || msg.includes('timed out') || code === 'ETIMEDOUT') {
        return { category: FailureCategory.MARKETPLACE_TIMEOUT, retryable: true };
    }

    if (
        code === 'ECONNRESET' ||
        code === 'ECONNREFUSED' ||
        code === 'ENOTFOUND' ||
        code === 'EAI_AGAIN' ||
        msg.includes('network') ||
        msg.includes('socket hang up')
    ) {
        return { category: FailureCategory.TRANSIENT_NETWORK, retryable: true };
    }

    if (msg.includes('prisma') || code.startsWith('P1') || code.startsWith('P2')) {
        return { category: FailureCategory.DATABASE_ERROR, retryable: true };
    }

    if (msg.includes('invalid scraping') || msg.includes('did not load properly')) {
        return { category: FailureCategory.INVALID_SCRAPE_RESULT, retryable: true };
    }

    return {
        category: FailureCategory.EXTERNAL_API_ERROR,
        retryable: !PERMANENT_CATEGORIES.has(FailureCategory.EXTERNAL_API_ERROR)
    };
};

/**
 * Compute exponential backoff delay with jitter (ms).
 */
export const computeBackoffWithJitter = (attemptsMade, baseMs = 2000, maxMs = 60000) => {
    const exp = Math.min(baseMs * Math.pow(2, Math.max(attemptsMade - 1, 0)), maxMs);
    const jitter = Math.floor(Math.random() * Math.min(exp * 0.3, 5000));
    return Math.min(exp + jitter, maxMs);
};
