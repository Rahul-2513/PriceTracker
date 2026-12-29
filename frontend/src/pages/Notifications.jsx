import { useCallback, useEffect, useState } from "react";
import DashboardLayout from "../layouts/DashboardLayout";
import ProductImage from "../components/ui/ProductImage";
import { showSuccessToast, showErrorToast } from "../components/ui/Toast";
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
} from "../utils/notificationApi";
import { formatPrice, getActiveCurrency } from "../utils/currency";

const TYPE_META = {
  TARGET_PRICE_REACHED: {
    label: "Target reached",
    badge: "bg-emerald-50 border-emerald-200 text-emerald-700",
    cardBorder: "border-emerald-200/80",
  },
  PRICE_DROP: {
    label: "Price drop",
    badge: "bg-emerald-50 border-emerald-200 text-emerald-700",
    cardBorder: "border-emerald-200/80",
  },
  BACK_IN_STOCK: {
    label: "Back in stock",
    badge: "bg-indigo-50 border-indigo-200 text-indigo-700",
    cardBorder: "border-indigo-200/80",
  },
  OUT_OF_STOCK: {
    label: "Out of stock",
    badge: "bg-rose-50 border-rose-200 text-rose-700",
    cardBorder: "border-rose-200/80",
  },
  SCRAPING_FAILURE: {
    label: "Check failed",
    badge: "bg-amber-50 border-amber-200 text-amber-700",
    cardBorder: "border-amber-200/80",
  },
};

