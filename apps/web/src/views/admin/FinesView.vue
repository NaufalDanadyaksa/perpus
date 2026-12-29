<script setup lang="ts">
import {
  formatRupiah,
  waiveFineSchema,
  type FineDto,
  type FineReceiptDto,
  type FineStatus,
  type FineType,
  type PaginatedMeta,
} from '@perpus/shared';
import { useDebounceFn } from '@vueuse/core';
import { Banknote, Receipt, Search, ShieldOff } from 'lucide-vue-next';
import { onMounted, ref } from 'vue';
import FineReceiptModal from '@/components/loan/FineReceiptModal.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import DataTable, { type TableColumn } from '@/components/ui/DataTable.vue';
import DateText from '@/components/ui/DateText.vue';
import FormField from '@/components/ui/FormField.vue';
import MoneyText from '@/components/ui/MoneyText.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import TabNav from '@/components/ui/TabNav.vue';
import { finesApi } from '@/services/fines.api';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { extractApiError } from '@/utils/api-error';

type FineStatusTab = 'UNPAID' | 'PAID' | 'WAIVED' | 'ALL';

const TABS = [
  { key: 'UNPAID', label: 'Belum lunas' },
  { key: 'PAID', label: 'Lunas' },
  { key: 'WAIVED', label: 'Dibebaskan' },
  { key: 'ALL', label: 'Semua' },
] as const;

const COLUMNS: ReadonlyArray<TableColumn> = [
  { key: 'memberName', label: 'Member' },
  { key: 'bookTitle', label: 'Buku & Kode' },
  { key: 'type', label: 'Jenis' },
  { key: 'overdueDays', label: 'Hari Telat', align: 'right' },
  { key: 'amount', label: 'Nominal', align: 'right' },
  { key: 'status', label: 'Status' },
  { key: 'createdAt', label: 'Tanggal' },
  { key: 'actions', label: 'Aksi', align: 'right' },
];

const auth = useAuthStore();
const toast = useToastStore();

const activeTab = ref<FineStatusTab>('UNPAID');
const typeFilter = ref<'' | FineType>('');
const search = ref('');
const from = ref('');
const to = ref('');
const page = ref(1);
const limit = ref(20);

const rows = ref<FineDto[]>([]);
const unpaidTotal = ref(0);
const meta = ref<PaginatedMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
const loading = ref(true);
const error = ref<string | null>(null);

// Pay confirm
const payTarget = ref<FineDto | null>(null);
const paying = ref(false);

// Waive modal
const waiveTarget = ref<FineDto | null>(null);
const waiveReason = ref('');
const waiveError = ref<string | undefined>(undefined);
const waiving = ref(false);

// Receipt modal
const receiptOpen = ref(false);
const receiptFineId = ref<string | null>(null);
const receiptData = ref<FineReceiptDto | null>(null);
const receiptLoading = ref(false);
const receiptError = ref<string | null>(null);

async function fetchFines(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    const res = await finesApi.list({
      page: page.value,
      limit: limit.value,
      ...(activeTab.value !== 'ALL' ? { status: activeTab.value as FineStatus } : {}),
      ...(typeFilter.value ? { type: typeFilter.value } : {}),
      ...(search.value.trim() ? { search: search.value.trim() } : {}),
      ...(from.value ? { from: from.value } : {}),
      ...(to.value ? { to: to.value } : {}),
    });
    rows.value = res.items;
    unpaidTotal.value = res.summary.unpaidTotal;
    meta.value = res.meta;
  } catch (err) {
    error.value = extractApiError(err).message;
  } finally {
    loading.value = false;
  }
}

const debouncedFetch = useDebounceFn(() => {
  page.value = 1;
  void fetchFines();
}, 300);

async function handlePay(): Promise<void> {
  if (!payTarget.value) {
    return;
  }
  paying.value = true;
  try {
    const paid = await finesApi.pay(payTarget.value.id);
    payTarget.value = null;
    toast.success('Pembayaran dicatat', `Nomor struk: ${paid.receiptNumber ?? '—'}`);
    await fetchFines();
    await openReceipt(paid.id);
  } catch (err) {
    toast.error('Gagal mencatat pembayaran', extractApiError(err).message);
  } finally {
    paying.value = false;
  }
}

