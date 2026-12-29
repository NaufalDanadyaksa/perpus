import { NOTIFICATION_POLL_MS, type NotificationDto } from '@perpus/shared';
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core';
import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { notificationsApi } from '@/services/notifications.api';

export const useNotificationsStore = defineStore('notifications', () => {
  const unreadCount = ref(0);
  const latest = ref<NotificationDto[]>([]);
  const loading = ref(false);
  const pollingEnabled = ref(false);

  const visibility = useDocumentVisibility();

  async function fetchLatest(): Promise<void> {
    loading.value = true;
    try {
      const payload = await notificationsApi.list({ page: 1, limit: 5 });
      latest.value = payload.items;
      unreadCount.value = payload.unreadCount;
    } catch {
      // Abaikan kegagalan polling latar belakang
    } finally {
      loading.value = false;
    }
  }

  async function refreshUnreadCount(): Promise<void> {
    try {
      unreadCount.value = await notificationsApi.getUnreadCount();
    } catch {
      // Abaikan kegagalan polling latar belakang
    }
  }

  const { pause, resume } = useIntervalFn(
    () => {
      if (visibility.value === 'visible') {
        void fetchLatest();
      }
    },
    NOTIFICATION_POLL_MS,
    { immediate: false },
  );

  watch(visibility, (current) => {
    if (!pollingEnabled.value) {
      return;
    }
    if (current === 'hidden') {
      pause();
    } else {
      void fetchLatest();
      resume();
    }
  });

  function startPolling(): void {
    pollingEnabled.value = true;
    void fetchLatest();
    if (visibility.value === 'visible') {
      resume();
    }
  }

  function stopPolling(): void {
    pollingEnabled.value = false;
    pause();
    unreadCount.value = 0;
    latest.value = [];
  }

  async function markRead(id: string): Promise<void> {
    const previousItems = latest.value.map((item) => ({ ...item }));
    const previousUnread = unreadCount.value;

    const target = latest.value.find((item) => item.id === id);
    if (target && !target.isRead) {
      target.isRead = true;
      unreadCount.value = Math.max(0, unreadCount.value - 1);
    }

    try {
      await notificationsApi.markRead(id);
    } catch (err) {
      latest.value = previousItems;
      unreadCount.value = previousUnread;
      throw err;
    }
  }

  async function markAllRead(): Promise<void> {
    const previousItems = latest.value.map((item) => ({ ...item }));
    const previousUnread = unreadCount.value;

    latest.value = latest.value.map((item) => ({ ...item, isRead: true }));
    unreadCount.value = 0;

    try {
      await notificationsApi.markAllRead();
    } catch (err) {
      latest.value = previousItems;
      unreadCount.value = previousUnread;
      throw err;
    }
  }

  return {
    unreadCount,
    latest,
    loading,
    fetchLatest,
    refreshUnreadCount,
    startPolling,
    stopPolling,
    markRead,
    markAllRead,
  };
});
