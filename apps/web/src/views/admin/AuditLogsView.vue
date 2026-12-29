<script setup lang="ts">
import {
  AUDIT_ACTIONS,
  type AuditAction,
  type AuditLogDto,
  type PaginatedMeta,
} from '@perpus/shared';
import { ChevronDown, ChevronUp } from 'lucide-vue-next';
import { onMounted, ref } from 'vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import DateText from '@/components/ui/DateText.vue';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import { auditLogsApi } from '@/services/auditLogs.api';
import { extractApiError } from '@/utils/api-error';

const AUDIT_ACTION_LABEL: Record<AuditAction, string> = {
  LOAN_BORROW: 'Peminjaman Buku',
  LOAN_RETURN: 'Pengembalian Buku',
  LOAN_RENEW: 'Perpanjangan Pinjaman',
  FINE_PAY: 'Pembayaran Denda',
  FINE_WAIVE: 'Pembebasan Denda',
  USER_CREATE: 'Tambah Pengguna',
  USER_UPDATE: 'Ubah Pengguna',
  USER_STATUS_CHANGE: 'Ubah Status Pengguna',
  USER_DELETE: 'Hapus Pengguna',
  BOOK_CREATE: 'Tambah Buku',
  BOOK_UPDATE: 'Ubah Buku',
  BOOK_DELETE: 'Hapus Buku',
  COPY_CREATE: 'Tambah Eksemplar',
  COPY_UPDATE: 'Ubah Eksemplar',
  COPY_DELETE: 'Hapus Eksemplar',
  REVIEW_MODERATE: 'Moderasi Ulasan',
  REVIEW_DELETE: 'Hapus Ulasan',
  SETTINGS_UPDATE: 'Ubah Pengaturan',
  OPERATING_HOURS_UPDATE: 'Ubah Jam Operasional',
  HOLIDAY_CREATE: 'Tambah Hari Libur',
  HOLIDAY_DELETE: 'Hapus Hari Libur',
  CATEGORY_CREATE: 'Tambah Kategori',
  CATEGORY_UPDATE: 'Ubah Kategori',
  CATEGORY_DELETE: 'Hapus Kategori',
  RACK_CREATE: 'Tambah Rak',
  RACK_UPDATE: 'Ubah Rak',
  RACK_DELETE: 'Hapus Rak',
};

const ENTITY_OPTIONS = [
  'Loan',
  'Fine',
  'User',
  'Book',
  'BookCopy',
  'Review',
  'Category',
  'Rack',
  'SystemSetting',
  'OperatingHour',
  'Holiday',
].map((e) => ({ value: e, label: e }));

const actionOptions = AUDIT_ACTIONS.map((a) => ({
  value: a,
  label: AUDIT_ACTION_LABEL[a],
}));

const rows = ref<AuditLogDto[]>([]);
const meta = ref<PaginatedMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
const loading = ref(true);
const error = ref<string | null>(null);

const actionFilter = ref<'' | AuditAction>('');
const entityFilter = ref('');
const from = ref('');
const to = ref('');
const page = ref(1);
const limit = ref(20);
const expandedIds = ref<Set<string>>(new Set());

function toggleExpand(id: string): void {
  const next = new Set(expandedIds.value);
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  expandedIds.value = next;
}

function summarizeMetadata(metadata: Record<string, unknown> | null): string {
  if (!metadata) {
    return '—';
  }
  const keys = Object.keys(metadata);
  if (keys.length === 0) {
    return '—';
  }
  return keys
    .slice(0, 3)
    .map((k) => `${k}: ${String(metadata[k])}`)
    .join(' · ');
}

async function fetchLogs(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    const res = await auditLogsApi.list({
      page: page.value,
      limit: limit.value,
      ...(actionFilter.value ? { action: actionFilter.value } : {}),
      ...(entityFilter.value ? { entityType: entityFilter.value } : {}),
      ...(from.value ? { from: from.value } : {}),
      ...(to.value ? { to: to.value } : {}),
    });
    rows.value = res.items;
    meta.value = res.meta;
  } catch (err) {
    error.value = extractApiError(err).message;
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void fetchLogs();
});
</script>

