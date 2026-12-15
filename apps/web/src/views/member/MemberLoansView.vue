<script setup lang="ts">
import {
  RETURN_CONDITION_LABEL,
  formatDateId,
  type FineDto,
  type FineReceiptDto,
  type LoanDto,
  type PaginatedMeta,
} from '@perpus/shared';
import { BookOpen, Receipt, RefreshCw } from 'lucide-vue-next';
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import BookCover from '@/components/book/BookCover.vue';
import FineReceiptModal from '@/components/loan/FineReceiptModal.vue';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import DataTable, { type TableColumn } from '@/components/ui/DataTable.vue';
import DateText from '@/components/ui/DateText.vue';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import MoneyText from '@/components/ui/MoneyText.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import TabNav from '@/components/ui/TabNav.vue';
import { finesApi } from '@/services/fines.api';
import { loansApi } from '@/services/loans.api';
import { useSettingsStore } from '@/stores/settings';
import { useToastStore } from '@/stores/toast';
import { extractApiError } from '@/utils/api-error';

type MemberTab = 'active' | 'history' | 'fines';

const route = useRoute();
const router = useRouter();
const toast = useToastStore();
const settings = useSettingsStore();

const activeTab = ref<MemberTab>('active');

// Active Loans
const activeLoans = ref<LoanDto[]>([]);
const activeLoading = ref(true);
const activeError = ref<string | null>(null);

// History Loans
const historyLoans = ref<LoanDto[]>([]);
const historyMeta = ref<PaginatedMeta>({ page: 1, limit: 10, total: 0, totalPages: 1 });
const historyLoading = ref(false);
const historyError = ref<string | null>(null);

// Fines
const fines = ref<FineDto[]>([]);
const finesMeta = ref<PaginatedMeta>({ page: 1, limit: 10, total: 0, totalPages: 1 });
const unpaidTotal = ref(0);
const finesLoading = ref(false);
const finesError = ref<string | null>(null);

// Renew Confirm
const renewTarget = ref<LoanDto | null>(null);
const renewing = ref(false);

// Receipt Modal
const receiptOpen = ref(false);
const receiptFineId = ref<string | null>(null);
const receiptData = ref<FineReceiptDto | null>(null);
const receiptLoading = ref(false);
const receiptError = ref<string | null>(null);

const tabs = computed(() => [
  { key: 'active', label: 'Sedang dipinjam', count: activeLoans.value.length },
  { key: 'history', label: 'Riwayat' },
  { key: 'fines', label: 'Denda saya' },
]);

const HISTORY_COLUMNS: ReadonlyArray<TableColumn> = [
  { key: 'bookTitle', label: 'Judul Buku' },
  { key: 'borrowedAt', label: 'Tanggal Pinjam' },
  { key: 'returnedAt', label: 'Tanggal Kembali' },
  { key: 'returnCondition', label: 'Kondisi Kembali' },
  { key: 'status', label: 'Status' },
];

