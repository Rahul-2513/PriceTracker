import api from './api';

export const getProductInsights = async (productId) => {
  const res = await api.get(`/intelligence/${productId}/insights`, { withCredentials: true });
  return res.data;
};

export const getProductHistoryView = async (productId, range = '30d') => {
  const res = await api.get(`/intelligence/${productId}/history`, {
    params: { range },
    withCredentials: true,
  });
  return res.data;
};

export const getProductForecast = async (productId) => {
  const res = await api.get(`/intelligence/${productId}/forecast`, { withCredentials: true });
  return res.data;
};

export const getProductAnalysis = async (productId, refresh = false) => {
  const res = await api.get(`/intelligence/${productId}/analysis`, {
    params: refresh ? { refresh: 'true' } : {},
    withCredentials: true,
  });
  return res.data;
};

export const askProductAssistant = async (productId, question, history = []) => {
  const res = await api.post(
    `/intelligence/${productId}/ask`,
    { question, history },
    { withCredentials: true, timeout: 18000 }
  );
  return res.data;
};

export const getAdminOverview = async () => {
  const res = await api.get('/admin/overview', { withCredentials: true });
  return res.data;
};

export const getAdminQueues = async () => {
  const res = await api.get('/admin/queues', { withCredentials: true });
  return res.data;
};

export const getAdminScrapers = async () => {
  const res = await api.get('/admin/scrapers', { withCredentials: true });
  return res.data;
};

export const getAdminDlq = async () => {
  const res = await api.get('/admin/queues/dlq', { withCredentials: true });
  return res.data;
};

export const retryAdminDlqJob = async (jobId) => {
  const res = await api.post(`/admin/queues/dlq/${encodeURIComponent(jobId)}/retry`, {}, { withCredentials: true });
  return res.data;
};

export const getAdminAuditLogs = async (limit = 30) => {
  const res = await api.get('/admin/audit-logs', { params: { limit }, withCredentials: true });
  return res.data;
};
