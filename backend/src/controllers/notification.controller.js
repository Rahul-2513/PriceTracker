import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { getAuthenticatedUserId } from '../utils/authorization.js';
import NotificationService from '../services/notification.service.js';

const getNotifications = asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { unreadOnly = 'false', limit = '50' } = req.query;

    const result = await NotificationService.getUserNotifications(userId, {
        unreadOnly: unreadOnly === 'true',
        limit
    });

    return res.status(200).json(
        new ApiResponse(200, result, 'Notifications retrieved successfully')
    );
});

const markNotificationRead = asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { notificationId } = req.params;

    const notification = await NotificationService.markAsRead(notificationId, userId);

    return res.status(200).json(
        new ApiResponse(200, notification, 'Notification marked as read')
    );
});

const markAllNotificationsRead = asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);

    const result = await NotificationService.markAllAsRead(userId);

    return res.status(200).json(
        new ApiResponse(200, result, 'All notifications marked as read')
    );
});

const deleteNotification = asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { notificationId } = req.params;

    await NotificationService.deleteNotification(notificationId, userId);

    return res.status(200).json(
        new ApiResponse(200, null, 'Notification deleted successfully')
    );
});

export {
    getNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification
};