const FINE_COLUMNS: ReadonlyArray<TableColumn> = [
  { key: 'bookTitle', label: 'Buku & Kode Pinjam' },
  { key: 'type', label: 'Jenis' },
  { key: 'overdueDays', label: 'Hari Telat', align: 'right' },
  { key: 'amount', label: 'Nominal', align: 'right' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Bukti', align: 'right' },
];

function syncTabFromQuery(): void {
  const raw = route.query['tab'];
  if (raw === 'history' || raw === 'fines') {
    activeTab.value = raw;
  } else {
    activeTab.value = 'active';
  }
}

function selectTab(next: string): void {
  const tab = (next === 'history' || next === 'fines' ? next : 'active') as MemberTab;
  activeTab.value = tab;
  void router.replace({ query: tab === 'active' ? {} : { tab } });
}

function dueBadgeInfo(loan: LoanDto): { label: string; classes: string } {
  if (loan.isOverdue) {
    return {
      label: `Terlambat ${String(loan.overdueDays)} hari`,
      classes: 'bg-error-container text-on-error-container',
    };
  }
  if (loan.daysUntilDue === 0) {
    return {
      label: 'Jatuh tempo hari ini',
      classes: 'bg-warning-container text-on-warning-container',
    };
  }
  if (loan.daysUntilDue <= 2) {
    return {
      label: `Jatuh tempo ${String(loan.daysUntilDue)} hari lagi`,
      classes: 'bg-warning-container text-on-warning-container',
    };
  }
  return {
    label: `Jatuh tempo ${String(loan.daysUntilDue)} hari lagi`,
    classes: 'bg-success-container text-on-success-container',
  };
}

function renewDisabledReason(loan: LoanDto): string | null {
  if (loan.isOverdue) {
    return 'Pinjaman terlambat tidak dapat diperpanjang';
  }
  if (loan.renewalCount >= loan.maxRenewals) {
    return `Batas perpanjangan maksimum (${String(loan.maxRenewals)}x) tercapai`;
  }
  return null;
}

async function loadActiveLoans(): Promise<void> {
  activeLoading.value = true;
  activeError.value = null;
  try {
    const res = await loansApi.list({ status: 'BORROWED', page: 1, limit: 50 });
    activeLoans.value = res.items;
  } catch (err) {
    activeError.value = extractApiError(err).message;
  } finally {
    activeLoading.value = false;
  }
}

async function loadHistory(page = 1): Promise<void> {
  historyLoading.value = true;
  historyError.value = null;
  try {
    const res = await loansApi.list({ status: 'RETURNED', page, limit: historyMeta.value.limit });
    historyLoans.value = res.items;
    historyMeta.value = res.meta;
  } catch (err) {
    historyError.value = extractApiError(err).message;
  } finally {
    historyLoading.value = false;
  }
}

async function loadFines(page = 1): Promise<void> {
  finesLoading.value = true;
  finesError.value = null;
  try {
    const res = await finesApi.list({ page, limit: finesMeta.value.limit });
    fines.value = res.items;
    unpaidTotal.value = res.summary.unpaidTotal;
    finesMeta.value = res.meta;
  } catch (err) {
    finesError.value = extractApiError(err).message;
  } finally {
    finesLoading.value = false;
  }
}

async function confirmRenew(): Promise<void> {
  if (!renewTarget.value) {
    return;
  }
  renewing.value = true;
  try {
    const updated = await loansApi.renewLoan(renewTarget.value.id);
    toast.success(
      'Perpanjangan berhasil',
      `Jatuh tempo baru: ${formatDateId(updated.dueDate)}.`,
    );
    renewTarget.value = null;
    await loadActiveLoans();
  } catch (err) {
    toast.error('Perpanjangan ditolak', extractApiError(err).message);
  } finally {
    renewing.value = false;
  }
}

async function openReceipt(fineId: string): Promise<void> {
  receiptFineId.value = fineId;
  receiptOpen.value = true;
  receiptLoading.value = true;
  receiptError.value = null;
  receiptData.value = null;
  try {
    receiptData.value = await finesApi.getReceipt(fineId);
  } catch (err) {
    receiptError.value = extractApiError(err).message;
  } finally {
    receiptLoading.value = false;
  }
}

watch(
  () => route.query['tab'],
  () => {
    syncTabFromQuery();
  },
);

watch(activeTab, (tab) => {
  if (tab === 'history' && historyLoans.value.length === 0 && !historyLoading.value) {
    void loadHistory(1);
  }
  if (tab === 'fines' && fines.value.length === 0 && !finesLoading.value) {
    void loadFines(1);
  }
});

onMounted(() => {
  syncTabFromQuery();
  void loadActiveLoans();
  if (activeTab.value === 'history') {
    void loadHistory(1);
  } else if (activeTab.value === 'fines') {
    void loadFines(1);
  }
});
</script>

<template>
  <div class="flex flex-col gap-6">
    <header class="flex flex-col gap-1.5">
      <h1 class="text-display-md text-on-surface">Pinjaman &amp; denda saya</h1>
      <p class="text-body-md text-on-surface-variant">
        Pantau jatuh tempo buku yang sedang dipinjam, ajukan perpanjangan mandiri, dan lihat riwayat
        denda.
      </p>
    </header>

    <TabNav :model-value="activeTab" :tabs="tabs" @update:model-value="selectTab" />

    <!-- TAB 1: SEDANG DIPINJAM -->
    <section v-if="activeTab === 'active'" class="flex flex-col gap-4">
      <ErrorState v-if="activeError" :message="activeError" @retry="loadActiveLoans" />

      <div v-else-if="activeLoading" class="flex flex-col gap-3">
        <SkeletonBlock v-for="n in 2" :key="n" class-name="h-36 w-full" />
      </div>

      <EmptyState
        v-else-if="activeLoans.length === 0"
        :icon="BookOpen"
        title="Belum ada pinjaman aktif"
        description="Jelajahi katalog buku dan kunjungi meja petugas dengan Kartu Perpus Digital Anda."
      >
        <template #action>
          <RouterLink to="/books">
            <BaseButton variant="primary">Jelajahi katalog</BaseButton>
          </RouterLink>
        </template>
      </EmptyState>

      <div v-else class="flex flex-col gap-4">
        <article
          v-for="loan in activeLoans"
          :key="loan.id"
          class="bg-surface-container-lowest p-5 rounded border border-outline-variant/50 flex flex-col sm:flex-row gap-4 justify-between"
        >
          <div class="flex items-start gap-4">
            <div class="w-16 shrink-0">
              <BookCover :src="loan.bookCoverUrl" :alt="loan.bookTitle" />
            </div>
            <div class="flex flex-col gap-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <span
                  :class="[
                    'px-2.5 py-0.5 rounded-sm text-label-md tabular',
                    dueBadgeInfo(loan).classes,
                  ]"
                >
                  {{ dueBadgeInfo(loan).label }}
                </span>
                <span class="text-label-sm font-mono text-on-surface-variant tabular">
                  {{ loan.loanCode }}
                </span>
              </div>

              <RouterLink
                :to="`/books/${loan.bookId}`"
                class="text-title-lg text-on-surface hover:text-primary transition-colors"
              >
                {{ loan.bookTitle }}
              </RouterLink>
              <p class="text-body-sm text-on-surface-variant">{{ loan.bookAuthor }}</p>

              <div class="flex flex-wrap items-center gap-x-5 gap-y-1 pt-1 text-body-sm text-on-surface-variant">
                <span>
                  Eksemplar: <QrCodeText :code="loan.copyQrCode" size="sm" />
                </span>
                <span>Pinjam: <DateText :value="loan.borrowedAt" /></span>
                <span>
                  Jatuh tempo:
                  <DateText :value="loan.dueDate" class="font-semibold text-on-surface" />
                </span>
                <span class="tabular">
                  Perpanjangan: {{ loan.renewalCount }}/{{ loan.maxRenewals }}
                </span>
              </div>
            </div>
          </div>

          <div class="flex sm:flex-col items-end justify-between sm:justify-center gap-2 shrink-0">
            <BaseButton
              variant="secondary"
              size="sm"
              :disabled="Boolean(renewDisabledReason(loan))"
              :title="renewDisabledReason(loan) ?? undefined"
              @click="renewTarget = loan"
            >
              <template #icon>
                <RefreshCw class="w-4 h-4" aria-hidden="true" />
              </template>
              Perpanjang
            </BaseButton>
            <span
              v-if="renewDisabledReason(loan)"
              class="text-label-sm text-on-surface-variant text-right max-w-48"
            >
              {{ renewDisabledReason(loan) }}
            </span>
          </div>
        </article>
      </div>
    </section>

    <!-- TAB 2: RIWAYAT -->
    <section v-else-if="activeTab === 'history'" class="flex flex-col gap-4">
      <DataTable
        :columns="HISTORY_COLUMNS"
        :rows="historyLoans"
        :loading="historyLoading"
        :error="historyError"
        empty-title="Belum ada riwayat pengembalian"
        empty-description="Buku yang sudah Anda kembalikan akan tercatat di sini."
        @retry="loadHistory(historyMeta.page)"
      >
        <template #cell-bookTitle="{ row }">
          <RouterLink
            :to="`/books/${row.bookId}`"
            class="text-title-md text-on-surface hover:text-primary block"
          >
            {{ row.bookTitle }}
          </RouterLink>
          <span class="font-mono text-mono-sm text-on-surface-variant tabular">
            {{ row.loanCode }} · {{ row.copyQrCode }}
          </span>
        </template>
        <template #cell-borrowedAt="{ row }">
          <DateText :value="row.borrowedAt" />
        </template>
        <template #cell-returnedAt="{ row }">
          <DateText :value="row.returnedAt" />
        </template>
        <template #cell-returnCondition="{ row }">
          {{ row.returnCondition ? RETURN_CONDITION_LABEL[row.returnCondition] : '—' }}
        </template>
        <template #cell-status="{ row }">
          <StatusBadge kind="loan" :value="row.status" />
        </template>
      </DataTable>

      <PaginationBar
        :meta="historyMeta"
        @update:page="loadHistory"
        @update:limit="
          historyMeta.limit = $event;
          loadHistory(1);
        "
      />
    </section>

    <!-- TAB 3: DENDA SAYA -->
    <section v-else class="flex flex-col gap-5">
      <div
        :class="[
          'p-5 rounded border flex flex-col sm:flex-row sm:items-center justify-between gap-3',
          unpaidTotal > 0
            ? 'bg-error-container/60 border-error/40 text-on-error-container'
            : 'bg-surface-container-lowest border-outline-variant/50 text-on-surface',
        ]"
      >
        <div>
          <p class="text-label-lg">Total Denda Belum Lunas</p>
          <p class="text-body-sm opacity-85 mt-0.5">
            Pelunasan dilakukan secara tunai di meja sirkulasi perpustakaan.
          </p>
        </div>
        <MoneyText :amount="unpaidTotal" class="text-display-md font-serif" />
      </div>

      <DataTable
        :columns="FINE_COLUMNS"
        :rows="fines"
        :loading="finesLoading"
        :error="finesError"
        empty-title="Tidak ada catatan denda"
        empty-description="Terima kasih telah mengembalikan pinjaman tepat waktu dalam kondisi baik."
        @retry="loadFines(finesMeta.page)"
      >
        <template #cell-bookTitle="{ row }">
          <span class="text-title-md text-on-surface block">{{ row.bookTitle }}</span>
          <span class="font-mono text-mono-sm text-on-surface-variant tabular">
            {{ row.loanCode }}
          </span>
        </template>
        <template #cell-type="{ row }">
          <StatusBadge kind="fineType" :value="row.type" />
        </template>
        <template #cell-overdueDays="{ row }">
          <span class="tabular">{{ row.overdueDays > 0 ? `${String(row.overdueDays)} hari` : '—' }}</span>
        </template>
        <template #cell-amount="{ row }">
          <MoneyText :amount="row.amount" class="font-semibold" />
        </template>
        <template #cell-status="{ row }">
          <StatusBadge kind="fine" :value="row.status" />
          <p v-if="row.waivedReason" class="text-body-sm text-on-surface-variant mt-0.5">
            Alasan: {{ row.waivedReason }}
          </p>
        </template>
        <template #cell-actions="{ row }">
          <BaseButton
            v-if="row.status === 'PAID'"
            variant="ghost"
            size="sm"
            @click="openReceipt(row.id)"
          >
            <template #icon>
              <Receipt class="w-4 h-4" aria-hidden="true" />
            </template>
            Lihat bukti
          </BaseButton>
          <span v-else class="text-body-sm text-outline">—</span>
        </template>
      </DataTable>

      <PaginationBar
        :meta="finesMeta"
        @update:page="loadFines"
        @update:limit="
          finesMeta.limit = $event;
          loadFines(1);
        "
      />
    </section>

    <ConfirmDialog
      :open="Boolean(renewTarget)"
      title="Perpanjang masa peminjaman?"
      :message="`Pinjaman &quot;${renewTarget?.bookTitle ?? ''}&quot; akan diperpanjang +${String(settings.publicSettings.renewalDurationDays)} hari menyesuaikan jadwal operasional dan hari libur perpustakaan.`"
      confirm-label="Perpanjang sekarang"
      :loading="renewing"
      @close="renewTarget = null"
      @confirm="confirmRenew"
    />

    <FineReceiptModal
      :open="receiptOpen"
      :receipt="receiptData"
      :loading="receiptLoading"
      :error="receiptError"
      @close="receiptOpen = false"
      @retry="receiptFineId && openReceipt(receiptFineId)"
    />
  </div>
</template>
