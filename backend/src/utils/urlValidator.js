import dns from 'dns/promises';
import net from 'net';

/**
 * Explicit allowlist of supported marketplace root domains.
 * Subdomains of these roots are permitted only when hostname === root or hostname.endsWith('.' + root).
 */
export const MARKETPLACE_DOMAINS = {
    Amazon: [
        'amazon.in',
        'amazon.com',
        'amazon.co.uk',
        'amazon.de',
        'amazon.fr',
        'amazon.it',
        'amazon.es',
        'amazon.ca',
        'amazon.com.au',
        'amazon.co.jp',
        'amzn.in',
        'amzn.to'
    ],
    Flipkart: [
        'flipkart.com',
        'fkrt.it'
    ],
    eBay: [
        'ebay.com',
        'ebay.in',
        'ebay.co.uk',
        'ebay.de',
        'ebay.fr',
        'ebay.it',
        'ebay.es',
        'ebay.ca',
        'ebay.com.au'
    ]
};

/**
 * Check if an IPv4 address is private, loopback, link-local, multicast, or reserved.
 */
export const isPrivateIPv4 = (ip) => {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some(p => Number.isNaN(p) || p < 0 || p > 255)) {
        return true;
    }
    const [a, b] = parts;
    if (a === 0) return true;                          // 0.0.0.0/8 (current network)
    if (a === 10) return true;                         // 10.0.0.0/8 (RFC1918)
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a === 127) return true;                        // 127.0.0.0/8 (loopback)
    if (a === 169 && b === 254) return true;           // 169.254.0.0/16 (link-local / cloud metadata)
    if (a === 172 && b >= 16 && b <= 31) return true;  // 172.16.0.0/12 (RFC1918)
    if (a === 192 && b === 0 && parts[2] === 0) return true;
    if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
    if (a === 192 && b === 168) return true;           // 192.168.0.0/16 (RFC1918)
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
    if (a === 198 && b === 51 && parts[2] === 100) return true; // TEST-NET-2
    if (a === 203 && b === 0 && parts[2] === 113) return true;  // TEST-NET-3
    if (a >= 224) return true;                         // Multicast / reserved
    return false;
};

/**
 * Check if an IPv6 address is private, loopback, link-local, or reserved.
 */
export const isPrivateIPv6 = (ip) => {
    const normalized = ip.toLowerCase().replace(/^\[|\]$/g, '');
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // Unique local
    if (normalized.startsWith('fe80:')) return true;                             // Link-local
    if (normalized.startsWith('ff')) return true;                                // Multicast
    // IPv4-mapped IPv6 address (e.g. ::ffff:127.0.0.1)
    if (normalized.startsWith('::ffff:')) {
        const ipv4Part = normalized.slice(7);
        if (net.isIPv4(ipv4Part)) return isPrivateIPv4(ipv4Part);
    }
    return false;
};

/**
 * Check if an IP literal (IPv4 or IPv6) is non-public/unsafe.
 */
export const isPrivateIP = (ip) => {
    const cleaned = String(ip || '').replace(/^\[|\]$/g, '');
    if (net.isIPv4(cleaned)) return isPrivateIPv4(cleaned);
    if (net.isIPv6(cleaned)) return isPrivateIPv6(cleaned);
    return false;
};

/**
 * Match hostname against the explicit marketplace domain allowlist.
 * Exact domain match or legitimate subdomain only (never substring matching).
 * @param {string} hostname
 * @returns {'Amazon'|'Flipkart'|'eBay'|'Unknown'}
 */
export const detectPlatformFromHostname = (hostname) => {
    if (!hostname || typeof hostname !== 'string') return 'Unknown';
    const host = hostname.toLowerCase().replace(/\.$/, '');

    // Block localhost and IP literals outright
    if (host === 'localhost' || host.endsWith('.localhost') || net.isIP(host.replace(/^\[|\]$/g, ''))) {
        return 'Unknown';
    }

    for (const [platform, domains] of Object.entries(MARKETPLACE_DOMAINS)) {
        for (const domain of domains) {
            if (host === domain || host.endsWith(`.${domain}`)) {
                return platform;
            }
        }
    }

    return 'Unknown';
};