<template>
  <div class="flex flex-col gap-6">
    <header>
      <h2 class="text-headline-lg text-on-surface">Audit log aktivitas sistem</h2>
      <p class="text-body-md text-on-surface-variant">
        Jejak rekam seluruh aksi penting sirkulasi, denda, master data, dan konfigurasi (khusus
        Admin).
      </p>
    </header>

    <div
      class="bg-surface-container-lowest p-4 rounded border border-outline-variant/50 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
    >
      <BaseSelect
        :model-value="actionFilter"
        placeholder="Semua aksi"
        :options="actionOptions"
        aria-label="Filter aksi"
        @update:model-value="
          actionFilter = $event as '' | AuditAction;
          page = 1;
          fetchLogs();
        "
      />
      <BaseSelect
        v-model="entityFilter"
        placeholder="Semua entitas"
        :options="ENTITY_OPTIONS"
        aria-label="Filter entitas"
        @update:model-value="
          page = 1;
          fetchLogs();
        "
      />
      <BaseInput
        v-model="from"
        type="date"
        aria-label="Dari tanggal"
        @update:model-value="
          page = 1;
          fetchLogs();
        "
      />
      <BaseInput
        v-model="to"
        type="date"
        aria-label="Sampai tanggal"
        @update:model-value="
          page = 1;
          fetchLogs();
        "
      />
    </div>

    <ErrorState v-if="error" :message="error" @retry="fetchLogs" />

    <div v-else-if="loading" class="flex flex-col gap-2">
      <SkeletonBlock v-for="n in 6" :key="n" class-name="h-12 w-full" />
    </div>

    <EmptyState
      v-else-if="rows.length === 0"
      title="Belum ada log aktivitas"
      description="Tidak ditemukan catatan audit yang cocok dengan filter saat ini."
    />

    <template v-else>
      <div
        class="w-full overflow-x-auto bg-surface-container-lowest rounded border border-outline-variant/50"
      >
        <table class="w-full text-left border-collapse text-body-sm">
          <thead>
            <tr class="bg-surface-container-low border-b border-outline-variant">
              <th class="py-3 px-4 text-label-md text-on-surface-variant">Waktu</th>
              <th class="py-3 px-4 text-label-md text-on-surface-variant">Aktor</th>
              <th class="py-3 px-4 text-label-md text-on-surface-variant">Aksi</th>
              <th class="py-3 px-4 text-label-md text-on-surface-variant">Entitas</th>
              <th class="py-3 px-4 text-label-md text-on-surface-variant">Ringkasan Metadata</th>
              <th class="py-3 px-4 text-label-md text-on-surface-variant">IP</th>
              <th class="py-3 px-4 text-right text-label-md text-on-surface-variant">Detail</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-outline-variant/50">
            <template v-for="row in rows" :key="row.id">
              <tr class="hover:bg-surface-container-low/60 transition-colors">
                <td class="py-3 px-4">
                  <DateText :value="row.createdAt" with-time />
                </td>
                <td class="py-3 px-4">
                  <span class="text-body-md font-medium text-on-surface block">
                    {{ row.actorName ?? 'Sistem' }}
                  </span>
                  <StatusBadge
                    v-if="row.actorRole"
                    kind="role"
                    :value="row.actorRole"
                    class="mt-0.5"
                  />
                </td>
                <td class="py-3 px-4">
                  <span class="text-body-md text-on-surface block">
                    {{ AUDIT_ACTION_LABEL[row.action] ?? row.action }}
                  </span>
                  <span class="font-mono text-mono-sm text-on-surface-variant">{{
                    row.action
                  }}</span>
                </td>
                <td class="py-3 px-4">
                  <span class="font-medium text-on-surface block">{{ row.entityType }}</span>
                  <span v-if="row.entityId" class="font-mono text-mono-sm text-on-surface-variant">
                    {{ row.entityId.slice(0, 8) }}…
                  </span>
                </td>
                <td class="py-3 px-4 max-w-xs truncate text-on-surface-variant">
                  {{ summarizeMetadata(row.metadata) }}
                </td>
                <td class="py-3 px-4 font-mono text-mono-sm text-on-surface-variant tabular">
                  {{ row.ipAddress ?? '—' }}
                </td>
                <td class="py-3 px-4 text-right">
                  <button
                    v-if="row.metadata"
                    type="button"
                    class="inline-flex items-center gap-1 text-label-md text-primary hover:underline cursor-pointer"
                    @click="toggleExpand(row.id)"
                  >
                    <span>JSON</span>
                    <ChevronUp
                      v-if="expandedIds.has(row.id)"
                      class="w-3.5 h-3.5"
                      aria-hidden="true"
                    />
                    <ChevronDown v-else class="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <span v-else class="text-outline">—</span>
                </td>
              </tr>
              <tr v-if="expandedIds.has(row.id) && row.metadata" class="bg-surface-container-low">
                <td colspan="7" class="p-4">
                  <pre
                    class="font-mono text-mono-sm text-on-surface bg-surface-container-lowest p-3 rounded border border-outline-variant/50 overflow-x-auto"
                    >{{ JSON.stringify(row.metadata, null, 2) }}</pre>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <PaginationBar
        :meta="meta"
        @update:page="
          page = $event;
          fetchLogs();
        "
        @update:limit="
          limit = $event;
          page = 1;
          fetchLogs();
        "
      />
    </template>
  </div>
</template>
