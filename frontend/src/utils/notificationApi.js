import api from './api';

export const getNotifications = async ({ unreadOnly = false, limit = 50 } = {}) => {
  const response = await api.get('/notifications', {
    params: { unreadOnly, limit },
    withCredentials: true,
  });
  return response.data;
};

export const markNotificationRead = async (notificationId) => {
  const response = await api.patch(`/notifications/${notificationId}/read`, {}, {
    withCredentials: true,
  });
  return response.data;
};

export const markAllNotificationsRead = async () => {
  const response = await api.patch('/notifications/read-all', {}, {
    withCredentials: true,
  });
  return response.data;
};

export const deleteNotification = async (notificationId) => {
  const response = await api.delete(`/notifications/${notificationId}`, {
    withCredentials: true,
  });
  return response.data;
};
