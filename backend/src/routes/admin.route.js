import { Router } from 'express';
import { verifyJWT } from '../middlewares/auth.middleware.js';
import { requireAdminOrWorker } from '../utils/authorization.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import {
    getAdminOverview,
    getScraperStatsByPlatform,
    getAdminQueues,
    getAdminDlq,
    retryDlqWithAudit,
    getAdminAuditLogs,
} from '../services/adminMonitor.service.js';

const router = Router();

// Strictly protect every admin endpoint on the backend
router.use(verifyJWT);
router.use(requireAdminOrWorker);

router.get('/overview', asyncHandler(async (req, res) => {
    const overview = await getAdminOverview();
    return res.status(200).json(new ApiResponse(200, overview, 'Admin overview retrieved'));
}));

router.get('/scrapers', asyncHandler(async (req, res) => {
    const scrapers = await getScraperStatsByPlatform();
    return res.status(200).json(new ApiResponse(200, { scrapers }, 'Scraper metrics retrieved'));
}));

router.get('/queues', asyncHandler(async (req, res) => {
    const queues = await getAdminQueues();
    return res.status(200).json(new ApiResponse(200, { queues }, 'Queue metrics retrieved'));
}));

router.get('/queues/dlq', asyncHandler(async (req, res) => {
    const jobs = await getAdminDlq();
    return res.status(200).json(new ApiResponse(200, { jobs }, 'Dead-letter jobs retrieved'));
}));

router.post('/queues/dlq/:jobId/retry', asyncHandler(async (req, res) => {
    const result = await retryDlqWithAudit(req.user.id, req.params.jobId);
    if (!result) {
        throw new ApiError(404, 'Dead-letter job not found');
    }
    return res.status(200).json(new ApiResponse(200, result, 'Dead-letter job re-enqueued'));
}));

router.get('/audit-logs', asyncHandler(async (req, res) => {
    const logs = await getAdminAuditLogs(req.query?.limit);
    return res.status(200).json(new ApiResponse(200, { logs }, 'Audit logs retrieved'));
}));

export default router;
