import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchPriceHistory } from '../../store/productSlice';
import { formatPrice, getActiveCurrency } from '../../utils/currency';

function PriceHistoryChart({ productId, days = 30 }) {
    const dispatch = useDispatch();
    const priceHistory = useSelector((state) => state.products.priceHistory[productId] || []);
    const [currency, setCurrency] = useState(getActiveCurrency);
    const width = 640;
    const height = 260;

    useEffect(() => {
        const onCurrencyChange = (e) => setCurrency(e.detail || getActiveCurrency());
        window.addEventListener('spt-currency-change', onCurrencyChange);
        return () => window.removeEventListener('spt-currency-change', onCurrencyChange);
    }, []);

    useEffect(() => {
        if (productId) {
            dispatch(fetchPriceHistory({ productId, days }));
        }
    }, [dispatch, productId, days]);

    if (!priceHistory || priceHistory.length === 0) {
        return (
            <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs p-8 text-center">
                <div className="w-11 h-11 rounded-xl bg-zinc-100 text-zinc-400 mx-auto mb-3 flex items-center justify-center">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
                    </svg>
                </div>
                <p className="text-sm font-semibold text-zinc-800">No price history yet</p>
                <p className="text-xs text-zinc-500 mt-1">Historical data will appear after the next price check.</p>
            </div>
        );
    }

    const prices = priceHistory.map(h => h.price);
    const maxPrice = Math.max(...prices);
    const minPrice = Math.min(...prices);
    const isFlat = maxPrice === minPrice;
    const priceRange = isFlat ? 1 : maxPrice - minPrice;
    const padding = { top: 20, right: 20, bottom: 32, left: 64 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;

    const getY = (price) => {
        if (isFlat) return chartHeight / 2;
        return chartHeight - ((price - minPrice) / priceRange) * chartHeight;
    };

    const getX = (index) => {
        if (priceHistory.length === 1) return chartWidth / 2;
        return (index / (priceHistory.length - 1)) * chartWidth;
    };

    const createPath = () => {
        if (priceHistory.length < 2) return '';
        const points = priceHistory.map((item, index) => `${getX(index)},${getY(item.price)}`);
        return `M ${points.join(' L ')}`;
    };

    const createAreaPath = () => {
        if (priceHistory.length < 2) return '';
        const linePath = createPath();
        return `${linePath} L ${chartWidth},${chartHeight} L 0,${chartHeight} Z`;
    };

    const formatDate = (dateString) => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    };

    const priceChange = priceHistory.length >= 2
        ? ((priceHistory[priceHistory.length - 1].price - priceHistory[0].price) / priceHistory[0].price) * 100
        : 0;

    return (
        <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs p-5 sm:p-6">
            <div className="flex items-start justify-between mb-6 gap-4">
                <div>
                    <h3 className="text-base font-semibold text-zinc-900">Price history</h3>
                    <p className="text-xs text-zinc-500 mt-0.5">Last {days} days</p>
                </div>
                <div className="text-right">
                    <div className="text-xl font-bold text-zinc-950 tabular-nums">
                        {formatPrice(priceHistory[priceHistory.length - 1]?.price, 'INR', currency)}
                    </div>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums mt-0.5 ${
                        priceChange > 0
                            ? 'bg-rose-50 text-rose-700'
                            : priceChange < 0
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-zinc-100 text-zinc-600'
                    }`}>
                        {priceChange >= 0 ? '+' : ''}{priceChange.toFixed(2)}%
                    </span>
                </div>
            </div>

            <div className="w-full overflow-x-auto">
                <svg
                    viewBox={`0 0 ${width} ${height}`}
                    className="w-full h-auto max-h-[280px] overflow-visible"
                >
                    <defs>
                        <linearGradient id="priceGradientSaaS" x1="0" x2="0" y1="0" y2="1">
                            <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.18" />
                            <stop offset="100%" stopColor="#4f46e5" stopOpacity="0" />
                        </linearGradient>
                    </defs>

                    <g transform={`translate(${padding.left}, ${padding.top})`}>
                        {[0, 1, 2, 3, 4].map((i) => {
                            const y = (i / 4) * chartHeight;
                            const price = isFlat
                                ? maxPrice + (2 - i) * Math.max(Math.round(maxPrice * 0.05), 10)
                                : maxPrice - (i / 4) * priceRange;
                            return (
                                <g key={i}>
                                    <line
                                        x1="0"
                                        y1={y}
                                        x2={chartWidth}
                                        y2={y}
                                        stroke="#e4e4e7"
                                        strokeDasharray="3 3"
                                    />
                                    <text
                                        x="-10"
                                        y={y + 4}
                                        textAnchor="end"
                                        fontSize="11"
                                        fill="#71717a"
                                    >
                                        {formatPrice(Math.max(0, price), 'INR', currency)}
                                    </text>
                                </g>
                            );
                        })}

                        {priceHistory.length === 1 && (
                            <line
                                x1="0"
                                y1={chartHeight / 2}
                                x2={chartWidth}
                                y2={chartHeight / 2}
                                stroke="#4f46e5"
                                strokeWidth="1.5"
                                strokeDasharray="5 5"
                                opacity="0.6"
                            />
                        )}

                        {priceHistory.length >= 2 && (
                            <>
                                <path d={createAreaPath()} fill="url(#priceGradientSaaS)" />
                                <path
                                    d={createPath()}
                                    fill="none"
                                    stroke="#4f46e5"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            </>
                        )}

                        {priceHistory.map((item, index) => {
                            const x = getX(index);
                            const y = getY(item.price);
                            return (
                                <circle
                                    key={index}
                                    cx={x}
                                    cy={y}
                                    r="4.5"
                                    fill="#4f46e5"
                                    stroke="white"
                                    strokeWidth="2"
                                    className="cursor-pointer"
                                >
                                    <title>{`${formatDate(item.scrapedAt)}: ₹${item.price.toLocaleString()}`}</title>
                                </circle>
                            );
                        })}

                        {priceHistory.length > 0 && (
                            <>
                                <text
                                    x="0"
                                    y={chartHeight + 22}
                                    fontSize="11"
                                    fill="#71717a"
                                    textAnchor="start"
                                >
                                    {formatDate(priceHistory[0].scrapedAt)}
                                </text>
                                <text
                                    x={chartWidth}
                                    y={chartHeight + 22}
                                    fontSize="11"
                                    fill="#71717a"
                                    textAnchor="end"
                                >
                                    {formatDate(priceHistory[priceHistory.length - 1].scrapedAt)}
                                </text>
                            </>
                        )}
                    </g>
                </svg>
            </div>

            {/* Single-point notice */}
            {priceHistory.length === 1 && (
                <p className="mt-4 text-xs text-zinc-500 text-center">
                    1 real price snapshot recorded so far. As scheduled checks run over the next 30 days, your trend line will build automatically.
                </p>
            )}

            {/* Stats */}
            <div className="grid grid-cols-3 gap-4 mt-5 pt-5 border-t border-zinc-100">
                <div className="rounded-xl bg-zinc-50 border border-zinc-200/60 p-3 text-center">
                    <p className="text-[11px] font-medium text-zinc-500">Highest</p>
                    <p className="text-sm font-bold text-rose-600 tabular-nums mt-0.5">{formatPrice(maxPrice, 'INR', currency)}</p>
                </div>
                <div className="rounded-xl bg-zinc-50 border border-zinc-200/60 p-3 text-center">
                    <p className="text-[11px] font-medium text-zinc-500">Lowest</p>
                    <p className="text-sm font-bold text-emerald-600 tabular-nums mt-0.5">{formatPrice(minPrice, 'INR', currency)}</p>
                </div>
                <div className="rounded-xl bg-zinc-50 border border-zinc-200/60 p-3 text-center">
                    <p className="text-[11px] font-medium text-zinc-500">Average</p>
                    <p className="text-sm font-bold text-indigo-600 tabular-nums mt-0.5">
                        {formatPrice(prices.reduce((a, b) => a + b, 0) / prices.length, 'INR', currency)}
                    </p>
                </div>
            </div>
        </div>
    );
}

export default PriceHistoryChart;
