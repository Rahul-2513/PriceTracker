import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import DashboardLayout from "../layouts/DashboardLayout";
import { fetchProducts } from "../store/productSlice";
import {
  getProductInsights,
  getProductHistoryView,
  getProductForecast,
  getProductAnalysis,
  askProductAssistant,
} from "../utils/intelligenceApi";
import { showErrorToast } from "../components/ui/Toast";
import { formatPrice, getActiveCurrency } from "../utils/currency";

const REC_STYLES = {
  BUY_NOW: "bg-emerald-50 border-emerald-200 text-emerald-700",
  WAIT: "bg-amber-50 border-amber-200 text-amber-700",
  PRICE_IS_REASONABLE: "bg-indigo-50 border-indigo-200 text-indigo-700",
  INSUFFICIENT_DATA: "bg-zinc-100 border-zinc-200 text-zinc-700",
};

const RANGE_OPTIONS = [
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "90d", label: "90 days" },
  { key: "all", label: "All time" },
];

const QUICK_PROMPTS = [
  "Should I buy this product?",
  "What was its price 30 days ago?",
  "What is the lowest recorded price?",
  "Is it currently in stock?",
];

const GAP_THRESHOLD_MS = 36 * 60 * 60 * 1000; // Break line if consecutive observations are >36h apart

const formatTimestamp = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

