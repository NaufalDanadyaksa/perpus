<script setup lang="ts">
import type { NotificationDto, NotificationType } from '@perpus/shared';
import { onClickOutside } from '@vueuse/core';
import {
  Bell,
  BookCheck,
  BookUp,
  CheckCheck,
  CircleAlert,
  Clock,
  Info,
  Receipt,
  RefreshCw,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { useNotificationsStore } from '@/stores/notifications';
import { formatRelativeTimeId } from '@/utils/date-display';

const notifications = useNotificationsStore();
const auth = useAuthStore();
const router = useRouter();

const open = ref(false);
const containerRef = ref<HTMLElement | null>(null);

onClickOutside(containerRef, () => {
  open.value = false;
});

const badgeLabel = computed(() => {
  if (notifications.unreadCount > 99) {
    return '99+';
  }
  return String(notifications.unreadCount);
});

const NOTIFICATION_ICON_MAP: Record<NotificationType, LucideIcon> = {
  DUE_REMINDER: Clock,
  OVERDUE_ALERT: CircleAlert,
  LOAN_CREATED: BookUp,
  LOAN_RETURNED: BookCheck,
  LOAN_RENEWED: RefreshCw,
  FINE_ISSUED: Receipt,
  FINE_PAID: Receipt,
  ACCOUNT_STATUS: ShieldAlert,
  SYSTEM: Info,
};

function resolveTargetRoute(item: NotificationDto): string {
  if (auth.isStaffOrAdmin) {
    if (item.type === 'FINE_ISSUED' || item.type === 'FINE_PAID') {
      return '/admin/fines';
    }
    if (
      item.type === 'LOAN_CREATED' ||
      item.type === 'LOAN_RETURNED' ||
      item.type === 'LOAN_RENEWED' ||
      item.type === 'OVERDUE_ALERT'
    ) {
      return '/admin/loans';
    }
    return '/notifications';
  }

  if (item.type === 'FINE_ISSUED' || item.type === 'FINE_PAID') {
    return '/member/loans?tab=fines';
  }
  if (
    item.type === 'LOAN_CREATED' ||
    item.type === 'LOAN_RETURNED' ||
    item.type === 'LOAN_RENEWED' ||
    item.type === 'DUE_REMINDER' ||
    item.type === 'OVERDUE_ALERT'
  ) {
    return '/member/loans';
  }
  if (item.type === 'ACCOUNT_STATUS') {
    return '/member/card';
  }
  return '/notifications';
}

async function handleSelectItem(item: NotificationDto): Promise<void> {
  open.value = false;
  if (!item.isRead) {
    try {
      await notifications.markRead(item.id);
    } catch {
      // Tetap lanjutkan navigasi
    }
  }
  await router.push(resolveTargetRoute(item));
}

async function handleMarkAll(): Promise<void> {
  try {
    await notifications.markAllRead();
  } catch {
    // Ditangani rollback di store
  }
}
</script>

<template>
  <div ref="containerRef" class="relative">
    <button
      type="button"
      aria-label="Notifikasi"
      :aria-expanded="open"
      class="relative inline-flex items-center justify-center w-10 h-10 rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low transition-colors cursor-pointer"
      @click="open = !open"
    >
      <Bell class="w-4 h-4" aria-hidden="true" />
      <span
        v-if="notifications.unreadCount > 0"
        role="status"
        class="absolute -top-1.5 -right-1.5 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-primary text-on-primary text-label-sm tabular"
      >
        {{ badgeLabel }}
      </span>
    </button>

    <div
      v-if="open"
      class="absolute right-0 mt-2 w-80 sm:w-96 bg-surface-container-lowest rounded-md border border-outline-variant/70 z-40 overflow-hidden"
    >
      <header
        class="px-4 py-3 bg-surface-container-low border-b border-outline-variant flex items-center justify-between gap-2"
      >
        <span class="text-title-md text-on-surface">Notifikasi</span>
        <button
          v-if="notifications.unreadCount > 0"
          type="button"
          class="inline-flex items-center gap-1 text-label-md text-primary hover:underline cursor-pointer"
          @click="handleMarkAll"
        >
          <CheckCheck class="w-3.5 h-3.5" aria-hidden="true" />
          <span>Tandai semua dibaca</span>
        </button>
      </header>

      <div v-if="notifications.latest.length === 0" class="px-4 py-8 text-center">
        <p class="text-body-sm text-on-surface-variant">Belum ada notifikasi terbaru.</p>
      </div>

      <ul v-else class="divide-y divide-outline-variant/50 max-h-80 overflow-y-auto">
        <li v-for="item in notifications.latest" :key="item.id">
          <button
            type="button"
            :class="[
              'w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer',
              item.isRead
                ? 'bg-surface-container-lowest hover:bg-surface-container-low/60'
                : 'bg-surface-variant/30 hover:bg-surface-variant/50',
            ]"
            @click="handleSelectItem(item)"
          >
            <component
              :is="NOTIFICATION_ICON_MAP[item.type]"
              class="w-4 h-4 text-primary shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div class="flex-1 min-w-0">
              <div class="flex items-center justify-between gap-2">
                <p class="text-label-lg text-on-surface truncate">{{ item.title }}</p>
                <span
                  v-if="!item.isRead"
                  class="w-2 h-2 rounded-full bg-primary shrink-0"
                  aria-label="Belum dibaca"
                />
              </div>
              <p class="text-body-sm text-on-surface-variant line-clamp-2 mt-0.5">
                {{ item.message }}
              </p>
              <span class="text-label-sm text-outline mt-1 block">
                {{ formatRelativeTimeId(item.createdAt) }}
              </span>
            </div>
          </button>
        </li>
      </ul>

      <footer
        class="px-4 py-2.5 bg-surface-container-low border-t border-outline-variant text-center"
      >
        <RouterLink
          to="/notifications"
          class="text-label-md text-primary hover:underline"
          @click="open = false"
        >
          Lihat semua notifikasi
        </RouterLink>
      </footer>
    </div>
  </div>
</template>
