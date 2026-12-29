import { useState } from "react";
import { createPortal } from "react-dom";
import DashboardLayout from "../layouts/DashboardLayout";

function Library() {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedArticle, setSelectedArticle] = useState(null);

  const libraryItems = [
    {
      id: 1,
      title: "Price Tracking Guide",
      category: "Guides",
      description: "Learn how to effectively track prices and set up alerts for maximum savings.",
      icon: "📖",
      date: "2026-02-01",
      status: "New",
      content: [
        "Paste any supported product URL from Amazon, Flipkart, or eBay into the search bar at the top of your dashboard.",
        "Once the product is fetched, add it to your Trackers and set a target price lower than the current price.",
        "Our scheduler periodically checks tracked items in the background and flags matching drops under Alerts & Notifications."
      ]
    },
    {
      id: 2,
      title: "Best Shopping Practices",
      category: "Tips",
      description: "Discover the best times to buy and how to identify genuine deals vs marketing tricks.",
      icon: "💡",
      date: "2026-01-28",
      status: null,
      content: [
        "Compare the current price against the product's price history chart (highest, lowest, and average) before purchasing.",
        "Be cautious of inflated 'MRP' discounts — always look at the actual historical selling price.",
        "Use the 'Find on other sites' button to verify whether the same item is listed cheaper on another platform."
      ]
    },
    {
      id: 3,
      title: "E-commerce Platform Comparison",
      category: "Research",
      description: "Comprehensive analysis of pricing strategies across major e-commerce platforms.",
      icon: "🔍",
      date: "2026-01-25",
      status: null,
      content: [
        "Smart Price Tracker currently supports Amazon, Flipkart, and eBay.",
        "Each store uses different dynamic pricing cycles and seller promotions, so identical products often differ by 5–20%.",
        "Cross-platform matching compares both product titles and images to surface similar listings with confidence scores."
      ]
    },
    {
      id: 4,
      title: "Privacy & Data Policy",
      category: "Policy",
      description: "Understand how we protect your data and ensure your privacy while tracking prices.",
      icon: "🔒",
      date: "2026-01-20",
      status: null,
      content: [
        "We store only the account information and product tracking preferences needed to deliver your dashboard and alerts.",
        "We do not sell your personal information. You can review full details anytime on the Privacy Policy page."
      ]
    },
    {
      id: 5,
      title: "API Documentation",
      category: "Technical",
      description: "Complete API reference for developers who want to integrate price tracking.",
      icon: "⚙️",
      date: "2026-01-15",
      status: null,
      content: [
        "The backend exposes REST endpoints under /api/v1/auth, /api/v1/products, /api/v1/scraper, and /api/v1/alerts.",
        "Protected routes require a valid JWT access token passed via cookie or Authorization Bearer header."
      ]
    },
    {
      id: 6,
      title: "Seasonal Shopping Calendar",
      category: "Tips",
      description: "Know when to buy what - a month-by-month guide to the best shopping periods.",
      icon: "📅",
      date: "2026-01-10",
      status: "Popular",
      content: [
        "Major electronics sales typically cluster around festive events, mid-year clearances, and new model launch windows.",
        "Add products to your tracker a few weeks ahead of major sale seasons so you have a real baseline price."
      ]
    },
    {
      id: 7,
      title: "Product Categories Explained",
      category: "Guides",
      description: "Understanding different product categories and their typical price patterns.",
      icon: "📦",
      date: "2026-01-05",
      status: null,
      content: [
        "Electronics tend to experience sharper drops right after a successor model launches.",
        "Fashion and seasonal goods fluctuate more frequently based on stock levels and end-of-season clearance."
      ]
    },
    {
      id: 8,
      title: "Coupon & Discount Codes",
      category: "Resources",
      description: "How to find and apply discount codes for additional savings on tracked products.",
      icon: "🎟️",
      date: "2025-12-28",
      status: "Popular",
      content: [
        "Bank offers, exchange bonuses, and platform coupons can stack on top of the listed price you see in the tracker.",
        "Always check the store's product page directly before checkout to confirm final payable price and availability."
      ]
    }
  ];

  const categories = ["All", "Guides", "Tips", "Research", "Policy", "Technical", "Resources"];

  const filteredItems = selectedCategory === "All"
    ? libraryItems
    : libraryItems.filter(item => item.category === selectedCategory);

  return (
    <DashboardLayout>
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
          Policy Library
        </h1>
        <p className="text-sm text-zinc-500 mt-0.5">
          Guides, tips, and reference documentation for smart price tracking.
        </p>
      </div>

      {/* Category Filter Pills */}
      <div className="mb-6 flex flex-wrap gap-2">
        {categories.map((category) => (
          <button
            key={category}
            onClick={() => setSelectedCategory(category)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer border ${
              selectedCategory === category
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50 hover:text-zinc-900'
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      {/* Library Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredItems.map((item) => (
          <div
            key={item.id}
            onClick={() => setSelectedArticle(item)}
            className="bg-white rounded-2xl border border-zinc-200/80 p-6 shadow-xs hover:shadow-md hover:border-zinc-300 transition-all duration-200 flex flex-col cursor-pointer group"
          >
            <div className="flex items-start justify-between mb-4">
              <div className="w-10 h-10 rounded-xl bg-zinc-50 border border-zinc-200/70 flex items-center justify-center text-lg">
                {item.icon}
              </div>
              {item.status && (
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                  item.status === "New"
                    ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                }`}>
                  {item.status}
                </span>
              )}
            </div>

            <span className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider mb-1.5">
              {item.category}
            </span>

            <h3 className="text-base font-semibold text-zinc-900 mb-2 group-hover:text-indigo-600 transition-colors">
              {item.title}
            </h3>

            <p className="text-sm text-zinc-600 leading-relaxed mb-5 flex-1">
              {item.description}
            </p>

            <div className="flex items-center justify-between pt-4 border-t border-zinc-100">
              <span className="text-xs text-zinc-400">{item.date}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedArticle(item);
                }}
                className="text-xs font-medium text-zinc-900 group-hover:text-indigo-600 transition-colors cursor-pointer"
              >
                Read article →
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Empty State */}
      {filteredItems.length === 0 && (
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-14 text-center shadow-xs">
          <p className="text-base font-semibold text-zinc-900 mb-1">No articles found</p>
          <p className="text-sm text-zinc-500">Try selecting a different category.</p>
        </div>
      )}

      {/* Article Reader Modal */}
      {selectedArticle && createPortal(
        <div
          className="fixed inset-0 bg-zinc-950/45 backdrop-blur-xs z-[110] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedArticle(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-zinc-200 max-w-xl w-full max-h-[calc(100dvh-2rem)] flex flex-col shadow-2xl animate-dialog-enter overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-zinc-50 border border-zinc-200/70 flex items-center justify-center text-lg shrink-0">
                  {selectedArticle.icon}
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-zinc-900 truncate">{selectedArticle.title}</h2>
                  <p className="text-xs text-zinc-500">
                    {selectedArticle.category} · {selectedArticle.date}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedArticle(null)}
                className="w-8 h-8 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label="Close article"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 custom-scrollbar">
              <p className="text-sm font-medium text-zinc-700 leading-relaxed">
                {selectedArticle.description}
              </p>
              <div className="border-t border-zinc-100 pt-4 space-y-3">
                {(selectedArticle.content || []).map((paragraph, idx) => (
                  <p key={idx} className="text-sm text-zinc-600 leading-relaxed">
                    {paragraph}
                  </p>
                ))}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-zinc-100 bg-zinc-50/70 flex justify-end shrink-0">
              <button
                onClick={() => setSelectedArticle(null)}
                className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </DashboardLayout>
  );
}

export default Library;
