<script setup lang="ts">
import { formatDateId, type LoanDto, type PaginatedMeta } from '@perpus/shared';
import { useDebounceFn } from '@vueuse/core';
import { Eye, RefreshCw, Search } from 'lucide-vue-next';
import { onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import DataTable, { type TableColumn } from '@/components/ui/DataTable.vue';
import DateText from '@/components/ui/DateText.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import TabNav from '@/components/ui/TabNav.vue';
import { loansApi, type LoansQueryParams } from '@/services/loans.api';
import { useToastStore } from '@/stores/toast';
import { extractApiError } from '@/utils/api-error';

type LoanFilterTab = 'active' | 'overdue' | 'returned' | 'all';

const TABS = [
  { key: 'active', label: 'Aktif' },
  { key: 'overdue', label: 'Terlambat' },
  { key: 'returned', label: 'Selesai' },
  { key: 'all', label: 'Semua' },
] as const;

const COLUMNS: ReadonlyArray<TableColumn> = [
  { key: 'loanCode', label: 'Kode Pinjam' },
  { key: 'memberName', label: 'Member' },
  { key: 'bookTitle', label: 'Judul & Eksemplar' },
  { key: 'borrowedAt', label: 'Tgl Pinjam' },
  { key: 'dueDate', label: 'Jatuh Tempo' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Aksi', align: 'right' },
];

const route = useRoute();
const router = useRouter();
const toast = useToastStore();

const activeTab = ref<LoanFilterTab>('active');
const search = ref('');
const from = ref('');
const to = ref('');
const page = ref(1);
const limit = ref(20);

const rows = ref<LoanDto[]>([]);
const meta = ref<PaginatedMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
const loading = ref(true);
const error = ref<string | null>(null);

const renewTarget = ref<LoanDto | null>(null);
const renewing = ref(false);

function syncTabFromQuery(): void {
  const raw = route.query['tab'];
  if (raw === 'overdue' || raw === 'returned' || raw === 'all') {
    activeTab.value = raw;
  } else {
    activeTab.value = 'active';
  }
}

async function fetchLoans(): Promise<void> {
  loading.value = true;
  error.value = null;

  const params: LoansQueryParams = {
    page: page.value,
    limit: limit.value,
  };
  if (activeTab.value === 'active') {
    params.status = 'BORROWED';
  } else if (activeTab.value === 'overdue') {
    params.status = 'BORROWED';
    params.overdue = true;
  } else if (activeTab.value === 'returned') {
    params.status = 'RETURNED';
  }

  if (search.value.trim()) {
    params.search = search.value.trim();
  }
  if (from.value) {
    params.from = from.value;
  }
  if (to.value) {
    params.to = to.value;
  }

  try {
    const res = await loansApi.list(params);
    rows.value = res.items;
    meta.value = res.meta;
  } catch (err) {
    error.value = extractApiError(err).message;
  } finally {
    loading.value = false;
  }
}

const debouncedFetch = useDebounceFn(() => {
  page.value = 1;
  void fetchLoans();
}, 300);

function selectTab(next: string): void {
  const tab = (
    next === 'overdue' || next === 'returned' || next === 'all' ? next : 'active'
  ) as LoanFilterTab;
  activeTab.value = tab;
  page.value = 1;
  void router.replace({ query: tab === 'active' ? {} : { tab } });
  void fetchLoans();
}

async function confirmRenew(): Promise<void> {
  if (!renewTarget.value) {
    return;
  }
  renewing.value = true;
  try {
    const updated = await loansApi.renewLoan(renewTarget.value.id);
    toast.success('Perpanjangan berhasil', `Jatuh tempo baru: ${formatDateId(updated.dueDate)}.`);
    renewTarget.value = null;
    await fetchLoans();
  } catch (err) {
    toast.error('Perpanjangan ditolak', extractApiError(err).message);
  } finally {
    renewing.value = false;
  }
}

watch(
  () => route.query['tab'],
  () => {
    syncTabFromQuery();
  },
);

onMounted(() => {
  syncTabFromQuery();
  void fetchLoans();
});
</script>

<template>
  <div class="flex flex-col gap-6">
    <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h2 class="text-headline-lg text-on-surface">Daftar transaksi peminjaman</h2>
        <p class="text-body-md text-on-surface-variant">
          Pantau seluruh peminjaman aktif, keterlambatan, dan riwayat pengembalian buku.
        </p>
      </div>
      <div class="flex items-center gap-2">
        <RouterLink to="/admin/counter/borrow">
          <BaseButton variant="primary" size="sm">Counter Pinjam</BaseButton>
        </RouterLink>
        <RouterLink to="/admin/counter/return">
          <BaseButton variant="secondary" size="sm">Counter Kembali</BaseButton>
        </RouterLink>
      </div>
    </header>

    <TabNav :model-value="activeTab" :tabs="TABS" @update:model-value="selectTab" />

    <!-- Filter Toolbar -->
    <div
      class="bg-surface-container-lowest p-4 rounded border border-outline-variant/50 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
    >
      <div class="md:col-span-6">
        <BaseInput
          v-model="search"
          type="search"
          has-leading-icon
          placeholder="Cari kode pinjam, nama member, judul buku, atau kode QR..."
          aria-label="Cari transaksi peminjaman"
          @update:model-value="debouncedFetch"
        >
          <template #leading>
            <Search class="w-4 h-4" aria-hidden="true" />
          </template>
        </BaseInput>
      </div>
      <div class="md:col-span-3">
        <BaseInput
          v-model="from"
          type="date"
          aria-label="Dari tanggal"
          @update:model-value="
            page = 1;
            fetchLoans();
          "
        />
      </div>
      <div class="md:col-span-3">
        <BaseInput
          v-model="to"
          type="date"
          aria-label="Sampai tanggal"
          @update:model-value="
            page = 1;
            fetchLoans();
          "
        />
      </div>
    </div>

    <DataTable
      :columns="COLUMNS"
      :rows="rows"
      :loading="loading"
      :error="error"
      empty-title="Tidak ada transaksi ditemukan"
      empty-description="Coba ubah tab status atau rentang tanggal pencarian."
      @retry="fetchLoans"
    >
      <template #cell-loanCode="{ row }">
        <RouterLink
          :to="`/admin/loans/${row.id}`"
          class="font-mono text-mono-sm text-primary hover:underline tabular"
        >
          {{ row.loanCode }}
        </RouterLink>
      </template>

      <template #cell-memberName="{ row }">
        <span class="text-title-md text-on-surface block">{{ row.memberName }}</span>
        <QrCodeText v-if="row.memberQrCode" :code="row.memberQrCode" size="sm" />
      </template>

      <template #cell-bookTitle="{ row }">
        <span class="text-body-md text-on-surface block">{{ row.bookTitle }}</span>
        <QrCodeText :code="row.copyQrCode" size="sm" />
      </template>

      <template #cell-borrowedAt="{ row }">
        <DateText :value="row.borrowedAt" />
      </template>

      <template #cell-dueDate="{ row }">
        <DateText
          :value="row.dueDate"
          :class="row.isOverdue ? 'text-error font-semibold' : 'text-on-surface'"
        />
      </template>

      <template #cell-status="{ row }">
        <StatusBadge
          kind="loan"
          :value="row.status"
          :overdue="row.isOverdue"
          :overdue-days="row.overdueDays"
        />
      </template>

      <template #cell-actions="{ row }">
        <div class="inline-flex items-center gap-1.5">
          <BaseButton
            v-if="row.status === 'BORROWED' && !row.isOverdue && row.renewalCount < row.maxRenewals"
            variant="ghost"
            size="sm"
            @click="renewTarget = row"
          >
            <template #icon>
              <RefreshCw class="w-3.5 h-3.5" aria-hidden="true" />
            </template>
            Perpanjang
          </BaseButton>
          <RouterLink :to="`/admin/loans/${row.id}`">
            <BaseButton variant="secondary" size="sm">
              <template #icon>
                <Eye class="w-3.5 h-3.5" aria-hidden="true" />
              </template>
              Detail
            </BaseButton>
          </RouterLink>
        </div>
      </template>
    </DataTable>

    <PaginationBar
      :meta="meta"
      @update:page="
        page = $event;
        fetchLoans();
      "
      @update:limit="
        limit = $event;
        page = 1;
        fetchLoans();
      "
    />

    <ConfirmDialog
      :open="Boolean(renewTarget)"
      title="Perpanjang transaksi pinjaman?"
      :message="`Perpanjang pinjaman ${renewTarget?.loanCode ?? ''} (${renewTarget?.bookTitle ?? ''}) untuk ${renewTarget?.memberName ?? ''}?`"
      confirm-label="Perpanjang"
      :loading="renewing"
      @close="renewTarget = null"
      @confirm="confirmRenew"
    />
  </div>
</template>
