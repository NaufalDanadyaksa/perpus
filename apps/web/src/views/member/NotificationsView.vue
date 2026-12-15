<script setup lang="ts">
import {
  NOTIFICATION_TYPE_LABEL,
  type NotificationDto,
  type NotificationType,
  type PaginatedMeta,
} from '@perpus/shared';
import {
  BellOff,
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
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue';
import DateText from '@/components/ui/DateText.vue';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import { notificationsApi } from '@/services/notifications.api';
import { useAuthStore } from '@/stores/auth';
import { useNotificationsStore } from '@/stores/notifications';
import { useToastStore } from '@/stores/toast';
import { extractApiError } from '@/utils/api-error';
import { formatRelativeTimeId } from '@/utils/date-display';

const auth = useAuthStore();
const notificationsStore = useNotificationsStore();
const toast = useToastStore();
const router = useRouter();

const items = ref<NotificationDto[]>([]);
const meta = ref<PaginatedMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
const unreadCount = ref(0);
const unreadOnly = ref(false);
const loading = ref(true);
const error = ref<string | null>(null);

const ICON_MAP: Record<NotificationType, LucideIcon> = {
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

async function loadNotifications(page = 1): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    const res = await notificationsApi.list({
      page,
      limit: meta.value.limit,
      ...(unreadOnly.value ? { unreadOnly: true } : {}),
    });
    items.value = res.items;
    unreadCount.value = res.unreadCount;
    meta.value = res.meta;
  } catch (err) {
    error.value = extractApiError(err).message;
  } finally {
    loading.value = false;
  }
}

async function handleMarkAll(): Promise<void> {
  try {
    await notificationsStore.markAllRead();
    await loadNotifications(1);
    toast.success('Selesai', 'Semua notifikasi telah ditandai dibaca.');
  } catch (err) {
    toast.error('Gagal memproses', extractApiError(err).message);
  }
}

async function handleItemClick(item: NotificationDto): Promise<void> {
  if (!item.isRead) {
    try {
      await notificationsApi.markRead(item.id);
      item.isRead = true;
      unreadCount.value = Math.max(0, unreadCount.value - 1);
      void notificationsStore.fetchLatest();
    } catch {
      // Abaikan kegagalan mark read
    }
  }

  if (auth.isStaffOrAdmin) {
    if (item.type === 'FINE_ISSUED' || item.type === 'FINE_PAID') {
      await router.push('/admin/fines');
    } else if (
      item.type === 'LOAN_CREATED' ||
      item.type === 'LOAN_RETURNED' ||
      item.type === 'LOAN_RENEWED' ||
      item.type === 'OVERDUE_ALERT'
    ) {
      await router.push('/admin/loans');
    }
    return;
  }

  if (item.type === 'FINE_ISSUED' || item.type === 'FINE_PAID') {
    await router.push('/member/loans?tab=fines');
  } else if (item.type === 'ACCOUNT_STATUS') {
    await router.push('/member/card');
  } else if (item.type !== 'SYSTEM') {
    await router.push('/member/loans');
  }
}

onMounted(() => {
  void loadNotifications(1);
});
</script>

<template>
  <div class="max-w-3xl mx-auto flex flex-col gap-6">
    <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h1 class="text-display-md text-on-surface">Notifikasi</h1>
        <p class="text-body-md text-on-surface-variant tabular">
          {{ unreadCount }} pemberitahuan belum dibaca
        </p>
      </div>

      <div class="flex items-center gap-4">
        <BaseCheckbox
          v-model="unreadOnly"
          label="Belum dibaca saja"
          @update:model-value="loadNotifications(1)"
        />
        <BaseButton
          v-if="unreadCount > 0"
          variant="secondary"
          size="sm"
          @click="handleMarkAll"
        >
          <template #icon>
            <CheckCheck class="w-4 h-4" aria-hidden="true" />
          </template>
          Tandai semua dibaca
        </BaseButton>
      </div>
    </header>

    <ErrorState v-if="error" :message="error" @retry="loadNotifications(meta.page)" />

    <div v-else-if="loading" class="flex flex-col gap-3">
      <SkeletonBlock v-for="n in 4" :key="n" class-name="h-20 w-full" />
    </div>

    <EmptyState
      v-else-if="items.length === 0"
      :icon="BellOff"
      title="Tidak ada notifikasi"
      description="Pemberitahuan peminjaman, pengingat jatuh tempo, dan status denda akan muncul di sini."
    />

    <template v-else>
      <div class="bg-surface-container-lowest rounded border border-outline-variant/50 divide-y divide-outline-variant/50 overflow-hidden">
        <button
          v-for="item in items"
          :key="item.id"
          type="button"
          :class="[
            'w-full text-left p-4 sm:p-5 flex items-start gap-3.5 transition-colors cursor-pointer',
            item.isRead
              ? 'bg-surface-container-lowest hover:bg-surface-container-low/60'
              : 'bg-surface-variant/30 hover:bg-surface-variant/50',
          ]"
          @click="handleItemClick(item)"
        >
          <div
            class="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-primary shrink-0 mt-0.5"
          >
            <component :is="ICON_MAP[item.type]" class="w-4 h-4" aria-hidden="true" />
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="text-title-md text-on-surface">{{ item.title }}</span>
                <span
                  v-if="!item.isRead"
                  class="w-2 h-2 rounded-full bg-primary"
                  aria-label="Belum dibaca"
                />
              </div>
              <span class="text-label-sm text-outline">
                {{ formatRelativeTimeId(item.createdAt) }} ·
                <DateText :value="item.createdAt" />
              </span>
            </div>
            <p class="text-body-md text-on-surface-variant mt-1">{{ item.message }}</p>
            <span class="text-label-sm text-on-surface-variant/75 mt-1.5 inline-block">
              {{ NOTIFICATION_TYPE_LABEL[item.type] }}
            </span>
          </div>
        </button>
      </div>

      <PaginationBar
        :meta="meta"
        @update:page="loadNotifications"
        @update:limit="
          meta.limit = $event;
          loadNotifications(1);
        "
      />
    </template>
  </div>
</template>
