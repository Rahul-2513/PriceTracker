import { Router } from 'express';
import { verifyJWT } from '../middlewares/auth.middleware.js';
import { requireAdminOrWorker } from '../utils/authorization.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { getQueueMetrics, getDeadLetterJobs, retryDeadLetterJob } from '../services/queueMonitor.service.js';

const router = Router();

// Admin or internal worker only
router.use(verifyJWT);
router.use(requireAdminOrWorker);

router.get('/', asyncHandler(async (req, res) => {
    const metrics = await getQueueMetrics();
    return res.status(200).json(new ApiResponse(200, { queues: metrics }, 'Queue metrics retrieved'));
}));

router.get('/dlq', asyncHandler(async (req, res) => {
    const jobs = await getDeadLetterJobs(50);
    return res.status(200).json(new ApiResponse(200, { jobs }, 'Dead-letter jobs retrieved'));
}));

router.post('/dlq/:jobId/retry', asyncHandler(async (req, res) => {
    const result = await retryDeadLetterJob(req.params.jobId);
    if (!result) {
        throw new ApiError(404, 'Dead-letter job not found');
    }
    return res.status(200).json(new ApiResponse(200, result, 'Dead-letter job re-enqueued'));
}));

export default router;
