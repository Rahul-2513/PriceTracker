import { useState, useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { updatePrice } from '../../store/scraperSlice';
import { fetchProducts } from '../../store/productSlice';
import { showSuccessToast, showErrorToast, showInfoToast } from '../ui/Toast';
import ProductImage from '../ui/ProductImage';
import { formatProductPrice, getActiveCurrency, isExplicitlyOutOfStock } from '../../utils/currency';

function ProductCard({ product, onSetAlert, onViewDetails, onRemove, onFindSimilar }) {
    const dispatch = useDispatch();
    const [updating, setUpdating] = useState(false);
    const [currency, setCurrency] = useState(getActiveCurrency);

    useEffect(() => {
        const onCurrencyChange = (e) => setCurrency(e.detail || getActiveCurrency());
        window.addEventListener('spt-currency-change', onCurrencyChange);
        return () => window.removeEventListener('spt-currency-change', onCurrencyChange);
    }, []);

    const handleUpdatePrice = async () => {
        setUpdating(true);
        showInfoToast('Updating price...');
        try {
            await dispatch(updatePrice(product.id)).unwrap();
            await dispatch(fetchProducts()).unwrap();
            showSuccessToast('Price updated successfully!');
        } catch (error) {
            showErrorToast(error || 'Failed to update price');
        } finally {
            setUpdating(false);
        }
    };

    const formatDate = (dateString) => {
        const date = new Date(dateString);
        const now = new Date();
        const diffInMs = now - date;
        const diffInMins = Math.floor(diffInMs / 60000);
        const diffInHours = Math.floor(diffInMs / 3600000);
        const diffInDays = Math.floor(diffInMs / 86400000);

        if (diffInMins < 1) return 'Just now';
        if (diffInMins < 60) return `${diffInMins} min${diffInMins > 1 ? 's' : ''} ago`;
        if (diffInHours < 24) return `${diffInHours} hour${diffInHours > 1 ? 's' : ''} ago`;
        return `${diffInDays} day${diffInDays > 1 ? 's' : ''} ago`;
    };

    const getPlatformBadgeClass = (platform) => {
        if (platform === 'Amazon') return 'bg-amber-50 text-amber-700 border-amber-200';
        if (platform === 'Flipkart') return 'bg-blue-50 text-blue-700 border-blue-200';
        if (platform === 'eBay') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        return 'bg-zinc-100 text-zinc-700 border-zinc-200';
    };

    return (
        <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs hover:shadow-md hover:border-zinc-300 transition-all duration-200 overflow-hidden flex flex-col group">
            {/* Product Image */}
            <div className="aspect-[4/3] bg-zinc-50 relative overflow-hidden border-b border-zinc-100 p-4">
                <ProductImage
                    src={product.imageUrl}
                    alt={product.title}
                    className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-200"
                    placeholderClassName="w-10 h-10 text-zinc-300"
                />

                {product.inStock === false && product.metadata?.availabilityStatus === 'out_of_stock' && (
                    <div className="absolute inset-0 bg-zinc-950/55 backdrop-blur-[2px] flex items-center justify-center">
                        <span className="px-3 py-1 rounded-full bg-rose-600 text-white font-semibold text-xs">
                            Out of stock
                        </span>
                    </div>
                )}

                <span className={`absolute top-3 left-3 px-2.5 py-0.5 text-[11px] font-medium rounded-full border ${getPlatformBadgeClass(product.platform)}`}>
                    {product.platform}
                </span>
            </div>

            {/* Product Info */}
            <div className="p-4 flex-1 flex flex-col">
                <h3 className="font-semibold text-zinc-900 line-clamp-2 mb-3 text-sm leading-snug">
                    {product.title}
                </h3>

                {/* Price */}
                <div className="mb-3">
                    <div className={`text-xl font-bold tabular-nums ${
                        isExplicitlyOutOfStock(product) ? 'text-rose-600' : 'text-zinc-950'
                    }`}>
                        {formatProductPrice(product, currency)}
                    </div>
                    <div className="text-[11px] text-zinc-500 mt-0.5">
                        Updated {formatDate(product.lastChecked)}
                    </div>
                </div>

                {/* Metadata */}
                {product.metadata && (product.metadata.rating || product.metadata.reviewCount) && (
                    <div className="flex items-center gap-2 mb-4 text-xs">
                        {product.metadata.rating && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200/80 text-amber-800 font-medium">
                                <span>★</span>
                                {product.metadata.rating}
                            </span>
                        )}
                        {product.metadata.reviewCount && (
                            <span className="text-zinc-500">
                                {product.metadata.reviewCount.toLocaleString()} reviews
                            </span>
                        )}
                    </div>
                )}

                {/* Actions */}
                <div className="mt-auto space-y-2">
                    <button
                        onClick={() => onFindSimilar && onFindSimilar(product)}
                        className="w-full px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors cursor-pointer"
                    >
                        Find on other sites
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                        <button
                            onClick={() => onSetAlert(product)}
                            className="px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium transition-colors cursor-pointer"
                        >
                            Set alert
                        </button>
                        <button
                            onClick={handleUpdatePrice}
                            disabled={updating}
                            className="px-3 py-2 rounded-lg border border-zinc-200 bg-white text-zinc-700 text-xs font-medium hover:bg-zinc-50 transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center"
                            title="Refresh price"
                        >
                            {updating ? (
                                <div className="w-3.5 h-3.5 border-2 border-zinc-300 border-t-indigo-600 rounded-full animate-spin"></div>
                            ) : (
                                'Refresh'
                            )}
                        </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                        <button
                            onClick={() => window.open(product.url, '_blank')}
                            className="px-2 py-1.5 rounded-lg text-xs text-zinc-600 font-medium hover:bg-zinc-100 hover:text-zinc-900 transition-colors cursor-pointer"
                        >
                            View
                        </button>
                        <button
                            onClick={() => onViewDetails(product)}
                            className="px-2 py-1.5 rounded-lg text-xs text-zinc-600 font-medium hover:bg-zinc-100 hover:text-zinc-900 transition-colors cursor-pointer"
                        >
                            Details
                        </button>
                        <button
                            onClick={() => onRemove(product.id)}
                            className="px-2 py-1.5 rounded-lg text-xs text-rose-600 font-medium hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Remove"
                        >
                            Remove
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default ProductCard;
