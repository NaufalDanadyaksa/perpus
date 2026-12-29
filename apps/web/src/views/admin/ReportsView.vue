<script setup lang="ts">
import {
  RETURN_CONDITION_LABEL,
  type FineStatus,
  type FineType,
  type LoanStatus,
  type PaginatedMeta,
  type UserListItemDto,
} from '@perpus/shared';
import { Download } from 'lucide-vue-next';
import { onMounted, ref } from 'vue';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import DataTable, { type TableColumn } from '@/components/ui/DataTable.vue';
import DateText from '@/components/ui/DateText.vue';
import MoneyText from '@/components/ui/MoneyText.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import TabNav from '@/components/ui/TabNav.vue';
import {
  reportsApi,
  type FineReportRowDto,
  type FineReportTotalsDto,
  type LoanReportRowDto,
} from '@/services/reports.api';
import { usersApi } from '@/services/users.api';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { extractApiError } from '@/utils/api-error';
import { currentMonthRangeJakarta } from '@/utils/date-display';
import { downloadBlob } from '@/utils/download';

type ReportTab = 'loans' | 'fines';

const TABS = [
  { key: 'loans', label: 'Transaksi Peminjaman' },
  { key: 'fines', label: 'Denda & Pendapatan' },
] as const;

const LOAN_COLUMNS: ReadonlyArray<TableColumn> = [
  { key: 'loanCode', label: 'Kode Pinjam' },
  { key: 'memberName', label: 'Member' },
  { key: 'bookTitle', label: 'Judul & QR' },
  { key: 'borrowedAt', label: 'Pinjam / JT' },
  { key: 'returnedAt', label: 'Kembali / Kondisi' },
  { key: 'borrowedByStaffName', label: 'Petugas' },
  { key: 'status', label: 'Status' },
];

const FINE_COLUMNS: ReadonlyArray<TableColumn> = [
  { key: 'receiptNumber', label: 'No. Struk / Kode' },
  { key: 'memberName', label: 'Member' },
  { key: 'bookTitle', label: 'Judul Buku' },
  { key: 'type', label: 'Jenis' },
  { key: 'amount', label: 'Nominal', align: 'right' },
  { key: 'status', label: 'Status' },
  { key: 'createdAt', label: 'Tanggal' },
];

const auth = useAuthStore();
const toast = useToastStore();

const defaultRange = currentMonthRangeJakarta();
const activeTab = ref<ReportTab>('loans');
const from = ref(defaultRange.from);
const to = ref(defaultRange.to);

// Loan filters & data
const loanStatus = ref<'' | LoanStatus>('');
const staffId = ref('');
const staffOptions = ref<UserListItemDto[]>([]);
const loanRows = ref<LoanReportRowDto[]>([]);
const loanMeta = ref<PaginatedMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
const loanLoading = ref(true);
const loanError = ref<string | null>(null);

// Fine filters & data
const fineStatus = ref<'' | FineStatus>('');
const fineType = ref<'' | FineType>('');
const fineRows = ref<FineReportRowDto[]>([]);
const fineTotals = ref<FineReportTotalsDto | null>(null);
const fineMeta = ref<PaginatedMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
const fineLoading = ref(false);
const fineError = ref<string | null>(null);

const exporting = ref(false);

async function fetchLoanReport(page = 1): Promise<void> {
  loanLoading.value = true;
  loanError.value = null;
  try {
    const res = await reportsApi.getLoanReport({
      from: from.value,
      to: to.value,
      page,
      limit: loanMeta.value.limit,
      ...(loanStatus.value ? { status: loanStatus.value } : {}),
      ...(auth.isAdmin && staffId.value ? { staffId: staffId.value } : {}),
    });
    loanRows.value = res.items;
    loanMeta.value = res.meta;
  } catch (err) {
    loanError.value = extractApiError(err).message;
  } finally {
    loanLoading.value = false;
  }
}

async function fetchFineReport(page = 1): Promise<void> {
  fineLoading.value = true;
  fineError.value = null;
  try {
    const res = await reportsApi.getFineReport({
      from: from.value,
      to: to.value,
      page,
      limit: fineMeta.value.limit,
      ...(fineStatus.value ? { status: fineStatus.value } : {}),
      ...(fineType.value ? { type: fineType.value } : {}),
    });
    fineRows.value = res.items;
    fineTotals.value = res.totals;
    fineMeta.value = res.meta;
  } catch (err) {
    fineError.value = extractApiError(err).message;
  } finally {
    fineLoading.value = false;
  }
}

function reloadActiveTab(): void {
  if (activeTab.value === 'loans') {
    void fetchLoanReport(1);
  } else {
    void fetchFineReport(1);
  }
}

function selectTab(next: string): void {
  activeTab.value = next === 'fines' ? 'fines' : 'loans';
  reloadActiveTab();
}

