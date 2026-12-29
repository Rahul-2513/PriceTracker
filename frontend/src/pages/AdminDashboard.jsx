import { useCallback, useEffect, useState } from "react";
import DashboardLayout from "../layouts/DashboardLayout";
import {
  getAdminOverview,
  getAdminQueues,
  getAdminScrapers,
  getAdminDlq,
  retryAdminDlqJob,
  getAdminAuditLogs,
} from "../utils/intelligenceApi";
import { showSuccessToast, showErrorToast } from "../components/ui/Toast";

function AdminDashboard() {
  const [overview, setOverview] = useState(null);
  const [queues, setQueues] = useState(null);
  const [scrapers, setScrapers] = useState([]);
  const [dlqJobs, setDlqJobs] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ov, q, sc, dlq, logs] = await Promise.all([
        getAdminOverview(),
        getAdminQueues(),
        getAdminScrapers(),
        getAdminDlq(),
        getAdminAuditLogs(25),
      ]);
      setOverview(ov.data);
      setQueues(q.data.queues);
      setScrapers(sc.data.scrapers || []);
      setDlqJobs(dlq.data.jobs || []);
      setAuditLogs(logs.data.logs || []);
    } catch (err) {
      setError(
        err.response?.status === 403
          ? "Administrator authorization is required to view this dashboard."
          : err.response?.data?.message || "Failed to load admin metrics."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRetry = async (jobId) => {
    try {
      await retryAdminDlqJob(jobId);
      showSuccessToast("Job re-enqueued and logged in audit trail");
      loadAll();
    } catch (err) {
      showErrorToast(err.response?.data?.message || "Failed to retry job");
    }
  };

  return (
    <DashboardLayout>
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Admin Monitoring</h1>
          <p className="text-sm text-zinc-500 mt-0.5">System health, BullMQ queues, scraper metrics, and audit trail.</p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="px-4 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-5 text-sm text-rose-700 mb-6">
          {error}
        </div>
      )}

      {loading && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-zinc-200/80 p-5 h-24 animate-pulse" />
          ))}
        </div>
      )}

      {!loading && !error && overview && (
        <div className="space-y-6">
          {/* Overview KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-zinc-200/80 p-5 shadow-xs">
              <p className="text-xs text-zinc-500">Users (active 30d)</p>
              <p className="text-2xl font-bold text-zinc-950 tabular-nums mt-1">
                {overview.users.total} <span className="text-sm font-medium text-zinc-400">({overview.users.activeLast30d})</span>
              </p>
            </div>
            <div className="bg-white rounded-xl border border-zinc-200/80 p-5 shadow-xs">
              <p className="text-xs text-zinc-500">Tracked products</p>
              <p className="text-2xl font-bold text-zinc-950 tabular-nums mt-1">{overview.products.total}</p>
            </div>
            <div className="bg-white rounded-xl border border-zinc-200/80 p-5 shadow-xs">
              <p className="text-xs text-zinc-500">Active alerts</p>
              <p className="text-2xl font-bold text-zinc-950 tabular-nums mt-1">{overview.alerts.active}</p>
            </div>
            <div className="bg-white rounded-xl border border-zinc-200/80 p-5 shadow-xs">
              <p className="text-xs text-zinc-500">In-app notifications</p>
              <p className="text-2xl font-bold text-zinc-950 tabular-nums mt-1">{overview.notifications.inAppSent}</p>
            </div>
          </div>

          {/* Queue Metrics */}
          {queues && (
            <section className="bg-white rounded-2xl border border-zinc-200/80 p-6 shadow-xs overflow-x-auto">
              <h2 className="text-base font-semibold text-zinc-900 mb-4">BullMQ queues</h2>
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-zinc-500 border-b border-zinc-200">
                  <tr>
                    <th className="py-2 pr-4">Queue</th>
                    <th className="py-2 px-3">Waiting</th>
                    <th className="py-2 px-3">Active</th>
                    <th className="py-2 px-3">Completed</th>
                    <th className="py-2 px-3">Failed</th>
                    <th className="py-2 px-3">Delayed</th>
                    <th className="py-2 pl-3">Schedulers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {Object.entries(queues).map(([name, info]) => (
                    <tr key={name}>
                      <td className="py-2.5 pr-4 font-medium text-zinc-900">{name}</td>
                      <td className="py-2.5 px-3 tabular-nums">{info.counts.waiting}</td>
                      <td className="py-2.5 px-3 tabular-nums">{info.counts.active}</td>
                      <td className="py-2.5 px-3 tabular-nums">{info.counts.completed}</td>
                      <td className="py-2.5 px-3 tabular-nums text-rose-600">{info.counts.failed}</td>
                      <td className="py-2.5 px-3 tabular-nums">{info.counts.delayed}</td>
                      <td className="py-2.5 pl-3 tabular-nums">{info.activeSchedulers}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* Scraper Metrics */}
          <section className="bg-white rounded-2xl border border-zinc-200/80 p-6 shadow-xs">
            <h2 className="text-base font-semibold text-zinc-900 mb-4">Scraper status by platform</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {scrapers.map((s) => (
                <div key={s.platform} className="rounded-xl bg-zinc-50 border border-zinc-200/70 p-4">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-sm text-zinc-900">{s.platform}</span>
                    <span className="text-xs font-semibold text-emerald-600 tabular-nums">{s.successRate}%</span>
                  </div>
                  <p className="text-xs text-zinc-500">
                    {s.totalProducts} products · {s.failedLastScrape} failed last check
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* DLQ Jobs */}
          <section className="bg-white rounded-2xl border border-zinc-200/80 p-6 shadow-xs">
            <h2 className="text-base font-semibold text-zinc-900 mb-4">Dead-letter queue ({dlqJobs.length})</h2>
            {dlqJobs.length === 0 ? (
              <p className="text-sm text-zinc-500">No terminally failed jobs.</p>
            ) : (
              <div className="space-y-2.5">
                {dlqJobs.map((job) => (
                  <div key={job.id} className="flex items-center justify-between gap-4 rounded-xl bg-zinc-50 border border-zinc-200/70 p-3.5 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-zinc-900 truncate">{job.data?.sourceQueue} — {job.data?.failureCategory}</p>
                      <p className="text-zinc-500 truncate">{job.data?.errorMessage}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRetry(job.id)}
                      className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white font-medium shrink-0 cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Audit Logs */}
          <section className="bg-white rounded-2xl border border-zinc-200/80 p-6 shadow-xs">
            <h2 className="text-base font-semibold text-zinc-900 mb-4">Admin audit logs</h2>
            {auditLogs.length === 0 ? (
              <p className="text-sm text-zinc-500">No admin actions recorded yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {auditLogs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between gap-4 py-2 border-b border-zinc-100 last:border-0">
                    <span className="font-medium text-zinc-900">{log.action} ({log.targetId || "—"})</span>
                    <span className="text-zinc-500">{new Date(log.createdAt).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </DashboardLayout>
  );
}

export default AdminDashboard;
