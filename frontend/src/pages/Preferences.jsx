import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import DashboardLayout from "../layouts/DashboardLayout";
import { showSuccessToast, showErrorToast } from "../components/ui/Toast";
import {
  DEFAULT_PREFERENCES,
  applyTheme,
  clearLegacyLocalPreferences,
  getPreferences,
  readLegacyLocalPreferences,
  updatePreferences,
} from "../utils/preferencesApi";

function Preferences() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [savedNotice, setSavedNotice] = useState("");

  useEffect(() => {
    let isMounted = true;

    const loadUserAndPreferences = async () => {
      try {
        const cachedUser = localStorage.getItem("user");
        if (cachedUser && isMounted) {
          setUser(JSON.parse(cachedUser));
        }

        // Fetch authoritative preferences from PostgreSQL backend
        const data = await getPreferences();
        let activePrefs = data.preferences || DEFAULT_PREFERENCES;

        // Safe one-time migration from legacy localStorage if server has no saved prefs yet
        if (data.isDefault) {
          const legacy = readLegacyLocalPreferences();
          if (legacy) {
            try {
              const migrated = await updatePreferences(legacy);
              activePrefs = migrated.preferences || activePrefs;
              clearLegacyLocalPreferences();
            } catch (migrationErr) {
              console.warn("Legacy preference migration skipped:", migrationErr);
            }
          } else {
            clearLegacyLocalPreferences();
          }
        } else {
          // Server preferences already exist — server is authoritative
          clearLegacyLocalPreferences();
        }

        if (isMounted) {
          setPreferences(activePrefs);
          applyTheme(activePrefs.theme);
          setError("");
        }
      } catch (err) {
        console.error("Failed to load preferences:", err);
        if (isMounted) {
          setError(err.response?.data?.message || "Failed to load preferences from the server.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadUserAndPreferences();
    return () => {
      isMounted = false;
    };
  }, []);

  const persistUpdate = async (partialUpdate, optimisticNext, successMessage) => {
    const previous = preferences;
    setPreferences(optimisticNext);
    setError("");
    setSavedNotice("");
    setSaving(true);

    if (partialUpdate.theme) {
      applyTheme(partialUpdate.theme);
    }

    try {
      const result = await updatePreferences(partialUpdate);
      const serverPrefs = result.preferences || optimisticNext;
      setPreferences(serverPrefs);
      applyTheme(serverPrefs.theme);
      setSavedNotice("Synced with your account");
      if (successMessage) {
        showSuccessToast(successMessage);
      }
    } catch (err) {
      // Roll back optimistic change on failure to prevent losing accurate state
      setPreferences(previous);
      if (partialUpdate.theme) {
        applyTheme(previous.theme);
      }
      const message = err.response?.data?.message || "Failed to save preferences. Please try again.";
      setError(message);
      showErrorToast(message);
    } finally {
      setSaving(false);
    }
  };

  const handleNotificationToggle = (key) => {
    const nextValue = !preferences.notifications[key];
    const optimisticNext = {
      ...preferences,
      notifications: {
        ...preferences.notifications,
        [key]: nextValue,
      },
    };
    persistUpdate(
      { notifications: { [key]: nextValue } },
      optimisticNext
    );
  };

  const handleThemeChange = (nextTheme) => {
    if (nextTheme === preferences.theme) return;
    const optimisticNext = {
      ...preferences,
      theme: nextTheme,
    };
    persistUpdate(
      { theme: nextTheme },
      optimisticNext,
      `Switched to ${nextTheme} mode`
    );
  };

  const handleDisplayChange = (key, value) => {
    const optimisticNext = {
      ...preferences,
      display: {
        ...preferences.display,
        [key]: value,
      },
    };
    persistUpdate(
      { display: { [key]: value } },
      optimisticNext
    );
  };

  const handleSaveAll = (e) => {
    e.preventDefault();
    persistUpdate(preferences, preferences, "Preferences saved to your account.");
  };

  const handleLogout = () => {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("user");
    navigate("/login");
  };

  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const notificationItems = [
    {
      key: "priceDrop",
      title: "Price-drop alerts",
      description: "Get alerted when a tracked product hits your target price.",
    },
    {
      key: "outOfStock",
      title: "Out-of-stock alerts",
      description: "Notify when a store explicitly confirms an item is unavailable.",
    },
    {
      key: "backInStock",
      title: "Back-in-stock alerts",
      description: "Save your preference for when unavailable items return.",
    },
    {
      key: "email",
      title: "Email notifications",
      description: "Preference stored for email delivery when configured.",
    },
    {
      key: "push",
      title: "Push notifications",
      description: "Preference stored for push delivery when configured.",
    },
  ];

  return (
    <DashboardLayout>
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
              Preferences
            </h1>
            <p className="text-sm text-zinc-500 mt-0.5">
              Synced across all your devices with your account.
            </p>
          </div>
          {savedNotice && !saving && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium self-start sm:self-auto">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {savedNotice}
            </span>
          )}
          {saving && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-100 border border-zinc-200 text-zinc-600 text-xs font-medium self-start sm:self-auto">
              <span className="w-2.5 h-2.5 border-2 border-zinc-300 border-t-indigo-600 rounded-full animate-spin" />
              Saving...
            </span>
          )}
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mb-6 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700 flex items-center gap-2.5">
            <svg className="w-4 h-4 text-rose-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
            </svg>
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="space-y-6">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="bg-white rounded-2xl border border-zinc-200/80 p-6 animate-pulse space-y-4">
                <div className="h-4 w-1/4 bg-zinc-100 rounded" />
                <div className="h-12 bg-zinc-100 rounded-xl" />
                <div className="h-12 bg-zinc-100 rounded-xl" />
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Profile Information */}
            <section className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs overflow-hidden">
              <div className="px-6 py-4 border-b border-zinc-100">
                <h2 className="text-sm font-semibold text-zinc-900">Profile &amp; account</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Loaded from your authenticated session
                </p>
              </div>
              <div className="p-6 space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-indigo-600 text-white text-base font-semibold flex items-center justify-center shrink-0">
                    {(user?.name || user?.username || user?.email || "U").charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-zinc-900 truncate">
                      {user?.name || user?.username || "User"}
                    </p>
                    <p className="text-xs text-zinc-500 truncate">{user?.email || "No email on file"}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="rounded-xl bg-zinc-50 border border-zinc-200/70 p-3.5">
                    <p className="text-[11px] font-medium text-zinc-500">Username</p>
                    <p className="text-sm font-medium text-zinc-900 mt-0.5">
                      {user?.username || "Not set"}
                    </p>
                  </div>
                  <div className="rounded-xl bg-zinc-50 border border-zinc-200/70 p-3.5">
                    <p className="text-[11px] font-medium text-zinc-500">Email address</p>
                    <p className="text-sm font-medium text-zinc-900 mt-0.5 truncate">
                      {user?.email || "Not set"}
                    </p>
                  </div>
                  {memberSince && (
                    <div className="rounded-xl bg-zinc-50 border border-zinc-200/70 p-3.5">
                      <p className="text-[11px] font-medium text-zinc-500">Member since</p>
                      <p className="text-sm font-medium text-zinc-900 mt-0.5">{memberSince}</p>
                    </div>
                  )}
                  <div className="rounded-xl bg-zinc-50 border border-zinc-200/70 p-3.5">
                    <p className="text-[11px] font-medium text-zinc-500">Sign-in method</p>
                    <p className="text-sm font-medium text-zinc-900 mt-0.5">
                      {user?.googleId ? "Google OAuth" : "Email & Password"}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Preferences Form */}
            <form onSubmit={handleSaveAll} className="space-y-6">
              {/* Notification Preferences */}
              <section className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs overflow-hidden">
                <div className="px-6 py-4 border-b border-zinc-100">
                  <h2 className="text-sm font-semibold text-zinc-900">Notification preferences</h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Changes are automatically saved to your account
                  </p>
                </div>

                <div className="divide-y divide-zinc-100">
                  {notificationItems.map((item) => (
                    <div key={item.key} className="px-6 py-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-zinc-900">{item.title}</p>
                        <p className="text-xs text-zinc-500 mt-0.5">{item.description}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={preferences.notifications[item.key]}
                        disabled={saving}
                        onClick={() => handleNotificationToggle(item.key)}
                        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-60 ${
                          preferences.notifications[item.key] ? "bg-indigo-600" : "bg-zinc-200"
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                            preferences.notifications[item.key] ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              {/* Appearance & Display */}
              <section className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs overflow-hidden">
                <div className="px-6 py-4 border-b border-zinc-100">
                  <h2 className="text-sm font-semibold text-zinc-900">Appearance &amp; display</h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Customize how Smart Price Tracker looks across devices
                  </p>
                </div>

                <div className="divide-y divide-zinc-100">
                  {/* Theme Toggle */}
                  <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-zinc-900">Theme</p>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Choose between light and dark mode.
                      </p>
                    </div>
                    <div className="inline-flex p-1 rounded-lg bg-zinc-100 border border-zinc-200/80 self-start sm:self-auto" role="group" aria-label="Theme selection">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleThemeChange("light")}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer disabled:opacity-60 ${
                          preferences.theme === "light"
                            ? "bg-white text-zinc-950 shadow-xs"
                            : "text-zinc-600 hover:text-zinc-900"
                        }`}
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z" />
                        </svg>
                        Light
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleThemeChange("dark")}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer disabled:opacity-60 ${
                          preferences.theme === "dark"
                            ? "bg-white text-zinc-950 shadow-xs"
                            : "text-zinc-600 hover:text-zinc-900"
                        }`}
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z" />
                        </svg>
                        Dark
                      </button>
                    </div>
                  </div>

                  {/* Display Currency */}
                  <div className="px-6 py-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-zinc-900">Preferred currency</p>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Saved with your account display settings.
                      </p>
                    </div>
                    <select
                      value={preferences.display.currency}
                      disabled={saving}
                      onChange={(e) => handleDisplayChange("currency", e.target.value)}
                      className="h-9 px-3 rounded-lg border border-zinc-200 bg-white text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer disabled:opacity-60"
                    >
                      <option value="INR">INR (₹)</option>
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="GBP">GBP (£)</option>
                    </select>
                  </div>

                  {/* Compact View */}
                  <div className="px-6 py-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-zinc-900">Compact view</p>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Store your preference for denser product listings.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={preferences.display.compactView}
                      disabled={saving}
                      onClick={() => handleDisplayChange("compactView", !preferences.display.compactView)}
                      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-60 ${
                        preferences.display.compactView ? "bg-indigo-600" : "bg-zinc-200"
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                          preferences.display.compactView ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </section>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save preferences"}
                </button>
              </div>
            </form>

            {/* Account Actions */}
            <section className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs overflow-hidden">
              <div className="px-6 py-4 border-b border-zinc-100">
                <h2 className="text-sm font-semibold text-zinc-900">Account</h2>
              </div>
              <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4 text-xs text-zinc-500">
                  <Link to="/privacy" className="hover:text-zinc-900 underline-offset-2 hover:underline">
                    Privacy Policy
                  </Link>
                  <Link to="/terms" className="hover:text-zinc-900 underline-offset-2 hover:underline">
                    Terms &amp; Conditions
                  </Link>
                </div>
                <button
                  onClick={handleLogout}
                  className="px-4 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-medium transition-colors cursor-pointer"
                >
                  Log out
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default Preferences;