async function handleWaive(): Promise<void> {
  if (!waiveTarget.value) {
    return;
  }
  waiveError.value = undefined;
  const parsed = waiveFineSchema.safeParse({ reason: waiveReason.value.trim() });
  if (!parsed.success) {
    waiveError.value = parsed.error.issues[0]?.message ?? 'Alasan minimal 5 karakter.';
    return;
  }
  waiving.value = true;
  try {
    await finesApi.waive(waiveTarget.value.id, parsed.data);
    waiveTarget.value = null;
    waiveReason.value = '';
    toast.success('Denda dibebaskan', 'Status denda diperbarui menjadi Dibebaskan.');
    await fetchFines();
  } catch (err) {
    toast.error('Gagal membebaskan denda', extractApiError(err).message);
  } finally {
    waiving.value = false;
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

onMounted(() => {
  void fetchFines();
});
</script>

<template>
  <div class="flex flex-col gap-6">
    <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h2 class="text-headline-lg text-on-surface">Manajemen denda</h2>
        <p class="text-body-md text-on-surface-variant">
          Terima pelunasan tunai, cetak struk pembayaran, atau bebaskan denda (khusus Admin).
        </p>
      </div>

      <div
        class="bg-surface-container-lowest px-5 py-3.5 rounded border border-outline-variant/60 flex items-center gap-4"
      >
        <div>
          <span class="text-label-sm uppercase text-on-surface-variant block">
            Total Belum Lunas
          </span>
          <MoneyText
            :amount="unpaidTotal"
            :class="['text-headline-sm', unpaidTotal > 0 ? 'text-error' : 'text-success']"
          />
        </div>
      </div>
    </header>

    <TabNav
      :model-value="activeTab"
      :tabs="TABS"
      @update:model-value="
        activeTab = $event as FineStatusTab;
        page = 1;
        fetchFines();
      "
    />

    <div
      class="bg-surface-container-lowest p-4 rounded border border-outline-variant/50 grid grid-cols-1 md:grid-cols-12 gap-3"
    >
      <div class="md:col-span-4">
        <BaseInput
          v-model="search"
          type="search"
          has-leading-icon
          placeholder="Cari member, buku, kode pinjam, struk..."
          aria-label="Cari denda"
          @update:model-value="debouncedFetch"
        >
          <template #leading>
            <Search class="w-4 h-4" aria-hidden="true" />
          </template>
        </BaseInput>
      </div>
      <div class="md:col-span-2">
        <BaseSelect
          :model-value="typeFilter"
          placeholder="Semua jenis"
          :options="[
            { value: 'LATE', label: 'Keterlambatan' },
            { value: 'DAMAGED', label: 'Buku Rusak' },
            { value: 'LOST', label: 'Buku Hilang' },
          ]"
          aria-label="Filter jenis denda"
          @update:model-value="
            typeFilter = $event as '' | FineType;
            page = 1;
            fetchFines();
          "
        />
      </div>
      <div class="md:col-span-3">
        <BaseInput
          v-model="from"
          type="date"
          aria-label="Dari tanggal"
          @update:model-value="
            page = 1;
            fetchFines();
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
            fetchFines();
          "
        />
      </div>
    </div>

    <DataTable
      :columns="COLUMNS"
      :rows="rows"
      :loading="loading"
      :error="error"
      empty-title="Tidak ada catatan denda"
      empty-description="Tidak ditemukan denda yang sesuai dengan filter saat ini."
      @retry="fetchFines"
    >
      <template #cell-memberName="{ row }">
        <span class="text-title-md text-on-surface">{{ row.memberName }}</span>
      </template>
      <template #cell-bookTitle="{ row }">
        <span class="block text-on-surface">{{ row.bookTitle }}</span>
        <span class="font-mono text-mono-sm text-on-surface-variant tabular">
          {{ row.loanCode }}<template v-if="row.receiptNumber"> · {{ row.receiptNumber }}</template>
        </span>
      </template>
      <template #cell-type="{ row }">
        <StatusBadge kind="fineType" :value="row.type" />
      </template>
      <template #cell-overdueDays="{ row }">
        <span class="tabular">{{
          row.overdueDays > 0 ? `${String(row.overdueDays)} hr` : '—'
        }}</span>
      </template>
      <template #cell-amount="{ row }">
        <MoneyText :amount="row.amount" class="font-semibold" />
      </template>
      <template #cell-status="{ row }">
        <StatusBadge kind="fine" :value="row.status" />
        <p
          v-if="row.waivedReason"
          class="text-body-sm text-on-surface-variant mt-0.5 max-w-44 truncate"
        >
          {{ row.waivedReason }}
        </p>
      </template>
      <template #cell-createdAt="{ row }">
        <DateText :value="row.createdAt" />
      </template>
      <template #cell-actions="{ row }">
        <div class="inline-flex items-center gap-1.5">
          <template v-if="row.status === 'UNPAID'">
            <BaseButton variant="primary" size="sm" @click="payTarget = row">
              <template #icon>
                <Banknote class="w-3.5 h-3.5" aria-hidden="true" />
              </template>
              Bayar tunai
            </BaseButton>
            <BaseButton
              v-if="auth.isAdmin"
              variant="ghost"
              size="sm"
              @click="
                waiveTarget = row;
                waiveReason = '';
                waiveError = undefined;
              "
            >
              <template #icon>
                <ShieldOff class="w-3.5 h-3.5" aria-hidden="true" />
              </template>
              Bebaskan
            </BaseButton>
          </template>
          <BaseButton
            v-else-if="row.status === 'PAID'"
            variant="secondary"
            size="sm"
            @click="openReceipt(row.id)"
          >
            <template #icon>
              <Receipt class="w-3.5 h-3.5" aria-hidden="true" />
            </template>
            Struk
          </BaseButton>
          <span v-else class="text-outline">—</span>
        </div>
      </template>
    </DataTable>

    <PaginationBar
      :meta="meta"
      @update:page="
        page = $event;
        fetchFines();
      "
      @update:limit="
        limit = $event;
        page = 1;
        fetchFines();
      "
    />

    <ConfirmDialog
      :open="Boolean(payTarget)"
      title="Terima pembayaran tunai?"
      :message="`Konfirmasi penerimaan uang tunai sebesar ${payTarget ? formatRupiah(payTarget.amount) : 'Rp 0'} dari ${payTarget?.memberName ?? ''}. Struk pembayaran akan diterbitkan.`"
      confirm-label="Tandai lunas"
      :loading="paying"
      @close="payTarget = null"
      @confirm="handlePay"
    />

    <BaseModal
      :open="Boolean(waiveTarget)"
      title="Bebaskan denda (Admin)"
      @close="waiveTarget = null"
    >
      <div class="flex flex-col gap-4">
        <p class="text-body-md text-on-surface-variant">
          Denda milik <strong>{{ waiveTarget?.memberName }}</strong> sebesar
          <strong>{{ waiveTarget ? formatRupiah(waiveTarget.amount) : 'Rp 0' }}</strong> akan
          dibebaskan dan dicatat dalam audit log.
        </p>
        <FormField label="Alasan Pembebasan" hint="Minimal 5 karakter" :error="waiveError" required>
          <template #default="{ id, invalid, describedBy }">
            <BaseTextarea
              :id="id"
              v-model="waiveReason"
              :rows="3"
              placeholder="Contoh: Kesalahan pencatatan libur nasional..."
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>
      </div>
      <template #footer>
        <BaseButton variant="secondary" :disabled="waiving" @click="waiveTarget = null">
          Batal
        </BaseButton>
        <BaseButton variant="primary" :loading="waiving" @click="handleWaive">
          Bebaskan denda
        </BaseButton>
      </template>
    </BaseModal>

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
