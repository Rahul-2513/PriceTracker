export const CURRENCY_CACHE_KEY = 'spt_currency';

// Standard approximate conversion rates relative to INR (display only; DB keeps original values)
const RATES_FROM_INR = {
  INR: 1,
  USD: 0.012,
  EUR: 0.011,
  GBP: 0.0095,
};

const CURRENCY_SYMBOLS = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

const CURRENCY_LOCALES = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'de-DE',
  GBP: 'en-GB',
};

export const getActiveCurrency = () => {
  try {
    const saved = localStorage.getItem(CURRENCY_CACHE_KEY);
    if (saved && CURRENCY_SYMBOLS[saved]) return saved;
  } catch {
    // Ignore storage errors
  }
  return 'INR';
};

export const setActiveCurrency = (currency) => {
  const safe = CURRENCY_SYMBOLS[currency] ? currency : 'INR';
  try {
    localStorage.setItem(CURRENCY_CACHE_KEY, safe);
  } catch {
    // Ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('spt-currency-change', { detail: safe }));
  }
};

export const isExplicitlyOutOfStock = (product) => {
  if (!product || product.inStock !== false) return false;
  const status = String(product.metadata?.availabilityStatus || '').toUpperCase();
  return !status || status === 'OUT_OF_STOCK';
};

export const convertPrice = (amount, fromCurrency = 'INR', toCurrency = getActiveCurrency()) => {
  if (typeof amount !== 'number' || Number.isNaN(amount) || !Number.isFinite(amount)) {
    return null;
  }
  const from = CURRENCY_SYMBOLS[fromCurrency] ? fromCurrency : 'INR';
  const to = CURRENCY_SYMBOLS[toCurrency] ? toCurrency : 'INR';
  if (from === to) return amount;

  const amountInINR = amount / RATES_FROM_INR[from];
  return amountInINR * RATES_FROM_INR[to];
};

export const formatPrice = (amount, fromCurrency = 'INR', toCurrency = getActiveCurrency()) => {
  const converted = convertPrice(amount, fromCurrency, toCurrency);
  if (converted === null) return 'Price unavailable';

  const symbol = CURRENCY_SYMBOLS[toCurrency] || '₹';
  const locale = CURRENCY_LOCALES[toCurrency] || 'en-IN';
  const isWhole = toCurrency === 'INR';

  return `${symbol}${converted.toLocaleString(locale, {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  })}`;
};

export const formatProductPrice = (product, toCurrency = getActiveCurrency()) => {
  if (isExplicitlyOutOfStock(product)) {
    return 'Out of stock';
  }
  if (typeof product?.currentPrice !== 'number' || Number.isNaN(product.currentPrice) || product.currentPrice <= 0) {
    return 'Price unavailable';
  }
  return formatPrice(product.currentPrice, product.currency || 'INR', toCurrency);
};