function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filterUnread, setFilterUnread] = useState(false);
  const [error, setError] = useState("");
  const [currency, setCurrency] = useState(getActiveCurrency);

  useEffect(() => {
    const onCurrencyChange = (e) => setCurrency(e.detail || getActiveCurrency());
    window.addEventListener("spt-currency-change", onCurrencyChange);
    return () => window.removeEventListener("spt-currency-change", onCurrencyChange);
  }, []);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await getNotifications({ unreadOnly: filterUnread, limit: 50 });
      const data = response.data || {};
      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
      setUnreadCount(typeof data.unreadCount === "number" ? data.unreadCount : 0);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load notifications.");
    } finally {
      setLoading(false);
    }
  }, [filterUnread]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id) => {
    try {
      await markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      showErrorToast(err.response?.data?.message || "Failed to mark notification as read");
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      showSuccessToast("All notifications marked as read");
    } catch (err) {
      showErrorToast(err.response?.data?.message || "Failed to mark all as read");
    }
  };

  const handleDelete = async (id) => {
    try {
      const target = notifications.find((n) => n.id === id);
      await deleteNotification(id);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      if (target && !target.isRead) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
      showSuccessToast("Notification deleted");
    } catch (err) {
      showErrorToast(err.response?.data?.message || "Failed to delete notification");
    }
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  return (
    <DashboardLayout>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Alerts &amp; Notifications
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            {unreadCount} unread · {notifications.length} shown
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-lg bg-zinc-100 border border-zinc-200/80">
            <button
              type="button"
              onClick={() => setFilterUnread(false)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                !filterUnread ? "bg-white text-zinc-950 shadow-xs" : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilterUnread(true)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                filterUnread ? "bg-white text-zinc-950 shadow-xs" : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="px-3.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer"
            >
              Mark all read
            </button>
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-6 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="bg-white rounded-2xl border border-zinc-200/80 p-5 animate-pulse flex gap-4">
              <div className="w-16 h-16 rounded-xl bg-zinc-100 shrink-0" />
              <div className="flex-1 space-y-2.5">
                <div className="h-4 bg-zinc-100 rounded w-1/2" />
                <div className="h-3 bg-zinc-100 rounded w-1/4" />
                <div className="h-3 bg-zinc-100 rounded w-1/3" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && notifications.length === 0 && (
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-14 text-center shadow-xs">
          <div className="w-12 h-12 rounded-xl bg-zinc-100 text-zinc-400 mx-auto mb-4 flex items-center justify-center">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
            </svg>
          </div>
          <h3 className="text-base font-semibold text-zinc-900 mb-1.5">
            {filterUnread ? "No unread notifications" : "No notifications yet"}
          </h3>
          <p className="text-sm text-zinc-500 max-w-sm mx-auto">
            When your tracked products reach target prices or change availability, alerts will appear here.
          </p>
        </div>
      )}

      {/* Notifications Feed */}
      {!loading && notifications.length > 0 && (
        <div className="space-y-3">
          {notifications.map((item) => {
            const meta = TYPE_META[item.type] || TYPE_META.PRICE_DROP;
            const productUrl = item.productUrl || item.product?.url;

            return (
              <div
                key={item.id}
                className={`bg-white rounded-2xl border p-5 shadow-xs transition-all ${
                  item.isRead ? "border-zinc-200/70 opacity-90" : `${meta.cardBorder} ring-1 ring-indigo-500/10`
                }`}
              >
                <div className="flex flex-col sm:flex-row gap-4">
                  {/* Product Image */}
                  <div className="w-16 h-16 rounded-xl border border-zinc-100 bg-zinc-50 shrink-0 p-2 flex items-center justify-center">
                    <ProductImage
                      src={item.product?.imageUrl}
                      alt={item.product?.title || item.title}
                      className="w-full h-full object-contain"
                      placeholderClassName="w-6 h-6 text-zinc-300"
                    />
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3 mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        {!item.isRead && (
                          <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" aria-label="Unread" />
                        )}
                        <h3 className="text-sm font-semibold text-zinc-900 line-clamp-1">
                          {item.title}
                        </h3>
                      </div>
                      <span className="text-xs text-zinc-400 whitespace-nowrap">
                        {formatDate(item.createdAt)}
                      </span>
                    </div>

                    <p className="text-sm text-zinc-600 mb-3 leading-relaxed">
                      {item.message}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${meta.badge}`}>
                        {meta.label}
                      </span>
                      {item.product?.platform && (
                        <span className="text-xs text-zinc-500">{item.product.platform}</span>
                      )}
                      {item.emailStatus === "SENT" && (
                        <span className="px-2 py-0.5 rounded-full bg-zinc-100 border border-zinc-200 text-[10px] font-medium text-zinc-600">
                          Email sent
                        </span>
                      )}
                      {item.emailStatus === "FAILED" && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[10px] font-medium text-rose-700">
                          Email failed
                        </span>
                      )}
                    </div>

                    {(item.previousPrice !== null || item.currentPrice !== null || item.targetPrice !== null) && (
                      <div className="flex flex-wrap items-center gap-5 text-xs mb-4">
                        {item.previousPrice !== null && (
                          <div>
                            <span className="text-zinc-500">Previous: </span>
                            <span className="line-through text-zinc-600 tabular-nums">
                              {formatPrice(item.previousPrice, item.product?.currency || "INR", currency)}
                            </span>
                          </div>
                        )}
                        {item.currentPrice !== null && (
                          <div>
                            <span className="text-zinc-500">Current: </span>
                            <span className="font-semibold text-zinc-950 tabular-nums">
                              {formatPrice(item.currentPrice, item.product?.currency || "INR", currency)}
                            </span>
                          </div>
                        )}
                        {item.targetPrice !== null && (
                          <div>
                            <span className="text-zinc-500">Target: </span>
                            <span className="font-semibold text-emerald-600 tabular-nums">
                              {formatPrice(item.targetPrice, item.product?.currency || "INR", currency)}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {productUrl && (
                        <a
                          href={productUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium transition-colors"
                        >
                          View product
                        </a>
                      )}
                      {!item.isRead && (
                        <button
                          type="button"
                          onClick={() => handleMarkRead(item.id)}
                          className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer"
                        >
                          Mark read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}

export default Notifications;
