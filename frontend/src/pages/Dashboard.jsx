import { useState, useEffect, useMemo } from "react";
import { useDispatch, useSelector } from 'react-redux';
import DashboardLayout from "../layouts/DashboardLayout";
import { showSuccessToast, showErrorToast } from "../components/ui/Toast";
import { fetchProducts, fetchProductStats, removeProduct, updateProductCategory } from '../store/productSlice';
import { fetchAlerts } from '../store/alertSlice';
import { fetchSupportedPlatforms, addToSearchHistory } from '../store/scraperSlice';
import AddProductModal from '../components/products/AddProductModal';
import SetAlertModal from '../components/products/SetAlertModal';
import RemoveProductModal from '../components/products/RemoveProductModal';
import FindSimilarProductsModal from '../components/products/FindSimilarProductsModal';
import ProductCard from '../components/products/ProductCard';
import PriceHistoryChart from '../components/products/PriceHistoryChart';
import ProductImage from '../components/ui/ProductImage';
import { formatPrice, formatProductPrice, getActiveCurrency, isExplicitlyOutOfStock } from '../utils/currency';
import { PRODUCT_CATEGORY_FILTERS, PRODUCT_CATEGORIES, resolveProductCategory } from '../utils/productCategory';

function Dashboard() {
  const dispatch = useDispatch();

  // Redux state
  const { products, loading, error, stats } = useSelector((state) => state.products);
  const { alerts } = useSelector((state) => state.alerts);
  const { scrapedProducts } = useSelector((state) => state.scraper);

  // User state from localStorage
  const user = JSON.parse(localStorage.getItem("user") || '{"name":"Smart Shopper"}');

  // Selected product state
  const [selectedProductForAlert, setSelectedProductForAlert] = useState(null);
  const [selectedProductForDetails, setSelectedProductForDetails] = useState(null);
  const [selectedProductForRemoval, setSelectedProductForRemoval] = useState(null);
  const [isAnimating, setIsAnimating] = useState(false);
  const [prefilledProductUrl, setPrefilledProductUrl] = useState(null);

  // Modal states
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [showSetAlertModal, setShowSetAlertModal] = useState(false);
  const [showRemoveModal, setShowRemoveModal] = useState(false);
  const [showFindSimilarModal, setShowFindSimilarModal] = useState(false);
  const [productForSimilar, setProductForSimilar] = useState(null);

  // Filter state (kept completely separate between Product Categories and Manage Products)
  const [selectedCategory, setSelectedCategory] = useState('Everything');
  const [selectedProductCategory, setSelectedProductCategory] = useState('All');
  const [updatingCategory, setUpdatingCategory] = useState(false);
  const [currency, setCurrency] = useState(getActiveCurrency);

  useEffect(() => {
    const onCurrencyChange = (e) => setCurrency(e.detail || getActiveCurrency());
    window.addEventListener('spt-currency-change', onCurrencyChange);
    return () => window.removeEventListener('spt-currency-change', onCurrencyChange);
  }, []);

  // Combine tracked products with scraped products (search history)
  const searchedProducts = useMemo(() => {
    const trackedProductUrls = new Set(products.map(p => p.url));

    const trackedWithFlag = products.map(p => ({
      ...p,
      isTracked: true,
      alert: alerts.find(alert => alert.productId === p.id && alert.active)
    }));

    const scrapedWithFlag = (scrapedProducts || [])
      .filter(p => !trackedProductUrls.has(p.url))
      .map(p => ({ ...p, isTracked: false, alert: null }));

    return [...trackedWithFlag, ...scrapedWithFlag].slice(0, 10);
  }, [products, scrapedProducts, alerts]);

  // Load data on mount
  useEffect(() => {
    dispatch(fetchProducts());
    dispatch(fetchProductStats());
    dispatch(fetchAlerts());
    dispatch(fetchSupportedPlatforms());
  }, [dispatch]);

  // Set first product as selected by default
  useEffect(() => {
    if (searchedProducts.length > 0 && !selectedProductForDetails) {
      setSelectedProductForDetails(searchedProducts[0]);
    }
  }, [searchedProducts, selectedProductForDetails]);

  // Handlers
  const handleSetPriceAlert = (product) => {
    setSelectedProductForAlert(product);
    setShowSetAlertModal(true);
  };

  const handleViewDetails = (product) => {
    setIsAnimating(true);
    setTimeout(() => {
      setSelectedProductForDetails(product);
      setIsAnimating(false);
    }, 120);
  };

  const handleProductAdded = () => {
    dispatch(fetchProducts());
    dispatch(fetchProductStats());
  };

  const handleRemoveProduct = async (productId) => {
    const product = products.find(p => p.id === productId);
    setSelectedProductForRemoval(product);
    setShowRemoveModal(true);
  };

  const confirmRemoveProduct = async () => {
    if (!selectedProductForRemoval) return;

    try {
      dispatch(addToSearchHistory(selectedProductForRemoval));

      await dispatch(removeProduct(selectedProductForRemoval.id)).unwrap();
      showSuccessToast('Product removed successfully!');
      dispatch(fetchProducts());
    } catch (error) {
      showErrorToast(error || 'Failed to remove product');
    } finally {
      setShowRemoveModal(false);
      setSelectedProductForRemoval(null);
    }
  };

  const handleFindSimilar = (product) => {
    setProductForSimilar(product);
    setShowFindSimilarModal(true);
  };

  const handleCategoryChange = async (productId, newCategory) => {
    if (!productId || !newCategory) return;
    setUpdatingCategory(true);
    try {
      const updated = await dispatch(updateProductCategory({ productId, category: newCategory })).unwrap();
      setSelectedProductForDetails((prev) =>
        prev && prev.id === productId ? { ...prev, ...updated } : prev
      );
      showSuccessToast(`Category updated to ${newCategory}`);
    } catch (err) {
      showErrorToast(err || 'Failed to update category');
    } finally {
      setUpdatingCategory(false);
    }
  };

  // Marketplace filter options for Manage Products (kept unchanged)
  const categories = ['Everything', ...new Set(products.map(p => p.platform))];

  // Filter products for Manage Products section by marketplace/platform
  const filteredProducts = selectedCategory === 'Everything'
    ? searchedProducts
    : searchedProducts.filter(p => p.platform === selectedCategory);

  // Separate Product Categories counts & filtered collection (all saved tracked products)
  const trackedProductsWithCategory = useMemo(
    () =>
      products.map((p) => ({
        ...p,
        isTracked: true,
        resolvedCategory: resolveProductCategory(p),
        alert: alerts.find((alert) => alert.productId === p.id && alert.active),
      })),
    [products, alerts]
  );

  const categoryCounts = useMemo(() => {
    const counts = { All: trackedProductsWithCategory.length };
    for (const cat of PRODUCT_CATEGORIES) {
      counts[cat] = 0;
    }
    for (const p of trackedProductsWithCategory) {
      const cat = PRODUCT_CATEGORIES.includes(p.resolvedCategory) ? p.resolvedCategory : 'General';
      counts[cat] = (counts[cat] || 0) + 1;
    }
    return counts;
  }, [trackedProductsWithCategory]);

  const categoryFilteredProducts = useMemo(
    () =>
      selectedProductCategory === 'All'
        ? trackedProductsWithCategory
        : trackedProductsWithCategory.filter((p) => p.resolvedCategory === selectedProductCategory),
    [trackedProductsWithCategory, selectedProductCategory]
  );

  const getPlatformBadgeClass = (platform) => {
    if (platform === 'Amazon') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (platform === 'Flipkart') return 'bg-blue-50 text-blue-700 border-blue-200';
    if (platform === 'eBay') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    return 'bg-zinc-100 text-zinc-700 border-zinc-200';
  };

  const activeAlertsCount = alerts.filter(a => a.active).length;
  const triggeredAlertsCount = alerts.filter(a => a.triggered || a.notified).length;
  const totalSavingsValue = stats?.totalSavings ?? 0;

  return (
    <DashboardLayout>
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Welcome back, {user?.name || user?.username || "there"}
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Monitor tracked products, price history, and active alerts at a glance.
          </p>
        </div>
        <button
          onClick={() => setShowAddProductModal(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium shadow-xs transition-colors cursor-pointer shrink-0"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          Add product
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl border border-zinc-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-zinc-500">Products tracked</span>
            <div className="w-8 h-8 rounded-lg bg-zinc-100 text-zinc-600 flex items-center justify-center">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
            </div>
          </div>
          <p className="text-2xl font-bold tracking-tight text-zinc-950 tabular-nums">{products.length}</p>
        </div>

        <div className="bg-white rounded-xl border border-zinc-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-zinc-500">Active alerts</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
              </svg>
            </div>
          </div>
          <p className="text-2xl font-bold tracking-tight text-zinc-950 tabular-nums">{activeAlertsCount}</p>
        </div>

        <div className="bg-white rounded-xl border border-zinc-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-zinc-500">Triggered drops</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
              </svg>
            </div>
          </div>
          <p className="text-2xl font-bold tracking-tight text-zinc-950 tabular-nums">{triggeredAlertsCount}</p>
        </div>

        <div className="bg-white rounded-xl border border-zinc-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-zinc-500">Estimated savings</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
              </svg>
            </div>
          </div>
          <p className="text-2xl font-bold tracking-tight text-zinc-950 tabular-nums">
            {formatPrice(totalSavingsValue, 'INR', currency)}
          </p>
        </div>
      </div>

      {/* Overview Grid: Products + Selected Product Details */}
      <div className="mb-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent / Tracked Products Grid */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-zinc-200/80 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-semibold text-zinc-900">Recent products</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Showing {Math.min(filteredProducts.length, 10)} of {filteredProducts.length} items
              </p>
            </div>
          </div>

          {loading && (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="rounded-xl border border-zinc-200/70 p-3 animate-pulse">
                  <div className="aspect-square rounded-lg bg-zinc-100 mb-3" />
                  <div className="h-3.5 bg-zinc-100 rounded w-3/4 mb-2" />
                  <div className="h-3 bg-zinc-100 rounded w-1/2" />
                </div>
              ))}
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-center gap-3">
              <svg className="w-5 h-5 text-rose-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
              </svg>
              <p className="text-sm text-rose-700 font-medium">{error}</p>
            </div>
          )}

          {!loading && !error && filteredProducts.length === 0 && (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="w-12 h-12 rounded-xl bg-zinc-100 text-zinc-400 flex items-center justify-center mb-3">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                </svg>
              </div>
              <p className="text-sm font-semibold text-zinc-900 mb-1">No products tracked yet</p>
              <p className="text-xs text-zinc-500 max-w-xs mb-5">
                Add a product URL from Amazon, Flipkart, or eBay to start monitoring price changes.
              </p>
              <button
                onClick={() => setShowAddProductModal(true)}
                className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                Add your first product
              </button>
            </div>
          )}

          {!loading && !error && filteredProducts.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {filteredProducts.map((product) => {
                const isSelected = selectedProductForDetails && (selectedProductForDetails.id || selectedProductForDetails.url) === (product.id || product.url);
                return (
                  <div
                    key={product.id || product.url}
                    onClick={() => handleViewDetails(product)}
                    className={`rounded-xl border overflow-hidden cursor-pointer transition-all duration-200 group ${
                      isSelected
                        ? "border-indigo-500 ring-2 ring-indigo-500/15 bg-white shadow-sm"
                        : "border-zinc-200/80 bg-white hover:border-zinc-300 hover:shadow-sm"
                    }`}
                  >
                    <div className="aspect-square bg-zinc-50 flex items-center justify-center relative p-3 border-b border-zinc-100">
                      <ProductImage
                        src={product.imageUrl}
                        alt={product.title}
                        className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-200"
                        placeholderClassName="w-10 h-10 text-zinc-300"
                      />
                      {(product.isTracked || (product.alert && product.alert.active)) && (
                        <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                          </svg>
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <h4 className="text-xs font-semibold text-zinc-900 mb-1 truncate">{product.title}</h4>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-zinc-500 truncate">{product.platform}</span>
                        {product.metadata?.rating && (
                          <span className="text-[11px] text-zinc-600 flex items-center gap-0.5 shrink-0">
                            <span className="text-amber-500">★</span>
                            {product.metadata.rating}
                          </span>
                        )}
                      </div>
                      <p className={`text-sm font-bold mt-1.5 tabular-nums ${
                        isExplicitlyOutOfStock(product) ? 'text-rose-600' : 'text-zinc-950'
                      }`}>
                        {formatProductPrice(product, currency)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Product Details Panel */}
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 sm:p-6 shadow-xs h-fit lg:sticky lg:top-24">
          {selectedProductForDetails ? (
            <div className={`transition-all duration-200 ${isAnimating ? 'opacity-0 scale-[0.98]' : 'opacity-100 scale-100'}`}>
              <div className="aspect-square bg-zinc-50 rounded-xl border border-zinc-200/70 mb-4 flex items-center justify-center overflow-hidden p-4">
                <ProductImage
                  src={selectedProductForDetails.imageUrl}
                  alt={selectedProductForDetails.title}
                  className="w-full h-full object-contain"
                  placeholderClassName="w-14 h-14 text-zinc-300"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${getPlatformBadgeClass(selectedProductForDetails.platform)}`}>
                  {selectedProductForDetails.platform}
                </span>
                <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${
                  selectedProductForDetails.isTracked
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}>
                  {selectedProductForDetails.isTracked ? 'Tracked' : 'Not tracked'}
                </span>
              </div>

              <h3 className="text-base font-semibold text-zinc-900 mb-3 leading-snug line-clamp-2">
                {selectedProductForDetails.title}
              </h3>

              <div className="rounded-xl bg-zinc-50 border border-zinc-200/70 p-3.5 mb-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Current price</span>
                  <span className={`font-bold text-sm tabular-nums ${
                    isExplicitlyOutOfStock(selectedProductForDetails) ? 'text-rose-600' : 'text-zinc-950'
                  }`}>
                    {formatProductPrice(selectedProductForDetails, currency)}
                  </span>
                </div>
                {selectedProductForDetails.metadata?.rating && (
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Rating</span>
                    <span className="font-medium text-zinc-800">
                      ★ {selectedProductForDetails.metadata.rating}
                      {selectedProductForDetails.metadata.reviewCount && (
                        <span className="text-zinc-400"> ({selectedProductForDetails.metadata.reviewCount.toLocaleString()})</span>
                      )}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500">Category</span>
                  {selectedProductForDetails.isTracked && selectedProductForDetails.id ? (
                    <select
                      aria-label="Product category"
                      value={resolveProductCategory(selectedProductForDetails)}
                      disabled={updatingCategory}
                      onChange={(e) => handleCategoryChange(selectedProductForDetails.id, e.target.value)}
                      className="text-xs font-medium text-zinc-800 bg-white border border-zinc-200 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer disabled:opacity-60 max-w-[170px]"
                    >
                      {PRODUCT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  ) : (
                    <span className="font-medium text-zinc-800">
                      {resolveProductCategory(selectedProductForDetails)}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                {selectedProductForDetails.isTracked ? (
                  <button
                    onClick={() => {
                      setSelectedProductForAlert(selectedProductForDetails);
                      setShowSetAlertModal(true);
                    }}
                    className="w-full py-2.5 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors cursor-pointer"
                  >
                    Set price alert
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setPrefilledProductUrl(selectedProductForDetails.url);
                      setShowAddProductModal(true);
                    }}
                    className="w-full py-2.5 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors cursor-pointer"
                  >
                    Add to tracker
                  </button>
                )}

                <button
                  onClick={() => handleFindSimilar(selectedProductForDetails)}
                  className="w-full py-2.5 px-4 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 text-sm font-medium transition-colors cursor-pointer"
                >
                  Find on other sites
                </button>

                <button
                  onClick={() => window.open(selectedProductForDetails.url, '_blank')}
                  className="w-full py-2.5 px-4 rounded-lg bg-white hover:bg-zinc-50 text-zinc-700 border border-zinc-200 text-sm font-medium transition-colors cursor-pointer"
                >
                  View on {selectedProductForDetails.platform}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center text-center py-16 text-zinc-400">
              <svg className="w-10 h-10 mb-2 text-zinc-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
              </svg>
              <p className="text-sm font-medium text-zinc-500">Select a product to inspect details</p>
            </div>
          )}
        </div>
      </div>

      {/* Separate Product Categories Section (above Manage Products) */}
      <section className="mb-6 bg-white rounded-2xl border border-zinc-200/80 shadow-xs overflow-hidden" aria-label="Product Categories">
        <div className="px-5 sm:px-6 py-4 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">Product Categories</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Browse saved products by category ({categoryFilteredProducts.length} shown in {selectedProductCategory})
            </p>
          </div>
          {selectedProductCategory !== 'All' && (
            <button
              type="button"
              onClick={() => setSelectedProductCategory('All')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 cursor-pointer self-start sm:self-auto"
            >
              Reset category
            </button>
          )}
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Category Filter Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {PRODUCT_CATEGORY_FILTERS.map((cat) => {
              const isActive = selectedProductCategory === cat;
              const count = categoryCounts[cat] ?? 0;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedProductCategory(cat)}
                  className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    isActive
                      ? 'bg-zinc-900 border-zinc-900 text-white shadow-xs'
                      : 'bg-zinc-50/70 border-zinc-200/80 text-zinc-700 hover:bg-zinc-100/80 hover:border-zinc-300'
                  }`}
                >
                  <span className="text-xs font-medium truncate">{cat}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[11px] font-semibold tabular-nums shrink-0 ${
                      isActive ? 'bg-white/20 text-white' : 'bg-white border border-zinc-200 text-zinc-600'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Category-Filtered Products */}
          {categoryFilteredProducts.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {categoryFilteredProducts.map((product) => (
                <ProductCard
                  key={`cat-${product.id || product.url}`}
                  product={product}
                  onSetAlert={handleSetPriceAlert}
                  onViewDetails={handleViewDetails}
                  onRemove={handleRemoveProduct}
                  onFindSimilar={handleFindSimilar}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-zinc-200/70 bg-zinc-50/50 py-10 text-center">
              <p className="text-sm font-semibold text-zinc-900 mb-1">
                No products in {selectedProductCategory}
              </p>
              <p className="text-xs text-zinc-500">
                Select another category or update a product&apos;s category in the details panel.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Tracked Products Management Section */}
      <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">Manage products</h2>
            <p className="text-xs text-zinc-500 mt-0.5">Filter, update prices, or set alerts on your saved items</p>
          </div>
          <div className="flex items-center gap-2.5">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="h-9 px-3 text-sm rounded-lg border border-zinc-200 bg-white text-zinc-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            <button
              onClick={() => setShowAddProductModal(true)}
              className="h-9 px-3.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
            >
              + Add product
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          {filteredProducts.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id || product.url}
                  product={product}
                  onSetAlert={handleSetPriceAlert}
                  onViewDetails={handleViewDetails}
                  onRemove={handleRemoveProduct}
                  onFindSimilar={handleFindSimilar}
                />
              ))}
            </div>
          ) : (
            <div className="py-12 text-center">
              <div className="w-12 h-12 rounded-xl bg-zinc-100 text-zinc-400 mx-auto mb-3 flex items-center justify-center">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                </svg>
              </div>
              <p className="text-sm font-semibold text-zinc-900 mb-1">No products in this filter</p>
              <p className="text-xs text-zinc-500">Try selecting another platform or add a new product.</p>
            </div>
          )}
        </div>
      </div>

      {/* Price History Preview for Selected Tracked Product */}
      {selectedProductForDetails?.isTracked && selectedProductForDetails?.id && (
        <div className="mt-6">
          <PriceHistoryChart productId={selectedProductForDetails.id} days={30} />
        </div>
      )}

      {/* Modals */}
      {showAddProductModal && (
        <AddProductModal
          onClose={() => {
            setShowAddProductModal(false);
            setPrefilledProductUrl(null);
          }}
          prefilledUrl={prefilledProductUrl}
          onProductAdded={handleProductAdded}
        />
      )}

      {showSetAlertModal && selectedProductForAlert && (
        <SetAlertModal
          isOpen={showSetAlertModal}
          product={selectedProductForAlert}
          onClose={() => {
            setShowSetAlertModal(false);
            setSelectedProductForAlert(null);
            dispatch(fetchAlerts());
          }}
        />
      )}

      {showRemoveModal && selectedProductForRemoval && (
        <RemoveProductModal
          isOpen={showRemoveModal}
          productName={selectedProductForRemoval.title}
          onClose={() => {
            setShowRemoveModal(false);
            setSelectedProductForRemoval(null);
          }}
          onConfirm={confirmRemoveProduct}
        />
      )}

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
    </DashboardLayout>
  );
}

export default Dashboard;