async function handleExportCsv(): Promise<void> {
  exporting.value = true;
  try {
    const result =
      activeTab.value === 'loans'
        ? await reportsApi.exportLoanCsv({
            from: from.value,
            to: to.value,
            ...(loanStatus.value ? { status: loanStatus.value } : {}),
            ...(auth.isAdmin && staffId.value ? { staffId: staffId.value } : {}),
          })
        : await reportsApi.exportFineCsv({
            from: from.value,
            to: to.value,
            ...(fineStatus.value ? { status: fineStatus.value } : {}),
            ...(fineType.value ? { type: fineType.value } : {}),
          });

    downloadBlob(result.blob, result.filename);
    if (result.truncated) {
      toast.warning(
        'Data CSV terpotong',
        'Hasil melebihi batas 50.000 baris. Persempit rentang tanggal untuk mengekspor seluruh data.',
      );
    } else {
      toast.success('Ekspor berhasil', `File ${result.filename} telah diunduh.`);
    }
  } catch (err) {
    toast.error('Gagal mengekspor CSV', extractApiError(err).message);
  } finally {
    exporting.value = false;
  }
}

onMounted(async () => {
  void fetchLoanReport(1);
  if (auth.isAdmin) {
    try {
      const staffRes = await usersApi.list({ role: 'STAFF', limit: 100 });
      staffOptions.value = staffRes.items;
    } catch {
      staffOptions.value = [];
    }
  }
});
</script>

