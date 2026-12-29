import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useDispatch, useSelector } from 'react-redux';
import { scrapeNewProduct, searchCrossPlatform } from '../../store/scraperSlice';
import { fetchProducts } from '../../store/productSlice';
import { showSuccessToast, showErrorToast, showInfoToast } from '../ui/Toast';
import ProductImage from '../ui/ProductImage';
import { formatProductPrice, getActiveCurrency, isExplicitlyOutOfStock } from '../../utils/currency';

function AddProductModal({ onClose, prefilledUrl, onProductAdded }) {
    const [url, setUrl] = useState(prefilledUrl || '');
    const [detectedProducts, setDetectedProducts] = useState([]);
    const [similarProducts, setSimilarProducts] = useState([]);
    const [platformResults, setPlatformResults] = useState([]);
    const [autoSubmitted, setAutoSubmitted] = useState(false);
    const [searchingSimilar, setSearchingSimilar] = useState(false);
    const [currency, setCurrency] = useState(getActiveCurrency);
    const dispatch = useDispatch();
    const { scraping } = useSelector((state) => state.scraper);

    useEffect(() => {
        const onCurrencyChange = (e) => setCurrency(e.detail || getActiveCurrency());
        window.addEventListener('spt-currency-change', onCurrencyChange);
        return () => window.removeEventListener('spt-currency-change', onCurrencyChange);
    }, []);

    const handleSubmit = useCallback(async (e) => {
        if (e && e.preventDefault) {
            e.preventDefault();
        }

        if (!url.trim()) {
            showErrorToast('Please enter a product URL');
            return;
        }

        try {
            new URL(url);

            setSearchingSimilar(true);

            showInfoToast('Searching all platforms...');

            const result = await dispatch(searchCrossPlatform({ url })).unwrap();

            setDetectedProducts([result.mainProduct]);

            if (result.platformResults) {
                setPlatformResults(result.platformResults);
            }

            if (result.similarProducts && result.similarProducts.length > 0) {
                setSimilarProducts(result.similarProducts);
                showSuccessToast(`Found ${result.totalProductsFound} product(s) across ${result.totalSearched + 1} platform(s)!`);
            } else {
                showSuccessToast('Product found!');
            }
        } catch (err) {
            showErrorToast(err || 'Failed to add product. Please check the URL and try again.');
        } finally {
            setSearchingSimilar(false);
        }
    }, [dispatch, url]);

    useEffect(() => {
        if (prefilledUrl && !autoSubmitted) {
            setAutoSubmitted(true);
            handleSubmit();
        }
    }, [prefilledUrl, autoSubmitted, handleSubmit]);

    const handleSearchSimilar = async () => {
        if (detectedProducts.length === 0 || !url) return;

        setSearchingSimilar(true);
        showInfoToast('Searching similar products on other platforms...');

        try {
            const result = await dispatch(searchCrossPlatform({ url })).unwrap();

            if (result.similarProducts && result.similarProducts.length > 0) {
                setSimilarProducts(result.similarProducts);
                showSuccessToast(`Found ${result.totalProductsFound} similar product(s) across ${result.totalSearched} platform(s)!`);
            } else {
                showInfoToast('No similar products found on other platforms.');
            }
        } catch (err) {
            showErrorToast(err || 'Failed to search on other platforms.');
        } finally {
            setSearchingSimilar(false);
        }
    };

    const handleTrackProduct = async (product) => {
        try {
            showInfoToast('Adding product to tracker...');

            const result = await dispatch(scrapeNewProduct(product.url)).unwrap();

            if (!result) {
                showErrorToast('Failed to add product. Please try again.');
                return;
            }

            showSuccessToast(`${product.title} has been added to your tracker!`);

            await dispatch(fetchProducts());

            if (onProductAdded) {
                onProductAdded();
            }

            setUrl('');
            setDetectedProducts([]);
            setSimilarProducts([]);
            setPlatformResults([]);
            onClose();
        } catch (error) {
            console.error('Error adding product:', error);
            showErrorToast(error || 'Failed to add product. Please try again.');
        }
    };

    return createPortal(
        <div
            className="fixed inset-0 bg-zinc-950/45 backdrop-blur-xs z-[105] flex items-center justify-center p-3 sm:p-6"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="bg-white rounded-2xl border border-zinc-200 max-w-2xl w-full relative max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col shadow-2xl animate-dialog-enter overflow-hidden">
                {/* Header */}
                <div className="px-6 py-4 flex items-center justify-between border-b border-zinc-100 shrink-0">
                    <div>
                        <h2 className="text-lg font-semibold text-zinc-900">Add product</h2>
                        <p className="text-xs text-zinc-500">Paste a link from Amazon, Flipkart, or eBay</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="w-8 h-8 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 flex items-center justify-center transition-colors cursor-pointer"
                        aria-label="Close modal"
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {/* Content */}
                <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
                    <div className="flex flex-col sm:flex-row gap-2.5 mb-6">
                        <input
                            type="text"
                            value={url}
                            onChange={(e) => setUrl(e.target.value)}
                            placeholder="https://www.amazon.in/dp/..."
                            className="flex-1 px-3.5 py-2.5 rounded-lg bg-zinc-50 text-zinc-900 placeholder:text-zinc-400 text-sm border border-zinc-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                            disabled={scraping}
                            onKeyPress={(e) => {
                                if (e.key === 'Enter' && !scraping && !searchingSimilar) {
                                    handleSubmit(e);
                                }
                            }}
                        />
                        <button
                            onClick={handleSubmit}
                            disabled={scraping || searchingSimilar || !url.trim()}
                            className="px-5 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0 flex items-center justify-center gap-2"
                        >
                            {(scraping || searchingSimilar) && (
                                <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin"></span>
                            )}
                            {(scraping || searchingSimilar) ? 'Searching...' : 'Search'}
                        </button>
                    </div>

                    {/* Loading State */}
                    {(scraping || searchingSimilar) && (
                        <div className="py-12 text-center">
                            <div className="w-9 h-9 border-2 border-zinc-200 border-t-indigo-600 rounded-full animate-spin mx-auto mb-3"></div>
                            <p className="text-sm font-medium text-zinc-700">
                                {searchingSimilar ? 'Searching all supported platforms...' : 'Fetching product details...'}
                            </p>
                        </div>
                    )}

                    {/* Found Products */}
                    {!scraping && !searchingSimilar && detectedProducts.length > 0 && (
                        <div className="space-y-6">
                            <div className="flex items-center justify-between gap-3">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                    Product found
                                </span>

                                {similarProducts.length === 0 && (
                                    <button
                                        onClick={handleSearchSimilar}
                                        disabled={searchingSimilar}
                                        className="text-xs font-medium text-indigo-600 hover:text-indigo-500 cursor-pointer disabled:opacity-50"
                                    >
                                        Retry search on other platforms
                                    </button>
                                )}
                            </div>

                            {detectedProducts.map((product, index) => (
                                <div key={index} className="rounded-xl border border-zinc-200 p-4 flex flex-col sm:flex-row gap-5 bg-white">
                                    <div className="w-full sm:w-32 h-32 rounded-lg border border-zinc-100 shrink-0 bg-zinc-50 flex items-center justify-center p-3">
                                        <ProductImage
                                            src={product.imageUrl}
                                            alt={product.title}
                                            className="w-full h-full object-contain"
                                            placeholderClassName="w-9 h-9 text-zinc-300"
                                        />
                                    </div>

                                    <div className="flex-1 min-w-0">
                                        <span className="inline-block px-2 py-0.5 rounded-full bg-zinc-100 border border-zinc-200 text-zinc-700 text-[11px] font-medium mb-2">
                                            {product.platform || 'Amazon'}
                                        </span>
                                        <h3 className="text-sm font-semibold text-zinc-900 mb-2 line-clamp-2 leading-snug">{product.title}</h3>
                                        <p className={`text-2xl font-bold tabular-nums mb-4 ${isExplicitlyOutOfStock(product) ? 'text-rose-600' : 'text-zinc-950'}`}>
                                            {formatProductPrice(product, currency)}
                                        </p>
                                        <div className="flex flex-wrap gap-2">
                                            <button
                                                onClick={() => handleTrackProduct(product)}
                                                className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium transition-colors cursor-pointer"
                                            >
                                                Track this product
                                            </button>
                                            <button
                                                onClick={() => window.open(product.url, '_blank')}
                                                className="px-4 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-medium transition-colors cursor-pointer"
                                            >
                                                View original
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}

                            {/* Similar Products */}
                            {similarProducts.length > 0 && (
                                <div>
                                    <h3 className="text-sm font-semibold text-zinc-900 mb-3">
                                        Similar products on other platforms
                                    </h3>
                                    <div className="space-y-3">
                                        {similarProducts.map((product, index) => (
                                            <div key={index} className="rounded-xl border border-zinc-200 bg-white p-3.5 flex gap-3.5 hover:border-zinc-300 transition-colors">
                                                <div className="w-20 h-20 rounded-lg border border-zinc-100 shrink-0 bg-zinc-50 flex items-center justify-center p-2">
                                                    <ProductImage
                                                        src={product.imageUrl}
                                                        alt={product.title}
                                                        className="w-full h-full object-contain"
                                                        placeholderClassName="w-6 h-6 text-zinc-300"
                                                    />
                                                </div>

                                                <div className="flex-1 min-w-0">
                                                    <span className="inline-block px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 text-[10px] font-medium mb-1">
                                                        {product.platform}
                                                    </span>
                                                    <h4 className="text-xs font-semibold text-zinc-900 mb-1 line-clamp-2">{product.title}</h4>
                                                    <p className={`text-base font-bold tabular-nums mb-2 ${isExplicitlyOutOfStock(product) ? 'text-rose-600' : 'text-zinc-950'}`}>
                                                        {formatProductPrice(product, currency)}
                                                    </p>
                                                    <div className="flex gap-2">
                                                        <button
                                                            onClick={() => handleTrackProduct(product)}
                                                            className="px-3 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium transition-colors cursor-pointer"
                                                        >
                                                            Track
                                                        </button>
                                                        <button
                                                            onClick={() => window.open(product.url, '_blank')}
                                                            className="px-3 py-1.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-medium transition-colors cursor-pointer"
                                                        >
                                                            View
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Platform Search Links */}
                            {platformResults.length > 0 && platformResults.some(p => p.searchUrl && (!p.products || p.products.length === 0)) && (
                                <div>
                                    <h3 className="text-sm font-semibold text-zinc-900 mb-3">
                                        Search on other platforms
                                    </h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                        {platformResults
                                            .filter(p => p.searchUrl && (!p.products || p.products.length === 0))
                                            .map((platformResult, index) => (
                                                <button
                                                    key={index}
                                                    onClick={() => window.open(platformResult.searchUrl, '_blank')}
                                                    className="px-4 py-3 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 transition-colors text-left cursor-pointer"
                                                >
                                                    <p className="font-medium text-zinc-900 text-sm">View on {platformResult.platform}</p>
                                                    <p className="text-xs text-zinc-500">Click to search manually</p>
                                                </button>
                                            ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="bg-zinc-50/70 border-t border-zinc-100 px-6 py-3.5 flex justify-end shrink-0">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-medium text-zinc-700 transition-colors cursor-pointer"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
}

export default AddProductModal;
