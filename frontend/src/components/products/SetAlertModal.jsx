import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useDispatch } from 'react-redux';
import { addAlert } from '../../store/alertSlice';
import { showSuccessToast, showErrorToast } from '../ui/Toast';

function SetAlertModal({ isOpen, onClose, product }) {
    const [targetPrice, setTargetPrice] = useState('');
    const dispatch = useDispatch();
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();

        const price = parseFloat(targetPrice);
        if (isNaN(price) || price <= 0) {
            showErrorToast('Please enter a valid price');
            return;
        }

        if (product.currentPrice && price >= product.currentPrice) {
            showErrorToast('Alert price should be lower than current price');
            return;
        }

        setLoading(true);
        try {
            await dispatch(addAlert({
                productId: product.id,
                targetPrice: price
            })).unwrap();

            showSuccessToast(`Alert set! You'll be notified when price drops to ${product.currency} ${price.toLocaleString()}`);
            setTargetPrice('');
            onClose();
        } catch (err) {
            showErrorToast(err || 'Failed to set alert');
        } finally {
            setLoading(false);
        }
    };

    const calculateSavings = () => {
        const price = parseFloat(targetPrice);
        if (isNaN(price) || !product.currentPrice) return null;

        const savings = product.currentPrice - price;
        const percentage = ((savings / product.currentPrice) * 100).toFixed(1);

        return { amount: savings, percentage };
    };

    const savings = calculateSavings();

    if (!isOpen || !product) return null;

    return createPortal(
        <div
            className="fixed inset-0 bg-zinc-950/45 backdrop-blur-xs z-[110] flex items-center justify-center p-4"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="bg-white rounded-2xl border border-zinc-200 max-w-md w-full shadow-2xl animate-dialog-enter overflow-hidden">
                <div className="px-6 py-4 border-b border-zinc-100">
                    <h2 className="text-lg font-semibold text-zinc-900">Set price alert</h2>
                    <p className="text-xs text-zinc-500 mt-0.5 line-clamp-1">{product.title}</p>
                </div>

                <div className="p-6">
                    <form onSubmit={handleSubmit}>
                        <div className="mb-5">
                            <label className="block text-sm font-medium text-zinc-700 mb-1.5">
                                Target alert price (₹)
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                value={targetPrice}
                                onChange={(e) => setTargetPrice(e.target.value)}
                                placeholder="e.g. 22000"
                                className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-200 font-semibold text-base text-zinc-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
                                disabled={loading}
                            />
                        </div>

                        {savings && savings.amount > 0 && (
                            <div className="mb-5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-xs space-y-1">
                                <p className="text-zinc-600">
                                    Current price: <strong className="text-zinc-900 tabular-nums">₹{product.currentPrice?.toLocaleString()}</strong>
                                </p>
                                <p className="text-emerald-700 font-semibold tabular-nums">
                                    You'll save ₹{savings.amount.toLocaleString()} ({savings.percentage}%)
                                </p>
                            </div>
                        )}

                        <div className="flex justify-end gap-2.5">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-medium text-zinc-700 transition-colors cursor-pointer"
                                disabled={loading}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={loading || !targetPrice}
                                className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                                {loading ? 'Saving...' : 'Save alert'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>,
        document.body
    );
}

export default SetAlertModal;