<template>
  <div class="flex flex-col gap-6">
    <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h2 class="text-headline-lg text-on-surface">Laporan &amp; ekspor CSV</h2>
        <p class="text-body-md text-on-surface-variant">
          Rekapitulasi transaksi sirkulasi dan pendapatan denda (maksimal rentang 366 hari).
        </p>
      </div>
      <BaseButton variant="primary" :loading="exporting" @click="handleExportCsv">
        <template #icon>
          <Download class="w-4 h-4" aria-hidden="true" />
        </template>
        Ekspor CSV
      </BaseButton>
    </header>

    <TabNav :model-value="activeTab" :tabs="TABS" @update:model-value="selectTab" />

    <!-- Filter Bar -->
    <div
      class="bg-surface-container-lowest p-4 rounded border border-outline-variant/50 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
    >
      <div>
        <label class="text-label-sm text-on-surface-variant block mb-1">Dari Tanggal</label>
        <BaseInput v-model="from" type="date" @update:model-value="reloadActiveTab" />
      </div>
      <div>
        <label class="text-label-sm text-on-surface-variant block mb-1">Sampai Tanggal</label>
        <BaseInput v-model="to" type="date" @update:model-value="reloadActiveTab" />
      </div>

      <template v-if="activeTab === 'loans'">
        <div>
          <label class="text-label-sm text-on-surface-variant block mb-1">Status Pinjaman</label>
          <BaseSelect
            :model-value="loanStatus"
            placeholder="Semua status"
            :options="[
              { value: 'BORROWED', label: 'Dipinjam' },
              { value: 'RETURNED', label: 'Dikembalikan' },
            ]"
            @update:model-value="
              loanStatus = $event as '' | LoanStatus;
              fetchLoanReport(1);
            "
          />
        </div>
        <div v-if="auth.isAdmin">
          <label class="text-label-sm text-on-surface-variant block mb-1">Petugas</label>
          <BaseSelect
            v-model="staffId"
            placeholder="Semua petugas"
            :options="staffOptions.map((s) => ({ value: s.id, label: s.name }))"
            @update:model-value="fetchLoanReport(1)"
          />
        </div>
      </template>

      <template v-else>
        <div>
          <label class="text-label-sm text-on-surface-variant block mb-1">Status Denda</label>
          <BaseSelect
            :model-value="fineStatus"
            placeholder="Semua status"
            :options="[
              { value: 'UNPAID', label: 'Belum Lunas' },
              { value: 'PAID', label: 'Lunas' },
              { value: 'WAIVED', label: 'Dibebaskan' },
            ]"
            @update:model-value="
              fineStatus = $event as '' | FineStatus;
              fetchFineReport(1);
            "
          />
        </div>
        <div>
          <label class="text-label-sm text-on-surface-variant block mb-1">Jenis Denda</label>
          <BaseSelect
            :model-value="fineType"
            placeholder="Semua jenis"
            :options="[
              { value: 'LATE', label: 'Keterlambatan' },
              { value: 'DAMAGED', label: 'Buku Rusak' },
              { value: 'LOST', label: 'Buku Hilang' },
            ]"
            @update:model-value="
              fineType = $event as '' | FineType;
              fetchFineReport(1);
            "
          />
        </div>
      </template>
    </div>

    <!-- TAB LOANS -->
    <section v-if="activeTab === 'loans'" class="flex flex-col gap-4">
      <DataTable
        :columns="LOAN_COLUMNS"
        :rows="loanRows"
        :loading="loanLoading"
        :error="loanError"
        empty-title="Tidak ada transaksi pada periode ini"
        empty-description="Coba perlebar rentang tanggal atau ubah filter status."
        @retry="fetchLoanReport(loanMeta.page)"
      >
        <template #cell-loanCode="{ row }">
          <span class="font-mono text-mono-sm text-primary tabular">{{ row.loanCode }}</span>
        </template>
        <template #cell-memberName="{ row }">
          <span class="text-title-md text-on-surface block">{{ row.memberName }}</span>
          <QrCodeText v-if="row.memberQrCode" :code="row.memberQrCode" size="sm" />
        </template>
        <template #cell-bookTitle="{ row }">
          <span class="block text-on-surface">{{ row.bookTitle }}</span>
          <QrCodeText :code="row.copyQrCode" size="sm" />
        </template>
        <template #cell-borrowedAt="{ row }">
          <span class="block"><DateText :value="row.borrowedAt" /></span>
          <span class="text-body-sm text-on-surface-variant">
            JT: <DateText :value="row.dueDate" />
          </span>
        </template>
        <template #cell-returnedAt="{ row }">
          <span class="block"><DateText :value="row.returnedAt" /></span>
          <span v-if="row.returnCondition" class="text-body-sm text-on-surface-variant">
            {{ RETURN_CONDITION_LABEL[row.returnCondition] }}
          </span>
        </template>
        <template #cell-borrowedByStaffName="{ row }">
          <span class="block text-body-sm">{{ row.borrowedByStaffName }}</span>
          <span v-if="row.returnedByStaffName" class="text-label-sm text-on-surface-variant block">
            Kembali: {{ row.returnedByStaffName }}
          </span>
        </template>
        <template #cell-status="{ row }">
          <StatusBadge kind="loan" :value="row.status" />
        </template>
      </DataTable>

      <PaginationBar
        :meta="loanMeta"
        @update:page="fetchLoanReport"
        @update:limit="
          loanMeta.limit = $event;
          fetchLoanReport(1);
        "
      />
    </section>

    <!-- TAB FINES -->
    <section v-else class="flex flex-col gap-5">
      <div v-if="fineTotals" class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <article class="bg-surface-container-lowest p-4 rounded border border-outline-variant/50">
          <p class="text-label-md text-on-surface-variant">Lunas ({{ fineTotals.paid.count }})</p>
          <MoneyText
            :amount="fineTotals.paid.amount"
            class="text-headline-sm text-success mt-1 block"
          />
        </article>
        <article class="bg-surface-container-lowest p-4 rounded border border-outline-variant/50">
          <p class="text-label-md text-on-surface-variant">
            Belum Lunas ({{ fineTotals.unpaid.count }})
          </p>
          <MoneyText
            :amount="fineTotals.unpaid.amount"
            class="text-headline-sm text-error mt-1 block"
          />
        </article>
        <article class="bg-surface-container-lowest p-4 rounded border border-outline-variant/50">
          <p class="text-label-md text-on-surface-variant">
            Dibebaskan ({{ fineTotals.waived.count }})
          </p>
          <MoneyText
            :amount="fineTotals.waived.amount"
            class="text-headline-sm text-on-surface-variant mt-1 block"
          />
        </article>
        <article class="bg-surface-container-low p-4 rounded border border-outline-variant/60">
          <p class="text-label-md text-on-surface-variant">
            Total Periode ({{ fineTotals.overall.count }})
          </p>
          <MoneyText
            :amount="fineTotals.overall.amount"
            class="text-headline-sm text-on-surface mt-1 block"
          />
        </article>
      </div>

      <DataTable
        :columns="FINE_COLUMNS"
        :rows="fineRows"
        :loading="fineLoading"
        :error="fineError"
        empty-title="Tidak ada denda pada periode ini"
        empty-description="Coba ubah rentang tanggal atau filter status denda."
        @retry="fetchFineReport(fineMeta.page)"
      >
        <template #cell-receiptNumber="{ row }">
          <span class="font-mono text-mono-sm text-primary block tabular">
            {{ row.receiptNumber ?? '—' }}
          </span>
          <span class="font-mono text-mono-sm text-on-surface-variant tabular">
            {{ row.loanCode }}
          </span>
        </template>
        <template #cell-type="{ row }">
          <StatusBadge kind="fineType" :value="row.type" />
        </template>
        <template #cell-amount="{ row }">
          <MoneyText :amount="row.amount" class="font-semibold" />
        </template>
        <template #cell-status="{ row }">
          <StatusBadge kind="fine" :value="row.status" />
        </template>
        <template #cell-createdAt="{ row }">
          <DateText :value="row.createdAt" />
        </template>
      </DataTable>

      <PaginationBar
        :meta="fineMeta"
        @update:page="fetchFineReport"
        @update:limit="
          fineMeta.limit = $event;
          fetchFineReport(1);
        "
      />
    </section>
  </div>
</template>