function InteractiveHistoryChart({ observations, baseCurrency, displayCurrency }) {
  const width = 680;
  const height = 250;
  const padding = { top: 20, right: 20, bottom: 32, left: 68 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  const points = useMemo(() => {
    if (!Array.isArray(observations)) return [];
    return observations
      .filter((o) => typeof o.price === "number" && Number.isFinite(o.price) && o.price > 0 && o.scrapedAt)
      .map((o) => ({
        ...o,
        ts: new Date(o.scrapedAt).getTime(),
      }))
      .sort((a, b) => a.ts - b.ts);
  }, [observations]);

  if (points.length === 0) {
    return (
      <div className="rounded-xl bg-zinc-50 border border-zinc-200/70 p-8 text-center text-sm text-zinc-500">
        No valid price observations recorded for this period yet.
      </div>
    );
  }

  const prices = points.map((p) => p.price);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const isFlat = maxPrice === minPrice;
  const priceRange = isFlat ? 1 : maxPrice - minPrice;

  const minTs = points[0].ts;
  const maxTs = points[points.length - 1].ts;
  const tsRange = Math.max(maxTs - minTs, 1);

  const getX = (ts) => (points.length === 1 ? chartWidth / 2 : ((ts - minTs) / tsRange) * chartWidth);
  const getY = (price) =>
    isFlat ? chartHeight / 2 : chartHeight - ((price - minPrice) / priceRange) * chartHeight;

  // Build disconnected SVG path segments wherever a gap exceeds 36 hours
  const segments = [];
  let currentSeg = [];
  for (let i = 0; i < points.length; i += 1) {
    const pt = points[i];
    if (i > 0 && pt.ts - points[i - 1].ts > GAP_THRESHOLD_MS) {
      if (currentSeg.length > 0) segments.push(currentSeg);
      currentSeg = [];
    }
    currentSeg.push(pt);
  }
  if (currentSeg.length > 0) segments.push(currentSeg);

  const formatShortDate = (ts) =>
    new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto max-h-[280px] overflow-visible">
        <g transform={`translate(${padding.left}, ${padding.top})`}>
          {[0, 1, 2, 3, 4].map((i) => {
            const y = (i / 4) * chartHeight;
            const rawPrice = isFlat
              ? maxPrice + (2 - i) * Math.max(Math.round(maxPrice * 0.05), 1)
              : maxPrice - (i / 4) * priceRange;
            return (
              <g key={i}>
                <line x1="0" y1={y} x2={chartWidth} y2={y} stroke="#e4e4e7" strokeDasharray="3 3" />
                <text x="-10" y={y + 4} textAnchor="end" fontSize="11" fill="#71717a">
                  {formatPrice(Math.max(0, rawPrice), baseCurrency, displayCurrency)}
                </text>
              </g>
            );
          })}

          {points.length === 1 && (
            <line
              x1="0"
              y1={chartHeight / 2}
              x2={chartWidth}
              y2={chartHeight / 2}
              stroke="#4f46e5"
              strokeWidth="1.5"
              strokeDasharray="5 5"
              opacity="0.55"
            />
          )}

          {segments.map((seg, idx) => {
            if (seg.length < 2) return null;
            const d = `M ${seg.map((p) => `${getX(p.ts)},${getY(p.price)}`).join(" L ")}`;
            return (
              <path
                key={idx}
                d={d}
                fill="none"
                stroke="#4f46e5"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}

          {points.map((pt) => (
            <circle
              key={pt.id || pt.ts}
              cx={getX(pt.ts)}
              cy={getY(pt.price)}
              r="4.2"
              fill="#4f46e5"
              stroke="white"
              strokeWidth="2"
              className="cursor-pointer"
            >
              <title>{`${formatShortDate(pt.ts)}: ${formatPrice(pt.price, baseCurrency, displayCurrency)} (${pt.source || "SCRAPER"})`}</title>
            </circle>
          ))}

          <text x="0" y={chartHeight + 22} fontSize="11" fill="#71717a" textAnchor="start">
            {formatShortDate(minTs)}
          </text>
          {points.length > 1 && (
            <text x={chartWidth} y={chartHeight + 22} fontSize="11" fill="#71717a" textAnchor="end">
              {formatShortDate(maxTs)}
            </text>
          )}
        </g>
      </svg>
    </div>
  );
}

function Intelligence() {
  const dispatch = useDispatch();
  const { products, loading: productsLoading } = useSelector((state) => state.products);
  const [selectedId, setSelectedId] = useState("");
  const [range, setRange] = useState("30d");
  const [insights, setInsights] = useState(null);
  const [historyView, setHistoryView] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [forecast, setForecast] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);

  // Per-product conversation state prevents cross-product leakage
  const [chatByProduct, setChatByProduct] = useState({});
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [chatError, setChatError] = useState(null); // { message, lastQuestion }
  const [currency, setCurrency] = useState(getActiveCurrency);

  useEffect(() => {
    const onCurrencyChange = (e) => setCurrency(e.detail || getActiveCurrency());
    window.addEventListener("spt-currency-change", onCurrencyChange);
    return () => window.removeEventListener("spt-currency-change", onCurrencyChange);
  }, []);

  useEffect(() => {
    dispatch(fetchProducts());
  }, [dispatch]);

  const activeProductId = selectedId || products[0]?.id || "";
  const activeProduct = products.find((p) => p.id === activeProductId);
  const baseCurrency = historyView?.currency || activeProduct?.currency || "INR";
  const fmt = (val) =>
    typeof val === "number" ? formatPrice(val, baseCurrency, currency) : "—";

  const activeMessages = activeProductId ? chatByProduct[activeProductId] || [] : [];

  useEffect(() => {
    if (!activeProductId) return;
    let cancelled = false;
    setLoading(true);
    setChatError(null);
    setQuestion("");

    Promise.all([
      getProductInsights(activeProductId),
      getProductForecast(activeProductId),
      getProductAnalysis(activeProductId),
    ])
      .then(([ins, fc, an]) => {
        if (cancelled) return;
        setInsights(ins.data);
        setForecast(fc.data);
        setAnalysis(an.data);
      })
      .catch((err) => {
        if (!cancelled) {
          showErrorToast(err.response?.data?.message || "Failed to load price intelligence");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeProductId]);

  useEffect(() => {
    if (!activeProductId) return;
    let cancelled = false;
    setHistoryLoading(true);

    getProductHistoryView(activeProductId, range)
      .then((res) => {
        if (!cancelled) setHistoryView(res.data);
      })
      .catch((err) => {
        if (!cancelled) {
          showErrorToast(err.response?.data?.message || "Failed to load price history");
        }
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeProductId, range]);

  const submitQuestion = async (rawQuestion) => {
    const trimmed = String(rawQuestion || "").trim();
    if (!trimmed || !activeProductId) return;

    const priorHistory = (chatByProduct[activeProductId] || []).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setAsking(true);
    setChatError(null);
    setQuestion("");

    setChatByProduct((prev) => ({
      ...prev,
      [activeProductId]: [
        ...(prev[activeProductId] || []),
        { id: `u-${Date.now()}`, role: "user", content: trimmed },
      ],
    }));

    try {
      const res = await askProductAssistant(activeProductId, trimmed, priorHistory);
      setChatByProduct((prev) => ({
        ...prev,
        [activeProductId]: [
          ...(prev[activeProductId] || []),
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: res.data.answer,
            source: res.data.source,
            observationCount: res.data.observationCount,
          },
        ],
      }));
    } catch (err) {
      setChatError({
        message: err.response?.data?.message || err.message || "Assistant request failed. Please try again.",
        lastQuestion: trimmed,
      });
    } finally {
      setAsking(false);
    }
  };

  const handleAsk = (e) => {
    e.preventDefault();
    submitQuestion(question);
  };

  const handleRefreshAnalysis = async () => {
    if (!activeProductId) return;
    setLoading(true);
    try {
      const res = await getProductAnalysis(activeProductId, true);
      setAnalysis(res.data);
    } catch (err) {
      showErrorToast(err.response?.data?.message || "Failed to refresh analysis");
    } finally {
      setLoading(false);
    }
  };

  const hStats = historyView?.stats || {};
  const coverage = historyView?.coverage || {};

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            AI Price Intelligence
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Historical price tracking, forecasts, and a grounded per-product shopping assistant.
          </p>
        </div>

        {products.length > 0 && (
          <select
            value={activeProductId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="h-9 px-3 rounded-lg border border-zinc-200 bg-white text-sm text-zinc-900 max-w-xs cursor-pointer"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {!productsLoading && products.length === 0 && (
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-12 text-center shadow-xs">
          <p className="text-base font-semibold text-zinc-900 mb-1">No tracked products</p>
          <p className="text-sm text-zinc-500">Add a product first to inspect price intelligence and forecasts.</p>
        </div>
      )}

      {loading && (
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="bg-white rounded-2xl border border-zinc-200/80 p-6 animate-pulse h-32" />
          ))}
        </div>
      )}

      {!loading && activeProductId && insights && (
        <div className="space-y-6">
          {/* Interactive Price History Section */}
          <section className="bg-white rounded-2xl border border-zinc-200/80 p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-900">Price history</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Last successful check: {formatTimestamp(historyView?.lastSuccessfulObservation || insights.lastSuccessfulObservation)}
                  {" · "}Original currency: <strong className="text-zinc-700">{baseCurrency}</strong>
                </p>
              </div>
              <div className="inline-flex p-1 rounded-lg bg-zinc-100 border border-zinc-200/80 self-start">
                {RANGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setRange(opt.key)}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      range === opt.key
                        ? "bg-white text-zinc-950 shadow-xs"
                        : "text-zinc-600 hover:text-zinc-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {historyLoading ? (
              <div className="h-56 rounded-xl bg-zinc-50 animate-pulse" />
            ) : (
              <>
                <InteractiveHistoryChart
                  observations={historyView?.observations || []}
                  baseCurrency={baseCurrency}
                  displayCurrency={currency}
                />

                {coverage.isPartial && (
                  <p className="mt-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    Partial coverage: {coverage.observationCount} valid observation(s) spanning {coverage.spanDays} day(s) out of the requested {historyView?.requestedDays} days. Missing days are shown as gaps rather than filled with estimated prices.
                  </p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-5">
                  {[
                    { label: "Current", value: fmt(hStats.currentPrice) },
                    { label: "Lowest", value: fmt(hStats.allTimeLow) },
                    { label: "Highest", value: fmt(hStats.allTimeHigh) },
                    { label: "Average", value: fmt(hStats.average) },
                    {
                      label: "Price change",
                      value:
                        typeof hStats.periodChangePercent === "number"
                          ? `${hStats.periodChangePercent >= 0 ? "+" : ""}${hStats.periodChangePercent.toFixed(2)}%`
                          : "—",
                    },
                    { label: "Observations", value: String(coverage.observationCount ?? 0) },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-xl bg-zinc-50 border border-zinc-200/70 p-3">
                      <p className="text-[11px] text-zinc-500">{stat.label}</p>
                      <p className="text-sm font-bold text-zinc-950 tabular-nums mt-0.5">{stat.value}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          {/* AI Shopping Assistant (Works with 0, 1, or many observations) */}
          <section className="bg-white rounded-2xl border border-zinc-200/80 p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-base font-semibold text-zinc-900">AI shopping assistant</h2>
                <p className="text-xs text-zinc-500">
                  Scoped to <strong className="text-zinc-700">{activeProduct?.title}</strong> · {insights.stats.dataPoints} observation(s) recorded
                </p>
              </div>
              {activeMessages.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setChatByProduct((prev) => ({
                      ...prev,
                      [activeProductId]: [],
                    }))
                  }
                  className="text-xs text-zinc-500 hover:text-zinc-900 cursor-pointer"
                >
                  Clear chat
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2 mb-4">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={asking}
                  onClick={() => submitQuestion(prompt)}
                  className="px-3 py-1.5 rounded-full bg-zinc-100 hover:bg-zinc-200 text-xs text-zinc-700 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {activeMessages.length > 0 && (
              <div className="space-y-3 mb-4 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
                {activeMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-zinc-900 text-white ml-8"
                        : "bg-zinc-50 border border-zinc-200/80 text-zinc-800 mr-8"
                    }`}
                  >
                    <p>{msg.content}</p>
                    {msg.role === "assistant" && (
                      <p className="text-[11px] text-zinc-400 mt-1.5">
                        Source: {msg.source} · Based on {msg.observationCount ?? insights.stats.dataPoints} observation(s)
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {chatError && (
              <div className="mb-3 rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-700 flex items-center justify-between gap-3">
                <span>{chatError.message}</span>
                <button
                  type="button"
                  onClick={() => submitQuestion(chatError.lastQuestion)}
                  className="font-semibold underline cursor-pointer shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            <form onSubmit={handleAsk} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about current price, stock status, history, or whether to buy..."
                className="flex-1 px-3.5 py-2.5 rounded-lg bg-zinc-50 border border-zinc-200 text-sm text-zinc-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={asking || !question.trim()}
                className="px-5 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
              >
                {asking ? "Thinking..." : "Ask"}
              </button>
            </form>
          </section>

          {/* AI Recommendation Card (retains minimum data requirement) */}
          {analysis && (
            <section className="bg-white rounded-2xl border border-zinc-200/80 p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <span className={`px-3 py-1 rounded-full border text-xs font-semibold ${REC_STYLES[analysis.recommendation] || REC_STYLES.INSUFFICIENT_DATA}`}>
                    {analysis.recommendation?.replaceAll("_", " ")}
                  </span>
                  <span className="text-xs text-zinc-500">
                    Confidence: <strong className="text-zinc-900">{analysis.confidence}</strong> · Source: <strong className="text-zinc-900">{analysis.source}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleRefreshAnalysis}
                  className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer"
                >
                  Refresh analysis
                </button>
              </div>
              <p className="text-sm text-zinc-700 leading-relaxed mb-4">{analysis.summary}</p>
              {analysis.suggestedTargetPrice && (
                <p className="text-xs text-zinc-600 mb-3">
                  Suggested target price: <strong className="text-emerald-600 tabular-nums">{fmt(analysis.suggestedTargetPrice)}</strong>
                </p>
              )}
              {analysis.supportingEvidence?.length > 0 && (
                <ul className="space-y-1 text-xs text-zinc-600 list-disc pl-5 mb-3">
                  {analysis.supportingEvidence.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              )}
              <p className="text-[11px] text-zinc-400">
                Buy-or-wait recommendations require at least 2 verified observations and are not guaranteed future prices.
              </p>
            </section>
          )}

          {/* Price Prediction (retains minimum data requirement) */}
          <section className="bg-white rounded-2xl border border-zinc-200/80 p-6 shadow-xs">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-semibold text-zinc-900">Price forecast</h2>
              {forecast?.method && (
                <span className="text-xs text-zinc-500">
                  Method: <strong className="text-zinc-900">{forecast.method.replaceAll("_", " ")}</strong> · Reliability: <strong className="text-zinc-900">{forecast.confidenceLevel}</strong>
                </span>
              )}
            </div>

            {!forecast?.sufficientData ? (
              <div className="rounded-xl bg-zinc-50 border border-zinc-200/70 p-5 text-sm text-zinc-600">
                {forecast?.message || "Insufficient historical observations to generate a forecast."}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
                  {forecast.forecasts.map((f) => (
                    <div key={f.horizonDays} className="rounded-xl bg-zinc-50 border border-zinc-200/70 p-4">
                      <p className="text-xs font-medium text-zinc-500">Next {f.horizonDays} days (estimate)</p>
                      <p className="text-xl font-bold text-zinc-950 tabular-nums mt-1">{fmt(f.predictedPrice)}</p>
                      <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                        Range: {fmt(f.lowerBound)} – {fmt(f.upperBound)}
                      </p>
                    </div>
                  ))}
                </div>
                {forecast.metrics?.backtestPoints > 0 && (
                  <p className="text-xs text-zinc-500">
                    Backtest metrics ({forecast.metrics.backtestPoints} pts) — MAE: {fmt(forecast.metrics.mae)} · RMSE: {fmt(forecast.metrics.rmse)} · MAPE: {forecast.metrics.mape ?? "—"}%
                  </p>
                )}
                <p className="text-[11px] text-zinc-400 mt-2">{forecast.disclaimer}</p>
              </>
            )}
          </section>
        </div>
      )}
    </DashboardLayout>
  );
}

export default Intelligence;
