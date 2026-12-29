import api from './api';
import { setActiveCurrency } from './currency';

export const LEGACY_PREFS_KEY = 'spt_user_preferences_v1';
export const THEME_CACHE_KEY = 'spt_theme';

export const DEFAULT_PREFERENCES = {
  theme: 'light',
  notifications: {
    priceDrop: true,
    outOfStock: true,
    backInStock: true,
    email: true,
    push: false,
  },
  display: {
    currency: 'INR',
    compactView: false,
  },
};

export const applyTheme = (theme) => {
  const isDark = theme === 'dark';
  document.documentElement.classList.toggle('dark', isDark);
  try {
    localStorage.setItem(THEME_CACHE_KEY, isDark ? 'dark' : 'light');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
};

export const readLegacyLocalPreferences = () => {
  try {
    const raw = localStorage.getItem(LEGACY_PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    const migrated = {};
    if (parsed.theme === 'light' || parsed.theme === 'dark') {
      migrated.theme = parsed.theme;
    }

    const notifications = {};
    if (typeof parsed.priceDropAlerts === 'boolean') {
      notifications.priceDrop = parsed.priceDropAlerts;
    }
    if (typeof parsed.stockAlerts === 'boolean') {
      notifications.outOfStock = parsed.stockAlerts;
    }
    if (typeof parsed.dailyDigest === 'boolean') {
      notifications.email = parsed.dailyDigest;
    }
    if (parsed.notifications && typeof parsed.notifications === 'object') {
      for (const key of ['priceDrop', 'outOfStock', 'backInStock', 'email', 'push']) {
        if (typeof parsed.notifications[key] === 'boolean') {
          notifications[key] = parsed.notifications[key];
        }
      }
    }
    if (Object.keys(notifications).length > 0) {
      migrated.notifications = notifications;
    }

    if (parsed.display && typeof parsed.display === 'object') {
      const display = {};
      if (['INR', 'USD', 'EUR', 'GBP'].includes(parsed.display.currency)) {
        display.currency = parsed.display.currency;
      }
      if (typeof parsed.display.compactView === 'boolean') {
        display.compactView = parsed.display.compactView;
      }
      if (Object.keys(display).length > 0) {
        migrated.display = display;
      }
    }

    return Object.keys(migrated).length > 0 ? migrated : null;
  } catch {
    return null;
  }
};

export const clearLegacyLocalPreferences = () => {
  try {
    localStorage.removeItem(LEGACY_PREFS_KEY);
  } catch {
    // Ignore storage access errors
  }
};

export const getPreferences = async () => {
  const response = await api.get('/auth/preferences', {
    withCredentials: true,
  });
  const currency = response.data?.preferences?.display?.currency;
  if (currency) {
    setActiveCurrency(currency);
  }
  return response.data;
};

export const updatePreferences = async (updates) => {
  const response = await api.put('/auth/preferences', updates, {
    withCredentials: true,
  });
  const currency = response.data?.preferences?.display?.currency;
  if (currency) {
    setActiveCurrency(currency);
  }
  return response.data;
};
