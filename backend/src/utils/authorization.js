import prisma from './prisma.js';
import { ApiError } from './ApiError.js';

/**
 * Verify request contains an authenticated user identity from JWT middleware.
 * Never trusts userId from request bodies.
 */
export const getAuthenticatedUserId = (req) => {
    const userId = req.user?.id;
    if (!userId) {
        throw new ApiError(401, 'User not authenticated');
    }
    return userId;
};

/**
 * Middleware to restrict routes to administrators or verified internal worker key.
 */
export const requireAdminOrWorker = (req, res, next) => {
    const workerKey = process.env.INTERNAL_WORKER_KEY;
    const providedKey = req.header('x-internal-worker-key');

    if (workerKey && providedKey && providedKey === workerKey) {
        req.isInternalWorker = true;
        return next();
    }

    if (!req.user?.id) {
        return res.status(401).json({
            success: false,
            message: 'User not authenticated'
        });
    }

    if (req.user.role !== 'ADMIN') {
        return res.status(403).json({
            success: false,
            message: 'Forbidden: administrator authorization required'
        });
    }

    return next();
};

/**
 * Fetch a product ONLY if it belongs to the specified user.
 * Throws 404 (not 403) so we do not leak whether another user's product exists.
 */
export const findOwnedProductOrThrow = async (productId, userId, options = {}) => {
    if (!productId || !userId) {
        throw new ApiError(404, 'Product not found');
    }

    const product = await prisma.product.findFirst({
        where: {
            id: productId,
            userId
        },
        ...options
    });

    if (!product) {
        throw new ApiError(404, 'Product not found');
    }

    return product;
};
