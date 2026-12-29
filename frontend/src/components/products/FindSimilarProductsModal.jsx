import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDispatch, useSelector } from 'react-redux';
import { findSimilarProducts, clearMatches } from '../../store/productMatcherSlice';
import toast from 'react-hot-toast';
import ProductImage from '../ui/ProductImage';
import { formatPrice, formatProductPrice, getActiveCurrency, isExplicitlyOutOfStock } from '../../utils/currency';

const FindSimilarProductsModal = ({ product, isOpen, onClose }) => {
    const dispatch = useDispatch();
    const {
        sourceProduct,
        matches,
        loading,
        error,
        searchDuration,
        totalMatches
    } = useSelector((state) => state.productMatcher);

    const [selectedPlatforms, setSelectedPlatforms] = useState(['Flipkart', 'eBay', 'Amazon']);
    const [minConfidence, setMinConfidence] = useState(60);
    const [currency, setCurrency] = useState(getActiveCurrency);

    useEffect(() => {
        const onCurrencyChange = (e) => setCurrency(e.detail || getActiveCurrency());
        window.addEventListener('spt-currency-change', onCurrencyChange);
        return () => window.removeEventListener('spt-currency-change', onCurrencyChange);
    }, []);

    const handleClose = useCallback(() => {
        dispatch(clearMatches());
        onClose();
    }, [dispatch, onClose]);

    // Lock body scroll and close on Escape while modal is open
    useEffect(() => {
        if (!isOpen) return;
        const originalOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                handleClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.body.style.overflow = originalOverflow;
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, handleClose]);

    const handleSearch = async () => {
        if (!product?.url) {
            toast.error('No product URL provided');
            return;
        }

        try {
            await dispatch(findSimilarProducts({
                url: product.url,
                platforms: selectedPlatforms,
                limit: 5,
                minConfidence: minConfidence,
            })).unwrap();

            toast.success(`Found ${totalMatches} similar products!`);
        } catch (err) {
            toast.error(err || 'Failed to find similar products');
        }
    };

    const getPriceAnalytics = () => {
        if (!matches || matches.length === 0) return null;

        const allProducts = [
            { ...sourceProduct, platform: sourceProduct?.platform || product?.platform },
            ...matches
        ];

        const productsWithPrices = allProducts.filter(p => p.price);
        if (productsWithPrices.length === 0) return null;

        const lowestPrice = Math.min(...productsWithPrices.map(p => p.price));
        const highestPrice = Math.max(...productsWithPrices.map(p => p.price));
        const avgPrice = productsWithPrices.reduce((sum, p) => sum + p.price, 0) / productsWithPrices.length;

        const bestDeal = productsWithPrices.find(p => p.price === lowestPrice);
        const savings = highestPrice - lowestPrice;
        const savingsPercent = ((savings / highestPrice) * 100).toFixed(1);

        return {
            lowestPrice,
            highestPrice,
            avgPrice: Math.round(avgPrice),
            bestDeal,
            savings,
            savingsPercent,
            totalProducts: productsWithPrices.length
        };
    };

    const getPlatformBadgeClass = (platform) => {
        if (platform === 'Amazon') return 'bg-amber-50 text-amber-700 border-amber-200';
        if (platform === 'Flipkart') return 'bg-blue-50 text-blue-700 border-blue-200';
        if (platform === 'eBay') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        return 'bg-zinc-100 text-zinc-700 border-zinc-200';
    };

    const analytics = getPriceAnalytics();

    if (!isOpen) return null;

    return createPortal(
        <div
            className="fixed inset-0 bg-zinc-950/45 backdrop-blur-xs flex items-center justify-center z-[110] p-3 sm:p-6 overflow-x-hidden"
            onClick={(e) => {
                if (e.target === e.currentTarget) handleClose();
            }}
        >
            <div className="bg-white rounded-2xl border border-zinc-200 max-w-5xl w-full max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col shadow-2xl animate-dialog-enter overflow-hidden">
                {/* Header */}
                <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between shrink-0 bg-white">
                    <div>
                        <h2 className="text-lg font-semibold text-zinc-900">Find similar products</h2>
                        <p className="text-xs text-zinc-500">Compare matching listings across supported stores</p>
                    </div>
                    <button
                        onClick={handleClose}
                        className="w-8 h-8 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 flex items-center justify-center transition-colors cursor-pointer"
                        aria-label="Close modal"
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {/* Content */}
                <div className="p-6 flex-1 overflow-y-auto bg-zinc-50/50 custom-scrollbar space-y-6">
                    {/* Source Product */}
                    <div className="bg-white rounded-xl border border-zinc-200/80 p-4 flex items-center gap-4 shadow-xs">
                        <div className="w-20 h-20 bg-zinc-50 rounded-lg border border-zinc-100 flex items-center justify-center p-2 shrink-0">
                            <ProductImage
                                src={product?.imageUrl}
                                alt={product?.title}
                                className="w-full h-full object-contain"
                                placeholderClassName="w-8 h-8 text-zinc-300"
                            />
                        </div>
                        <div className="flex-1 min-w-0">
                            <span className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-medium mb-1.5 ${getPlatformBadgeClass(product?.platform)}`}>
                                {product?.platform}
                            </span>
                            <p className="font-semibold text-zinc-900 text-sm line-clamp-1 mb-1">{product?.title}</p>
                            <p className={`text-lg font-bold tabular-nums ${isExplicitlyOutOfStock(product) ? 'text-rose-600' : 'text-zinc-950'}`}>
                                {formatProductPrice(product, currency)}
                            </p>
                        </div>
                    </div>

                    {/* Search Options */}
                    <div className="bg-white rounded-xl border border-zinc-200/80 p-5 shadow-xs space-y-5">
                        <div>
                            <label className="block text-xs font-semibold text-zinc-700 mb-2.5">
                                Platforms to search
                            </label>
                            <div className="flex flex-wrap gap-2.5">
                                {['Amazon', 'Flipkart', 'eBay'].map((platform) => {
                                    const checked = selectedPlatforms.includes(platform);
                                    return (
                                        <label
                                            key={platform}
                                            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-sm font-medium cursor-pointer transition-colors ${
                                                checked
                                                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                                                    : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={(e) => {
                                                    if (e.target.checked) {
                                                        setSelectedPlatforms([...selectedPlatforms, platform]);
                                                    } else {
                                                        setSelectedPlatforms(selectedPlatforms.filter((p) => p !== platform));
                                                    }
                                                }}
                                                className="w-4 h-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500/20"
                                            />
                                            {platform}
                                        </label>
                                    );
                                })}
                            </div>
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <label className="text-xs font-semibold text-zinc-700">
                                    Minimum match confidence
                                </label>
                                <span className="text-xs font-semibold text-indigo-600 tabular-nums">{minConfidence}%</span>
                            </div>
                            <input
                                type="range"
                                min="50"
                                max="90"
                                step="5"
                                value={minConfidence}
                                onChange={(e) => setMinConfidence(parseInt(e.target.value))}
                                className="w-full accent-indigo-600 cursor-pointer"
                            />
                            <div className="flex justify-between text-[11px] text-zinc-400 mt-1">
                                <span>More results (50%)</span>
                                <span>Higher accuracy (90%)</span>
                            </div>
                        </div>

                        <button
                            onClick={handleSearch}
                            disabled={loading || selectedPlatforms.length === 0}
                            className="w-full py-2.5 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2"
                        >
                            {loading && (
                                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"></span>
                            )}
                            {loading ? 'Searching across platforms...' : 'Find similar products'}
                        </button>
                    </div>

                    {/* Results */}
                    {matches && matches.length > 0 && (
                        <div className="space-y-5">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-semibold text-zinc-900">
                                    Found {totalMatches} matches
                                </h3>
                                <span className="text-xs text-zinc-500">
                                    Completed in {searchDuration}
                                </span>
                            </div>

                            {analytics && (
                                <div className="bg-white rounded-xl border border-zinc-200/80 p-5 shadow-xs space-y-4">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
                                        <div>
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-semibold uppercase tracking-wide mb-2">
                                                Best deal
                                            </span>
                                            <p className="text-2xl font-bold text-zinc-950 tabular-nums">
                                                {formatPrice(analytics.lowestPrice, product?.currency || 'INR', currency)}
                                            </p>
                                            <p className="text-xs text-zinc-600 mt-0.5">
                                                Available on <strong className="text-zinc-900">{analytics.bestDeal.platform}</strong>
                                            </p>
                                        </div>
                                        <div className="sm:text-right">
                                            <p className="text-[11px] font-medium text-emerald-700">Max savings</p>
                                            <p className="text-xl font-bold text-emerald-700 tabular-nums">
                                                {formatPrice(analytics.savings, product?.currency || 'INR', currency)}
                                            </p>
                                            <p className="text-xs font-medium text-emerald-600 tabular-nums">
                                                {analytics.savingsPercent}% lower than highest
                                            </p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-3 gap-3">
                                        <div className="rounded-lg bg-zinc-50 border border-zinc-200/60 p-3 text-center">
                                            <p className="text-[11px] text-zinc-500">Lowest</p>
                                            <p className="text-sm font-bold text-emerald-600 tabular-nums mt-0.5">
                                                {formatPrice(analytics.lowestPrice, product?.currency || 'INR', currency)}
                                            </p>
                                        </div>
                                        <div className="rounded-lg bg-zinc-50 border border-zinc-200/60 p-3 text-center">
                                            <p className="text-[11px] text-zinc-500">Average</p>
                                            <p className="text-sm font-bold text-indigo-600 tabular-nums mt-0.5">
                                                {formatPrice(analytics.avgPrice, product?.currency || 'INR', currency)}
                                            </p>
                                        </div>
                                        <div className="rounded-lg bg-zinc-50 border border-zinc-200/60 p-3 text-center">
                                            <p className="text-[11px] text-zinc-500">Highest</p>
                                            <p className="text-sm font-bold text-rose-600 tabular-nums mt-0.5">
                                                {formatPrice(analytics.highestPrice, product?.currency || 'INR', currency)}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {matches.map((match, index) => {
                                    const isPriceSavings = analytics && match.price > analytics.lowestPrice;
                                    const savingsAmount = analytics ? match.price - analytics.lowestPrice : 0;
                                    const isBestPrice = analytics && match.price === analytics.lowestPrice;

                                    return (
                                        <div
                                            key={index}
                                            className={`bg-white rounded-xl border p-4 flex flex-col transition-all ${
                                                isBestPrice
                                                    ? 'border-emerald-300 ring-1 ring-emerald-200 shadow-sm'
                                                    : 'border-zinc-200/80 shadow-xs hover:shadow-md'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2 mb-3">
                                                <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${getPlatformBadgeClass(match.platform)}`}>
                                                    {match.platform}
                                                </span>
                                                <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 text-[11px] font-medium tabular-nums">
                                                    {match.confidence.toFixed(1)}% match
                                                </span>
                                            </div>

                                            <div className="bg-zinc-50 rounded-lg border border-zinc-100 p-3 mb-3 h-36 flex items-center justify-center">
                                                <ProductImage
                                                    src={match.imageUrl}
                                                    alt={match.title}
                                                    className="w-full h-full object-contain"
                                                    placeholderClassName="w-8 h-8 text-zinc-300"
                                                />
                                            </div>

                                            <p className="text-xs font-semibold text-zinc-900 mb-2 line-clamp-2 leading-snug">
                                                {match.title}
                                            </p>

                                            <div className="mb-3">
                                                <p className={`text-lg font-bold tabular-nums ${isExplicitlyOutOfStock(match) ? 'text-rose-600' : 'text-zinc-950'}`}>
                                                    {match.price
                                                        ? formatPrice(match.price, match.currency || 'INR', currency)
                                                        : formatProductPrice(match, currency)}
                                                </p>
                                                {isBestPrice && (
                                                    <span className="inline-block mt-1 text-[11px] font-semibold text-emerald-700">
                                                        Best price found
                                                    </span>
                                                )}
                                                {isPriceSavings && (
                                                    <span className="inline-block mt-1 text-[11px] font-medium text-amber-700 tabular-nums">
                                                        {formatPrice(savingsAmount, match.currency || 'INR', currency)} higher than best
                                                    </span>
                                                )}
                                            </div>

                                            <div className="rounded-lg bg-zinc-50 border border-zinc-100 p-2.5 mb-3 space-y-1 text-[11px] text-zinc-600">
                                                <div className="flex justify-between">
                                                    <span>Image similarity</span>
                                                    <span className="font-semibold text-zinc-900 tabular-nums">{match.imageSimilarity?.toFixed(1)}%</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span>Text similarity</span>
                                                    <span className="font-semibold text-zinc-900 tabular-nums">{match.textSimilarity?.toFixed(1)}%</span>
                                                </div>
                                                {match.brandMatch && (
                                                    <div className="text-emerald-700 font-semibold pt-0.5">
                                                        ✓ Brand match
                                                    </div>
                                                )}
                                            </div>

                                            <a
                                                href={match.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className={`mt-auto block w-full text-center py-2 rounded-lg text-xs font-medium transition-colors ${
                                                    isBestPrice
                                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                                        : 'bg-zinc-900 hover:bg-zinc-800 text-white'
                                                }`}
                                            >
                                                {isBestPrice ? 'View best deal' : `View on ${match.platform}`}
                                            </a>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* No Results */}
                    {matches && matches.length === 0 && !loading && (
                        <div className="bg-white rounded-xl border border-zinc-200/80 p-10 text-center">
                            <p className="text-sm font-semibold text-zinc-900 mb-1">No similar products found</p>
                            <p className="text-xs text-zinc-500">
                                Try lowering the confidence threshold or selecting more platforms.
                            </p>
                        </div>
                    )}

                    {/* Error */}
                    {error && (
                        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-rose-700 text-sm font-medium">
                            {error}
                        </div>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};

export default FindSimilarProductsModal;
