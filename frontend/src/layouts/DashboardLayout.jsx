import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useLocation } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import axios from "axios";
import { showSuccessToast, showErrorToast } from "../components/ui/Toast";
import { searchCrossPlatform, scrapeNewProduct, scrapeMultiPlatform, clearScrapedProduct } from "../store/scraperSlice";
import { fetchProducts } from "../store/productSlice";
import FindSimilarProductsModal from "../components/products/FindSimilarProductsModal";
import ProductImage from "../components/ui/ProductImage";
import { applyTheme, getPreferences } from "../utils/preferencesApi";
import { formatPrice, formatProductPrice, getActiveCurrency, isExplicitlyOutOfStock } from "../utils/currency";

function DashboardLayout({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();

  // Redux state
  const { scrapedProduct, scrapedProducts, searchResults, scraping, error: scrapeError } = useSelector((state) => state.scraper);

  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("home");
  const [searchInput, setSearchInput] = useState("");
  const [showUrlModal, setShowUrlModal] = useState(false);
  const [detectedUrl, setDetectedUrl] = useState("");
  const [multiPlatformMode, setMultiPlatformMode] = useState(false);
  const [platformUrls, setPlatformUrls] = useState({
    amazon: "",
    flipkart: "",
    ebay: ""
  });
  const [showFindSimilarModal, setShowFindSimilarModal] = useState(false);
  const [productForSimilar, setProductForSimilar] = useState(null);
  const [currency, setCurrency] = useState(getActiveCurrency);

  useEffect(() => {
    const onCurrencyChange = (e) => setCurrency(e.detail || getActiveCurrency());
    window.addEventListener("spt-currency-change", onCurrencyChange);
    return () => window.removeEventListener("spt-currency-change", onCurrencyChange);
  }, []);

  // Sync activeTab with current route
  useEffect(() => {
    if (location.pathname === '/dashboard') {
      setActiveTab('home');
    } else if (location.pathname === '/trackers') {
      setActiveTab('trackers');
    } else if (location.pathname === '/chat') {
      setActiveTab('schedule');
    } else if (location.pathname === '/library') {
      setActiveTab('library');
    } else if (location.pathname === '/notifications') {
      setActiveTab('notifications');
    } else if (location.pathname === '/preferences') {
      setActiveTab('preferences');
    } else if (location.pathname === '/intelligence') {
      setActiveTab('intelligence');
    } else if (location.pathname === '/admin') {
      setActiveTab('admin');
    }
  }, [location.pathname]);

  // Handle search input change and detect URLs
  const handleSearchChange = (e) => {
    const value = e.target.value;
    setSearchInput(value);
  };

  // Handle search execution (button click or Enter key)
  const handleSearch = async () => {
    const value = searchInput.trim();

    if (value) {
      setDetectedUrl(value);
      setShowUrlModal(true);
      setMultiPlatformMode(false);

      dispatch(clearScrapedProduct());

      const result = await dispatch(searchCrossPlatform({ url: value }));

      if (searchCrossPlatform.fulfilled.match(result)) {
        showSuccessToast('Products found across platforms!');
      } else {
        showErrorToast(result.payload || 'Failed to search product');
      }
    }
  };

  // Handle multi-platform scraping
  const handleMultiPlatformScrape = async () => {
    const urls = Object.values(platformUrls).filter(url => url.trim());

    if (urls.length === 0) {
      showErrorToast('Please enter at least one product URL');
      return;
    }

    setShowUrlModal(true);
    dispatch(clearScrapedProduct());

    const result = await dispatch(scrapeMultiPlatform(urls));

    if (scrapeMultiPlatform.fulfilled.match(result)) {
      showSuccessToast(`Products scraped from ${result.payload.totalScraped} platform(s)!`);
    } else {
      showErrorToast(result.payload || 'Failed to scrape products');
    }
  };

  // Handle Enter key press
  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  // Handle adding product to tracker
  const handleTrackProduct = async () => {
    if (scrapedProduct && scrapedProduct.url) {
      try {
        const result = await dispatch(scrapeNewProduct(scrapedProduct.url));

        if (result.error) {
          showErrorToast('Failed to track product. Please try again.');
          return;
        }

        await dispatch(fetchProducts());

        showSuccessToast(`${scrapedProduct.title} is now being tracked! You'll be notified when price drops.`);

        setTimeout(() => {
          handleCloseModal();
          navigate('/trackers');
        }, 500);
      } catch (error) {
        console.error('Error tracking product:', error);
        showErrorToast('Failed to track product. Please try again.');
      }
    }
  };

  // Handle find similar products
  const handleFindSimilar = (product) => {
    setProductForSimilar(product);
    setShowFindSimilarModal(true);
  };

  // Close modal and reset
  const handleCloseModal = () => {
    setShowUrlModal(false);
    setSearchInput("");
    setDetectedUrl("");
    setMultiPlatformMode(false);
    setPlatformUrls({ amazon: "", flipkart: "", ebay: "" });
    dispatch(clearScrapedProduct());
  };

  useEffect(() => {
    const fetchUserData = async () => {
      const token = localStorage.getItem("accessToken");

      if (!token) {
        navigate("/login");
        return;
      }

      const cachedUser = localStorage.getItem("user");
      if (cachedUser) {
        try {
          setUser(JSON.parse(cachedUser));
          setIsLoading(false);
          return;
        } catch (error) {
          console.error("Error parsing cached user data:", error);
        }
      }

      try {
        const response = await axios.get(
          '/auth/me',
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            withCredentials: true,
            baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
          }
        );

        const userData = response.data.data.user;
        setUser(userData);
        localStorage.setItem("user", JSON.stringify(userData));
      } catch (error) {
        console.error("Error fetching user data:", error);
        localStorage.removeItem("accessToken");
        localStorage.removeItem("user");
        navigate("/login");
      } finally {
        setIsLoading(false);
      }
    };

    fetchUserData();
  }, [navigate]);

  // Sync theme preference from server for cross-device consistency
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    getPreferences()
      .then((data) => {
        if (active && data?.preferences?.theme) {
          applyTheme(data.preferences.theme);
        }
      })
      .catch(() => {
        // Non-blocking: keep cached theme if offline
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const handleLogout = async () => {
    try {
      await axios.post(
        '/auth/logout',
        {},
        {
          withCredentials: true,
          baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
        }
      );
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      localStorage.removeItem("user");
      localStorage.removeItem("accessToken");
      navigate("/login");
    }
  };

  const getPlatformBadgeClass = (platform) => {
    if (platform === 'Amazon') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (platform === 'Flipkart') return 'bg-blue-50 text-blue-700 border-blue-200';
    if (platform === 'eBay') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    return 'bg-zinc-100 text-zinc-700 border-zinc-200';
  };

  const navItems = [
    {
      id: "home",
      label: "Overview",
      path: "/dashboard",
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 12 8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
        </svg>
      ),
    },
    {
      id: "trackers",
      label: "Trackers",
      path: "/trackers",
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
        </svg>
      ),
    },
    {
      id: "notifications",
      label: "Alerts & Notifications",
      path: "/notifications",
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
        </svg>
      ),
    },
    {
      id: "schedule",
      label: "Chat",
      path: "/chat",
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 9.75a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41 20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z" />
        </svg>
      ),
    },
    {
      id: "intelligence",
      label: "AI Intelligence",
      path: "/intelligence",
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />
        </svg>
      ),
    },
    ...(user?.role === "ADMIN" ? [{
      id: "admin",
      label: "Admin Monitor",
      path: "/admin",
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
        </svg>
      ),
    }] : []),
    {
      id: "library",
      label: "Library",
      path: "/library",
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" />
        </svg>
      ),
    },
  ];

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-zinc-200 border-t-indigo-600 rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-sm font-medium text-zinc-500">Loading your workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const userInitial = (user?.username || user?.name || "U").charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-zinc-50 flex">
      {/* Sidebar - Desktop */}
      <aside className="hidden md:flex fixed left-0 top-0 h-screen w-60 bg-white border-r border-zinc-200/80 flex-col z-40">
        {/* Brand */}
        <div className="h-16 px-5 flex items-center border-b border-zinc-100">
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2.5 cursor-pointer group"
          >
            <div className="w-7 h-7 rounded-lg bg-zinc-900 flex items-center justify-center group-hover:bg-indigo-600 transition-colors">
              <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18 9 11.25l4.306 4.306a11.95 11.95 0 0 1 5.814-5.518l2.74-1.22m0 0-5.94-2.281m5.94 2.28-2.28 5.941" />
              </svg>
            </div>
            <span className="text-[14px] font-semibold tracking-tight text-zinc-900">
              Price Tracker
            </span>
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto custom-scrollbar" aria-label="Dashboard">
          <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Workspace
          </p>
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  navigate(item.path);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                  isActive
                    ? "bg-zinc-100 text-zinc-950"
                    : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                }`}
              >
                <span className={isActive ? "text-indigo-600" : "text-zinc-400"}>
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Profile & Actions */}
        <div className="p-3 border-t border-zinc-100 space-y-1">
          <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-zinc-50/80 mb-1.5">
            <div className="w-8 h-8 rounded-full bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {userInitial}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-medium text-zinc-900 truncate">
                {user?.username || user?.name || "User"}
              </p>
              <p className="text-[11px] text-zinc-500 truncate">
                {user?.email || "Smart Shopper"}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              setActiveTab("preferences");
              navigate("/preferences");
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
              activeTab === "preferences"
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
            }`}
          >
            <svg className="w-4 h-4 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
            </svg>
            <span>Preferences</span>
          </button>

          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-zinc-600 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9" />
            </svg>
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="md:ml-60 flex-1 flex flex-col min-h-screen min-w-0">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/85 backdrop-blur-md border-b border-zinc-200/80 px-4 sm:px-6 flex items-center gap-3">
          {/* Mobile Brand Dot */}
          <button
            onClick={() => navigate('/dashboard')}
            className="md:hidden w-8 h-8 rounded-lg bg-zinc-900 flex items-center justify-center shrink-0"
            aria-label="Dashboard Home"
          >
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18 9 11.25l4.306 4.306a11.95 11.95 0 0 1 5.814-5.518l2.74-1.22m0 0-5.94-2.281m5.94 2.28-2.28 5.941" />
            </svg>
          </button>

          {/* Search Input */}
          <div className="flex-1 max-w-2xl flex items-center gap-2">
            <div className="flex-1 relative">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.8}
                stroke="currentColor"
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
              </svg>
              <input
                type="text"
                value={searchInput}
                onChange={handleSearchChange}
                onKeyPress={handleKeyPress}
                placeholder="Paste Amazon, Flipkart, or eBay product URL..."
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-zinc-50 border border-zinc-200 text-sm text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              />
            </div>
            <button
              onClick={handleSearch}
              className="h-9 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors cursor-pointer shrink-0 shadow-xs"
            >
              Search
            </button>
          </div>

          {/* Right Header Utilities */}
          <div className="hidden sm:flex items-center gap-2 ml-auto">
            <button
              onClick={() => navigate('/notifications')}
              className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                activeTab === 'notifications'
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-600'
                  : 'bg-white border-zinc-200 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50'
              }`}
              title="Notifications"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
              </svg>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <div className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 md:pb-8 max-w-[1400px] w-full mx-auto">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-zinc-200 z-50 flex">
        <button
          onClick={() => {
            setActiveTab('home');
            navigate('/dashboard');
          }}
          className={`flex-1 flex flex-col items-center justify-center py-2.5 gap-1 text-[11px] font-medium transition-colors ${
            activeTab === "home" ? "text-indigo-600" : "text-zinc-500"
          }`}
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 12 8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
          </svg>
          Home
        </button>

        <button
          onClick={() => {
            setActiveTab('trackers');
            navigate('/trackers');
          }}
          className={`flex-1 flex flex-col items-center justify-center py-2.5 gap-1 text-[11px] font-medium transition-colors ${
            activeTab === "trackers" ? "text-indigo-600" : "text-zinc-500"
          }`}
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
          </svg>
          Trackers
        </button>

        <button
          onClick={() => {
            setActiveTab('notifications');
            navigate('/notifications');
          }}
          className={`flex-1 flex flex-col items-center justify-center py-2.5 gap-1 text-[11px] font-medium transition-colors ${
            activeTab === "notifications" ? "text-indigo-600" : "text-zinc-500"
          }`}
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
          </svg>
          Alerts
        </button>

        <button
          onClick={() => {
            setActiveTab("library");
            navigate('/library');
          }}
          className={`flex-1 flex flex-col items-center justify-center py-2.5 gap-1 text-[11px] font-medium transition-colors ${
            activeTab === "library" ? "text-indigo-600" : "text-zinc-500"
          }`}
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" />
          </svg>
          Library
        </button>

        <button
          onClick={handleLogout}
          className="flex-1 flex flex-col items-center justify-center py-2.5 gap-1 text-[11px] font-medium text-zinc-500 hover:text-rose-600 transition-colors"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9" />
          </svg>
          Logout
        </button>
      </nav>

      {/* URL Modal Popup (rendered in document.body portal to escape sidebar/header stacking contexts) */}
      {showUrlModal && createPortal(
        <div
          className="fixed inset-0 bg-zinc-950/45 backdrop-blur-xs flex items-center justify-center z-[100] p-3 sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseModal();
          }}
        >
          <div className="bg-white rounded-2xl border border-zinc-200 max-w-4xl w-full max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col shadow-2xl animate-dialog-enter overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between shrink-0 bg-white">
              <div>
                <h2 className="text-lg font-semibold text-zinc-900">Product lookup</h2>
                <p className="text-xs text-zinc-500">Extracted details and cross-platform matches</p>
              </div>
              <button
                onClick={handleCloseModal}
                className="w-8 h-8 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition-colors flex items-center justify-center cursor-pointer"
                aria-label="Close modal"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 flex-1 overflow-y-auto custom-scrollbar space-y-6">
              {!multiPlatformMode && detectedUrl && (
                <div>
                  <p className="text-xs font-medium text-zinc-500 mb-1.5">Source URL</p>
                  <div className="px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-lg break-all text-xs font-mono text-zinc-600">
                    {detectedUrl}
                  </div>
                </div>
              )}

              {/* Loading State */}
              {scraping && (
                <div className="text-center py-16">
                  <div className="w-10 h-10 border-2 border-zinc-200 border-t-indigo-600 rounded-full mx-auto mb-4 animate-spin"></div>
                  <p className="text-sm font-semibold text-zinc-900 mb-1">Extracting product information...</p>
                  <p className="text-xs text-zinc-500">Searching across supported stores</p>
                </div>
              )}

              {/* Error State */}
              {scrapeError && !scraping && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-8 text-center">
                  <div className="w-11 h-11 rounded-full bg-rose-100 text-rose-600 mx-auto mb-3 flex items-center justify-center">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                  </div>
                  <p className="text-sm font-semibold text-rose-900 mb-1">Scraping failed</p>
                  <p className="text-sm text-rose-700 mb-5">{scrapeError}</p>
                  <button
                    onClick={() => multiPlatformMode ? handleMultiPlatformScrape() : handleSearch()}
                    className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium transition-colors cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Single Product Display with Cross-Platform Results */}
              {!scraping && !scrapeError && scrapedProduct && (
                <div className="space-y-8">
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Product found
                      </span>
                    </div>

                    <div className="rounded-xl border border-zinc-200 p-5 bg-white shadow-xs">
                      <div className="flex flex-col sm:flex-row gap-6">
                        {/* Product Image */}
                        <div className="w-full sm:w-40 h-40 bg-zinc-50 rounded-xl border border-zinc-200/80 flex items-center justify-center shrink-0 p-3">
                          <ProductImage
                            src={scrapedProduct.imageUrl}
                            alt={scrapedProduct.title}
                            className="w-full h-full object-contain"
                            placeholderClassName="w-10 h-10 text-zinc-300"
                          />
                        </div>

                        {/* Product Details */}
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-2">
                            <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${getPlatformBadgeClass(scrapedProduct.platform)}`}>
                              {scrapedProduct.platform || 'Unknown Platform'}
                            </span>
                            {scrapedProduct.brand && (
                              <span className="text-xs text-zinc-500 font-medium">{scrapedProduct.brand}</span>
                            )}
                          </div>

                          <h4 className="text-lg font-semibold text-zinc-900 mb-3 leading-snug">
                            {scrapedProduct.title}
                          </h4>

                          <div className="flex flex-wrap items-baseline gap-3 mb-3">
                            <span className={`text-3xl font-bold tracking-tight tabular-nums ${isExplicitlyOutOfStock(scrapedProduct) ? 'text-rose-600' : 'text-zinc-950'}`}>
                              {formatProductPrice(scrapedProduct, currency)}
                            </span>
                            {scrapedProduct.originalPrice && scrapedProduct.currentPrice && scrapedProduct.originalPrice > scrapedProduct.currentPrice && (
                              <>
                                <span className="text-sm text-zinc-400 line-through tabular-nums">
                                  {formatPrice(scrapedProduct.originalPrice, scrapedProduct.currency || 'INR', currency)}
                                </span>
                                <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                  {Math.round(((scrapedProduct.originalPrice - scrapedProduct.currentPrice) / scrapedProduct.originalPrice) * 100)}% off
                                </span>
                              </>
                            )}
                          </div>

                          {scrapedProduct.rating && (
                            <div className="inline-flex items-center gap-1.5 text-xs text-zinc-600 bg-zinc-50 border border-zinc-200 rounded-md px-2 py-1">
                              <span className="text-amber-500">★</span>
                              <span className="font-semibold text-zinc-900">{scrapedProduct.rating}</span>
                              {scrapedProduct.reviewCount && (
                                <span className="text-zinc-500">
                                  ({scrapedProduct.reviewCount?.toLocaleString('en-IN')} reviews)
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="mt-5 pt-5 border-t border-zinc-100 flex flex-col sm:flex-row gap-2.5">
                        <button
                          onClick={handleTrackProduct}
                          className="flex-1 py-2.5 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors cursor-pointer"
                        >
                          Track this product
                        </button>
                        <button
                          onClick={() => handleFindSimilar(scrapedProduct)}
                          className="py-2.5 px-4 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 text-sm font-medium transition-colors cursor-pointer"
                        >
                          Find on other sites
                        </button>
                        <button
                          onClick={() => window.open(scrapedProduct.url, '_blank')}
                          className="py-2.5 px-4 rounded-lg bg-white hover:bg-zinc-50 text-zinc-700 border border-zinc-200 text-sm font-medium transition-colors cursor-pointer"
                        >
                          View original
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Similar Products from Other Platforms */}
                  {scrapedProducts && scrapedProducts.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900 mb-3">
                        Similar products on other platforms
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {scrapedProducts.map((product, index) => (
                          <div key={index} className="rounded-xl border border-zinc-200 p-4 bg-white hover:shadow-md transition-all flex flex-col">
                            <div className="mb-3">
                              <span className={`inline-block px-2 py-0.5 text-[11px] font-medium rounded-full border ${getPlatformBadgeClass(product.platform)}`}>
                                {product.platform || 'Unknown'}
                              </span>
                            </div>

                            <div className="w-full h-36 bg-zinc-50 rounded-lg border border-zinc-100 flex items-center justify-center mb-3 p-3">
                              <ProductImage
                                src={product.imageUrl}
                                alt={product.title}
                                className="w-full h-full object-contain"
                                placeholderClassName="w-8 h-8 text-zinc-300"
                              />
                            </div>

                            <h4 className="text-sm font-medium text-zinc-900 mb-2 line-clamp-2 leading-snug">
                              {product.title}
                            </h4>

                            <div className="mt-auto">
                              <div className="flex items-baseline gap-2 mb-3">
                                <span className={`text-lg font-bold tabular-nums ${isExplicitlyOutOfStock(product) ? 'text-rose-600' : 'text-zinc-950'}`}>
                                  {formatProductPrice(product, currency)}
                                </span>
                                {product.originalPrice && product.currentPrice && product.originalPrice > product.currentPrice && (
                                  <span className="text-xs text-zinc-400 line-through tabular-nums">
                                    {formatPrice(product.originalPrice, product.currency || 'INR', currency)}
                                  </span>
                                )}
                              </div>

                              <button
                                onClick={() => window.open(product.url, '_blank')}
                                className="w-full py-2 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium transition-colors cursor-pointer"
                              >
                                View on {product.platform}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Platform Search Links */}
                  {searchResults && searchResults.platformResults && searchResults.platformResults.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900 mb-3">
                        Search on other platforms
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {searchResults.platformResults.map((result, index) => (
                          <button
                            key={index}
                            onClick={() => window.open(result.searchUrl, '_blank')}
                            className="p-3.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-left transition-colors cursor-pointer"
                          >
                            <div className="text-sm font-semibold text-zinc-900">
                              Search on {result.platform}
                            </div>
                            {result.totalFound > 0 && (
                              <span className="block text-xs text-zinc-500 mt-0.5">
                                {result.totalFound} products found
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Empty/Initial State */}
              {!scraping && !scrapeError && !scrapedProduct && (
                <div className="text-center py-14">
                  <div className="w-12 h-12 rounded-xl bg-zinc-100 text-zinc-400 mx-auto mb-3 flex items-center justify-center">
                    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
                    </svg>
                  </div>
                  <p className="text-sm font-medium text-zinc-700">
                    {multiPlatformMode ? 'Enter URLs to compare' : 'Waiting for a product URL'}
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="border-t border-zinc-100 px-6 py-3.5 bg-zinc-50/70 flex justify-end shrink-0">
              <button
                onClick={handleCloseModal}
                className="px-4 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-medium text-zinc-700 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Find Similar Products Modal */}
      {showFindSimilarModal && productForSimilar && (
        <FindSimilarProductsModal
          product={productForSimilar}
          isOpen={showFindSimilarModal}
          onClose={() => {
            setShowFindSimilarModal(false);
            setProductForSimilar(null);
          }}
        />
      )}
    </div>
  );
}

export default DashboardLayout;
