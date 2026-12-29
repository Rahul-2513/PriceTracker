import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useDispatch, useSelector } from 'react-redux';
import DashboardLayout from "../layouts/DashboardLayout";
import { showSuccessToast, showInfoToast, showErrorToast } from "../components/ui/Toast";
import { useConfirmDialog } from "../hooks/useConfirmDialog";
import { fetchProducts, removeProduct } from '../store/productSlice';
import { fetchAlerts, modifyAlert, toggleAlert } from '../store/alertSlice';
import AddProductModal from '../components/products/AddProductModal';
import SetAlertModal from '../components/products/SetAlertModal';
import FindSimilarProductsModal from '../components/products/FindSimilarProductsModal';
import { updatePrice, addToSearchHistory } from '../store/scraperSlice';
import ProductImage from '../components/ui/ProductImage';
import { formatPrice, formatProductPrice, getActiveCurrency, isExplicitlyOutOfStock } from '../utils/currency';

function Trackers() {
  const dispatch = useDispatch();
  const { confirm, ConfirmDialogComponent } = useConfirmDialog();

  const { products, loading } = useSelector((state) => state.products);
  const { alerts } = useSelector((state) => state.alerts);

  const [selectedProduct, setSelectedProduct] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showSetAlertModal, setShowSetAlertModal] = useState(false);
  const [productForAlert, setProductForAlert] = useState(null);
  const [editingAlertPrice, setEditingAlertPrice] = useState(0);
  const [editingAlertId, setEditingAlertId] = useState(null);
  const [showFindSimilarModal, setShowFindSimilarModal] = useState(false);
  const [productForSimilar, setProductForSimilar] = useState(null);
  const [currency, setCurrency] = useState(getActiveCurrency);

  useEffect(() => {
    const onCurrencyChange = (e) => setCurrency(e.detail || getActiveCurrency());
    window.addEventListener('spt-currency-change', onCurrencyChange);
    return () => window.removeEventListener('spt-currency-change', onCurrencyChange);
  }, []);

  useEffect(() => {
    dispatch(fetchProducts());
    dispatch(fetchAlerts());
  }, [dispatch]);

  const getProductAlert = (productId) => {
    return alerts.find(alert => alert.productId === productId && alert.active);
  };

  const handleRemoveProduct = async (productId) => {
    const productToRemove = products.find(p => p.id === productId);
    const confirmed = await confirm({
      title: 'Stop tracking product?',
      message: `Are you sure you want to stop tracking "${productToRemove?.title}"? You won't receive price alerts for this product anymore.`,
      confirmText: 'Remove',
      cancelText: 'Keep tracking',
      confirmButtonColor: 'bg-rose-600',
      confirmButtonHoverColor: 'hover:bg-rose-700'
    });

    if (confirmed) {
      try {
        if (productToRemove) {
          dispatch(addToSearchHistory(productToRemove));
        }

        await dispatch(removeProduct(productId)).unwrap();
        if (selectedProduct?.id === productId) {
          setSelectedProduct(null);
        }
        showSuccessToast(`${productToRemove?.title || 'Product'} removed from tracking`);
        dispatch(fetchProducts());
      } catch (error) {
        showErrorToast(error || 'Failed to remove product');
      }
    }
  };

  const handleEditAlert = (product) => {
    const existingAlert = getProductAlert(product.id);
    if (existingAlert) {
      setSelectedProduct(product);
      setEditingAlertPrice(existingAlert.targetPrice);
      setEditingAlertId(existingAlert.id);
      setShowEditModal(true);
    } else {
      setProductForAlert(product);
      setShowSetAlertModal(true);
    }
  };

  const handleSaveAlertPrice = async () => {
    try {
      await dispatch(modifyAlert({
        id: editingAlertId,
        updates: { targetPrice: parseFloat(editingAlertPrice) }
      })).unwrap();
      setShowEditModal(false);
      showSuccessToast(`Price alert updated to ₹${parseFloat(editingAlertPrice).toLocaleString()} for ${selectedProduct.title}`);
      setSelectedProduct(null);
      dispatch(fetchAlerts());
    } catch (error) {
      showErrorToast(error || 'Failed to update alert');
    }
  };

  const handleToggleActive = async (alert) => {
    try {
      await dispatch(toggleAlert(alert.id)).unwrap();
      if (alert.active) {
        showInfoToast(`Alert paused`);
      } else {
        showSuccessToast(`Alert activated`);
      }
      dispatch(fetchAlerts());
    } catch (error) {
      showErrorToast(error || 'Failed to toggle alert');
    }
  };

  const handleUpdatePrice = async (productId) => {
    try {
      showInfoToast('Updating price...');
      await dispatch(updatePrice(productId)).unwrap();
      showSuccessToast('Price updated successfully!');
      dispatch(fetchProducts());
    } catch (error) {
      showErrorToast(error || 'Failed to update price');
    }
  };

  const calculatePriceDrop = (currentPrice, alertPrice) => {
    if (!currentPrice || !alertPrice) return 0;
    return ((currentPrice - alertPrice) / currentPrice * 100).toFixed(1);
  };

  const handleFindSimilar = (product) => {
    setProductForSimilar(product);
    setShowFindSimilarModal(true);
  };

  const getPlatformBadgeClass = (platform) => {
    if (platform === 'Amazon') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (platform === 'Flipkart') return 'bg-blue-50 text-blue-700 border-blue-200';
    if (platform === 'eBay') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    return 'bg-zinc-100 text-zinc-700 border-zinc-200';
  };

  const productsWithAlerts = products.map(product => ({
    ...product,
    alert: getProductAlert(product.id)
  }));

  return (
    <DashboardLayout>
      <ConfirmDialogComponent />

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Trackers
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            {products.length} {products.length === 1 ? 'product' : 'products'} currently monitored
          </p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium shadow-xs transition-colors cursor-pointer shrink-0"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          Add product
        </button>
      </div>

      {/* Loading Skeletons */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="bg-white rounded-2xl border border-zinc-200/80 p-5 animate-pulse">
              <div className="aspect-[4/3] bg-zinc-100 rounded-xl mb-4" />
              <div className="h-4 bg-zinc-100 rounded w-4/5 mb-2" />
              <div className="h-3 bg-zinc-100 rounded w-1/3 mb-4" />
              <div className="h-16 bg-zinc-100 rounded-xl" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && products.length === 0 && (
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-14 text-center shadow-xs">
          <div className="w-12 h-12 rounded-xl bg-zinc-100 text-zinc-400 mx-auto mb-4 flex items-center justify-center">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
            </svg>
          </div>
          <h3 className="text-base font-semibold text-zinc-900 mb-1.5">No tracked products yet</h3>
          <p className="text-sm text-zinc-500 max-w-sm mx-auto mb-6">
            Start tracking products to monitor price history and receive instant alerts when targets are met.
          </p>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Add your first product
          </button>
        </div>
      )}

      {/* Products Grid */}
      {!loading && products.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {productsWithAlerts.map((product) => {
            const isPriceBelow = product.alert && product.currentPrice <= product.alert.targetPrice;
            const priceDrop = product.alert ? calculatePriceDrop(product.currentPrice, product.alert.targetPrice) : 0;

            return (
              <div
                key={product.id}
                className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs hover:shadow-md hover:border-zinc-300 transition-all duration-200 flex flex-col overflow-hidden"
              >
                {/* Product Image */}
                <div className="aspect-[4/3] bg-zinc-50 border-b border-zinc-100 flex items-center justify-center relative p-5">
                  <ProductImage
                    src={product.imageUrl}
                    alt={product.title}
                    className="w-full h-full object-contain"
                    placeholderClassName="w-10 h-10 text-zinc-300"
                  />

                  {/* Platform Badge */}
                  <span className={`absolute top-3 left-3 px-2.5 py-0.5 text-[11px] font-medium rounded-full border ${getPlatformBadgeClass(product.platform)}`}>
                    {product.platform}
                  </span>

                {product.inStock === false &&
                  (product.metadata?.availabilityStatus === 'OUT_OF_STOCK' || product.metadata?.availabilityStatus === 'out_of_stock') && (
                    <span className="absolute bottom-3 left-3 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-semibold">
                      Out of stock
                    </span>
                  )}
                  <div className="absolute top-3 right-3 flex items-center gap-1.5">
                    {isPriceBelow && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-semibold">
                        {priceDrop}% drop
                      </span>
                    )}
                    {product.alert && (
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${
                        product.alert.active
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                      }`}>
                        {product.alert.active ? 'Alert on' : 'Paused'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Details */}
                <div className="p-5 flex-1 flex flex-col">
                  <h3 className="text-sm font-semibold text-zinc-900 mb-3 line-clamp-2 leading-snug">
                    {product.title}
                  </h3>

                  {/* Price Card */}
                  <div className="rounded-xl bg-zinc-50 border border-zinc-200/70 p-3.5 mb-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[11px] font-medium text-zinc-500">Current price</p>
                        <p className={`text-xl font-bold tabular-nums ${
                          isExplicitlyOutOfStock(product) ? 'text-rose-600' : 'text-zinc-950'
                        }`}>
                          {formatProductPrice(product, currency)}
                        </p>
                      </div>
                      <button
                        onClick={() => handleUpdatePrice(product.id)}
                        className="w-8 h-8 rounded-lg bg-white border border-zinc-200 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 flex items-center justify-center transition-colors cursor-pointer"
                        title="Refresh price"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
                        </svg>
                      </button>
                    </div>

                    {product.alert ? (
                      <div className="pt-2.5 border-t border-zinc-200/70 flex items-center justify-between">
                        <div>
                          <p className="text-[11px] font-medium text-zinc-500">Target price</p>
                          <p className={`text-sm font-semibold tabular-nums ${isPriceBelow ? 'text-emerald-600' : 'text-zinc-900'}`}>
                            {formatPrice(product.alert.targetPrice, product.currency || 'INR', currency)}
                          </p>
                        </div>
                        <button
                          onClick={() => handleEditAlert(product)}
                          className="w-7 h-7 rounded-md bg-white border border-zinc-200 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 flex items-center justify-center transition-colors cursor-pointer"
                          title="Edit target price"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" />
                          </svg>
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => handleEditAlert(product)}
                        className="w-full py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/70 text-xs font-medium transition-colors cursor-pointer"
                      >
                        Set target price alert
                      </button>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="mt-auto space-y-2">
                    <button
                      onClick={() => handleFindSimilar(product)}
                      className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors cursor-pointer"
                    >
                      Find on other sites
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => window.open(product.url, '_blank')}
                        className="py-2 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium transition-colors cursor-pointer"
                      >
                        View product
                      </button>
                      {product.alert ? (
                        <button
                          onClick={() => handleToggleActive(product.alert)}
                          className="py-2 px-3 rounded-lg bg-white hover:bg-zinc-50 text-zinc-700 border border-zinc-200 text-xs font-medium transition-colors cursor-pointer"
                        >
                          {product.alert.active ? 'Pause alert' : 'Activate'}
                        </button>
                      ) : (
                        <button
                          onClick={() => handleRemoveProduct(product.id)}
                          className="py-2 px-3 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-medium transition-colors cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    {product.alert && (
                      <button
                        onClick={() => handleRemoveProduct(product.id)}
                        className="w-full py-1.5 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        Remove tracker
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Alert Price Modal */}
      {showEditModal && selectedProduct && createPortal(
        <div
          className="fixed inset-0 bg-zinc-950/45 backdrop-blur-xs flex items-center justify-center z-[110] p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowEditModal(false);
              setSelectedProduct(null);
            }
          }}
        >
          <div className="bg-white rounded-2xl border border-zinc-200 max-w-md w-full shadow-2xl animate-dialog-enter overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100">
              <h2 className="text-lg font-semibold text-zinc-900">Edit price alert</h2>
              <p className="text-xs text-zinc-500 mt-0.5 line-clamp-1">{selectedProduct?.title}</p>
            </div>
            <div className="p-6">
              <div className="mb-4">
                <label className="block text-sm font-medium text-zinc-700 mb-1.5">
                  Target price ({selectedProduct.currency})
                </label>
                <input
                  type="number"
                  value={editingAlertPrice}
                  onChange={(e) => setEditingAlertPrice(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-200 text-zinc-900 text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  min="0"
                  step="100"
                />
              </div>
              <div className="rounded-xl bg-zinc-50 border border-zinc-200/70 p-3.5 mb-5 text-xs space-y-1">
                <p className="text-zinc-600">
                  Current price:{" "}
                  <span className="font-semibold text-zinc-900 tabular-nums">
                    {selectedProduct.currency}{selectedProduct.currentPrice?.toLocaleString()}
                  </span>
                </p>
                <p className="text-zinc-600">
                  Estimated savings:{" "}
                  <span className="font-semibold text-emerald-600 tabular-nums">
                    {selectedProduct.currency}{(selectedProduct.currentPrice - editingAlertPrice).toLocaleString()} ({calculatePriceDrop(selectedProduct.currentPrice, editingAlertPrice)}%)
                  </span>
                </p>
              </div>
              <div className="flex justify-end gap-2.5">
                <button
                  onClick={() => {
                    setShowEditModal(false);
                    setSelectedProduct(null);
                  }}
                  className="px-4 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-medium text-zinc-700 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveAlertPrice}
                  className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors cursor-pointer"
                >
                  Save changes
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modals */}
      {showAddModal && (
        <AddProductModal onClose={() => setShowAddModal(false)} />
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

      {showSetAlertModal && productForAlert && (
        <SetAlertModal
          isOpen={showSetAlertModal}
          product={productForAlert}
          onClose={() => {
            setShowSetAlertModal(false);
            setProductForAlert(null);
            dispatch(fetchAlerts());
          }}
        />
      )}
    </DashboardLayout>
  );
}

export default Trackers;
