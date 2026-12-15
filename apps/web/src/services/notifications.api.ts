import type { ApiSuccess, NotificationDto, PaginatedMeta } from '@perpus/shared';
import { http } from './http';

export interface NotificationsListPayload {
  items: NotificationDto[];
  unreadCount: number;
  meta: PaginatedMeta;
}

export const notificationsApi = {
  async list(
    params: { page?: number; limit?: number; unreadOnly?: boolean } = {},
  ): Promise<NotificationsListPayload> {
    const { data } = await http.get<
      ApiSuccess<{ items: NotificationDto[]; unreadCount: number }, PaginatedMeta>
    >('/notifications', { params });
    return {
      items: data.data.items,
      unreadCount: data.data.unreadCount,
      meta: data.meta ?? { page: 1, limit: 20, total: data.data.items.length, totalPages: 1 },
    };
  },

  async getUnreadCount(): Promise<number> {
    const { data } = await http.get<ApiSuccess<{ unreadCount: number }>>(
      '/notifications/unread-count',
    );
    return data.data.unreadCount;
  },

  async markRead(id: string): Promise<void> {
    await http.patch(`/notifications/${encodeURIComponent(id)}/read`);
  },

  async markAllRead(): Promise<number> {
    const { data } = await http.patch<ApiSuccess<{ updated: number }>>('/notifications/read-all');
    return data.data.updated;
  },
};