/**
 * Synchronously parse and validate a marketplace URL against protocol, port,
 * credentials, IP literal, localhost, and domain allowlist rules.
 * @param {string} rawUrl
 * @returns {{ valid: boolean, platform: string, url?: URL, reason?: string }}
 */
export const validateMarketplaceUrlSync = (rawUrl) => {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
        return { valid: false, platform: 'Unknown', reason: 'URL is required' };
    }

    let parsed;
    try {
        parsed = new URL(rawUrl.trim());
    } catch {
        return { valid: false, platform: 'Unknown', reason: 'Invalid URL format' };
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { valid: false, platform: 'Unknown', reason: 'Only HTTP and HTTPS protocols are allowed' };
    }

    if (parsed.username || parsed.password) {
        return { valid: false, platform: 'Unknown', reason: 'URLs containing embedded credentials are not allowed' };
    }

    if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
        return { valid: false, platform: 'Unknown', reason: 'Unsupported URL port' };
    }

    const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!hostname || hostname === 'localhost' || hostname.endsWith('.localhost') || net.isIP(hostname)) {
        return { valid: false, platform: 'Unknown', reason: 'Localhost and IP address URLs are not allowed' };
    }

    const platform = detectPlatformFromHostname(hostname);
    if (platform === 'Unknown') {
        return { valid: false, platform: 'Unknown', reason: 'Unsupported or unapproved marketplace domain' };
    }

    return { valid: true, platform, url: parsed };
};

/**
 * Full async SSRF validation including DNS resolution check to prevent
 * DNS rebinding or hostnames resolving to private/internal/reserved IPs.
 * @param {string} rawUrl
 * @returns {Promise<{ valid: boolean, platform: string, url?: URL, reason?: string }>}
 */
export const validateMarketplaceUrl = async (rawUrl) => {
    const syncCheck = validateMarketplaceUrlSync(rawUrl);
    if (!syncCheck.valid) return syncCheck;

    const hostname = syncCheck.url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    try {
        const records = await dns.lookup(hostname, { all: true, verbatim: true });
        if (!records || records.length === 0) {
            return { valid: false, platform: 'Unknown', reason: 'Hostname could not be resolved' };
        }
        for (const record of records) {
            if (isPrivateIP(record.address)) {
                return { valid: false, platform: 'Unknown', reason: 'URL resolves to a disallowed private or reserved IP address' };
            }
        }
    } catch {
        return { valid: false, platform: 'Unknown', reason: 'DNS resolution failed for hostname' };
    }

    return syncCheck;
};

/**
 * Check whether a subresource or redirect URL is safe to fetch in Playwright.
 * Blocks non-HTTP(S) schemes, localhost, metadata endpoints, and private IP literals.
 * @param {string} rawUrl
 * @param {boolean} isDocumentNavigation
 * @returns {boolean}
 */
export const isSafePlaywrightUrl = (rawUrl, isDocumentNavigation = false) => {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
    let parsed;
    try {
        parsed = new URL(rawUrl);
    } catch {
        return false;
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        // Allow inline data URIs only for non-document subresources if needed
        return !isDocumentNavigation && parsed.protocol === 'data:';
    }

    const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
        !hostname ||
        hostname === 'localhost' ||
        hostname.endsWith('.localhost') ||
        hostname === 'metadata.google.internal' ||
        hostname === '169.254.169.254' ||
        isPrivateIP(hostname)
    ) {
        return false;
    }

    if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
        return false;
    }

    // For main document navigations / redirects, enforce marketplace allowlist
    if (isDocumentNavigation) {
        return detectPlatformFromHostname(hostname) !== 'Unknown';
    }

    return true;
};
