<script setup lang="ts">
import {
  calculateReturnFines,
  type FineReceiptDto,
  type LoanDto,
  type QrMemberLookupDto,
  type ReturnCondition,
  type ReturnPreviewDto,
  type ReturnResultDto,
} from '@perpus/shared';
import { ArrowDownLeft, CheckCircle2, Receipt, RotateCcw } from 'lucide-vue-next';
import { computed, nextTick, ref, watch } from 'vue';
import BookCover from '@/components/book/BookCover.vue';
import FineReceiptModal from '@/components/loan/FineReceiptModal.vue';
import FineSummaryPanel from '@/components/loan/FineSummaryPanel.vue';
import ReturnConditionSelector from '@/components/loan/ReturnConditionSelector.vue';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import QrScanInput from '@/components/qr/QrScanInput.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import DateText from '@/components/ui/DateText.vue';
import MoneyText from '@/components/ui/MoneyText.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import { finesApi } from '@/services/fines.api';
import { loansApi } from '@/services/loans.api';
import { qrApi } from '@/services/qr.api';
import { useToastStore } from '@/stores/toast';
import { extractApiError } from '@/utils/api-error';

const toast = useToastStore();

const scanInputRef = ref<InstanceType<typeof QrScanInput> | null>(null);
const loading = ref(false);
const submitting = ref(false);

const preview = ref<ReturnPreviewDto | null>(null);
const memberMatches = ref<QrMemberLookupDto | null>(null);
const lastResult = ref<ReturnResultDto | null>(null);

const condition = ref<ReturnCondition>('GOOD');
const extraFineAmount = ref('0');
const notes = ref('');
const notesError = ref<string | undefined>(undefined);
const fineError = ref<string | undefined>(undefined);

const lostConfirmPayNow = ref<boolean | null>(null);

// Receipt modal
const receiptOpen = ref(false);
const receiptFineId = ref<string | null>(null);
const receiptData = ref<FineReceiptDto | null>(null);
const receiptLoading = ref(false);
const receiptError = ref<string | null>(null);

watch(condition, (next) => {
  notesError.value = undefined;
  fineError.value = undefined;
  if (!preview.value) {
    return;
  }
  if (next === 'DAMAGED') {
    extraFineAmount.value = String(preview.value.damagedFineDefault);
  } else if (next === 'LOST') {
    extraFineAmount.value = String(preview.value.lostFineDefault);
  } else {
    extraFineAmount.value = '0';
  }
});

const fineCalc = computed(() => {
  if (!preview.value) {
    return { late: 0, condition: 0, total: 0, lines: [] };
  }
  const parsedExtra = Number(extraFineAmount.value);
  const res = calculateReturnFines({
    overdueDays: preview.value.overdueDays,
    lateFinePerDay: preview.value.lateFinePerDay,
    condition: condition.value,
    ...(condition.value !== 'GOOD' && Number.isFinite(parsedExtra) && parsedExtra >= 0
      ? { extraFineAmount: Math.floor(parsedExtra) }
      : {}),
    defaults: {
      damaged: preview.value.damagedFineDefault,
      lost: preview.value.lostFineDefault,
    },
  });
  const late = res.lines.find((line) => line.type === 'LATE')?.amount ?? 0;
  const conditionAmt = res.lines.find((line) => line.type !== 'LATE')?.amount ?? 0;
  return {
    late,
    condition: conditionAmt,
    total: res.total,
    lines: res.lines,
  };
});

async function loadReturnPreviewByCopyQr(copyQrCode: string): Promise<void> {
  loading.value = true;
  try {
    const data = await loansApi.getReturnPreview(copyQrCode);
    preview.value = data;
    memberMatches.value = null;
    lastResult.value = null;
    condition.value = 'GOOD';
    extraFineAmount.value = '0';
    notes.value = '';
    notesError.value = undefined;
    fineError.value = undefined;
  } catch (err) {
    toast.error('Tidak dapat memuat pengembalian', extractApiError(err).message);
  } finally {
    loading.value = false;
  }
}

async function handleScan(code: string): Promise<void> {
  loading.value = true;
  try {
    const lookup = await qrApi.lookup(code);
    if (lookup.type === 'MEMBER') {
      memberMatches.value = lookup;
      preview.value = null;
      lastResult.value = null;
      if (lookup.activeLoans.length === 0) {
        toast.info(
          'Tidak ada pinjaman aktif',
          `${lookup.member.name} tidak memiliki buku yang sedang dipinjam.`,
        );
      }
      return;
    }

    await loadReturnPreviewByCopyQr(lookup.copy.qrCode);
  } catch (err) {
    toast.error('Pemindaian gagal', extractApiError(err).message);
  } finally {
    loading.value = false;
  }
}

function validateBeforeSubmit(): boolean {
  notesError.value = undefined;
  fineError.value = undefined;
  if (condition.value !== 'GOOD') {
    const num = Number(extraFineAmount.value);
    if (!Number.isInteger(num) || num < 0 || num > 10_000_000) {
      fineError.value = 'Nominal denda harus bilangan bulat Rp 0 – Rp 10.000.000.';
      return false;
    }
    if (notes.value.trim().length < 3) {
      notesError.value = 'Catatan kondisi wajib diisi minimal 3 karakter.';
      return false;
    }
  }
  return true;
}

function requestConfirmReturn(payFinesNow: boolean): void {
  if (!preview.value || !validateBeforeSubmit()) {
    return;
  }
  if (condition.value === 'LOST') {
    lostConfirmPayNow.value = payFinesNow;
    return;
  }
  void executeReturn(payFinesNow);
}

async function executeReturn(payFinesNow: boolean): Promise<void> {
  if (!preview.value) {
    return;
  }
  lostConfirmPayNow.value = null;
  submitting.value = true;
  try {
    const parsedExtra = Math.floor(Number(extraFineAmount.value));
    const trimmedNotes = notes.value.trim();
    const result = await loansApi.returnLoan(preview.value.loan.id, {
      condition: condition.value,
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
      ...(condition.value !== 'GOOD' ? { extraFineAmount: parsedExtra } : {}),
      payFinesNow,
    });
    lastResult.value = result;
    preview.value = null;
    memberMatches.value = null;
    toast.success('Pengembalian diproses', `Buku "${result.loan.bookTitle}" telah dikembalikan.`);
    await nextTick();
    scanInputRef.value?.focus();
  } catch (err) {
    toast.error('Gagal memproses pengembalian', extractApiError(err).message);
  } finally {
    submitting.value = false;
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

function resetCounter(): void {
  preview.value = null;
  memberMatches.value = null;
  lastResult.value = null;
  condition.value = 'GOOD';
  extraFineAmount.value = '0';
  notes.value = '';
  void nextTick(() => {
    scanInputRef.value?.focus();
  });
}

function selectActiveLoan(loan: LoanDto): void {
  void loadReturnPreviewByCopyQr(loan.copyQrCode);
}
</script>

<template>
  <div class="max-w-4xl mx-auto flex flex-col gap-6">
    <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h2 class="text-headline-lg text-on-surface">Counter pengembalian buku</h2>
        <p class="text-body-md text-on-surface-variant">
          Pindai label QR eksemplar buku atau kartu QR member untuk memproses pengembalian dan
          denda.
        </p>
      </div>
      <BaseButton
        v-if="preview || memberMatches || lastResult"
        variant="secondary"
        size="sm"
        @click="resetCounter"
      >
        <template #icon>
          <RotateCcw class="w-4 h-4" aria-hidden="true" />
        </template>
        Reset
      </BaseButton>
    </header>

    <!-- Input QR -->
    <section
      class="bg-surface-container-lowest p-5 sm:p-6 rounded border border-outline-variant/60"
    >
      <QrScanInput
        ref="scanInputRef"
        label="Pindai QR Eksemplar Buku atau Kartu Member"
        placeholder="xR41q"
        :disabled="loading || submitting"
        :autofocus="true"
        @submit="handleScan"
      />
    </section>

    <!-- Daftar Pinjaman Aktif bila Member QR dipindai -->
    <section
      v-if="memberMatches"
      class="bg-surface-container-lowest p-5 sm:p-6 rounded border border-outline-variant/60 flex flex-col gap-4"
    >
      <header class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-title-lg text-on-surface">
            Pinjaman aktif milik {{ memberMatches.member.name }}
          </h3>
          <p class="text-body-sm text-on-surface-variant">
            Pilih buku di bawah ini atau pindai langsung label QR eksemplarnya.
          </p>
        </div>
        <QrCodeText :code="memberMatches.member.memberQrCode" size="md" />
      </header>

      <p v-if="memberMatches.activeLoans.length === 0" class="text-body-md text-on-surface-variant">
        Member ini tidak memiliki pinjaman aktif.
      </p>

      <div v-else class="flex flex-col gap-2.5">
        <button
          v-for="loan in memberMatches.activeLoans"
          :key="loan.id"
          type="button"
          class="w-full text-left p-4 rounded border border-outline-variant/60 bg-surface-container-low/50 hover:bg-surface-container-low transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
          @click="selectActiveLoan(loan)"
        >
          <div>
            <p class="text-title-md text-on-surface">{{ loan.bookTitle }}</p>
            <p class="text-body-sm text-on-surface-variant mt-0.5">
              Kode: <span class="font-mono">{{ loan.loanCode }}</span> · Eksemplar:
              <QrCodeText :code="loan.copyQrCode" size="sm" /> · Jatuh tempo:
              <DateText :value="loan.dueDate" />
            </p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <StatusBadge
              kind="loan"
              :value="loan.status"
              :overdue="loan.isOverdue"
              :overdue-days="loan.overdueDays"
            />
            <span class="text-label-md text-primary font-medium">Pilih →</span>
          </div>
        </button>
      </div>
    </section>

    <!-- Hasil Pengembalian Terakhir -->
    <section
      v-if="lastResult"
      class="bg-success-container/55 border border-success/40 rounded-md p-6 flex flex-col gap-4"
    >
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-start gap-3 text-on-success-container">
          <CheckCircle2 class="w-6 h-6 text-success shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h3 class="text-title-lg">Pengembalian berhasil dicatat</h3>
            <p class="text-body-md mt-0.5">
              {{ lastResult.loan.bookTitle }} (<QrCodeText
                :code="lastResult.loan.copyQrCode"
                size="sm"
              />) oleh <strong>{{ lastResult.loan.memberName }}</strong>.
            </p>
          </div>
        </div>
        <BaseButton variant="secondary" size="sm" @click="resetCounter">
          Pengembalian berikutnya
        </BaseButton>
      </div>

      <div
        v-if="lastResult.finesCreated.length > 0"
        class="bg-surface-container-lowest p-4 rounded border border-outline-variant/50 flex flex-col gap-3"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="text-title-md text-on-surface">
              Total denda: <MoneyText :amount="lastResult.totalFineAmount" class="text-primary" />
            </p>
            <p v-if="lastResult.receiptNumber" class="text-body-sm text-success font-mono mt-0.5">
              Nomor Struk: {{ lastResult.receiptNumber }} (LUNAS)
            </p>
            <p v-else class="text-body-sm text-warning mt-0.5">
              Dicatat sebagai denda belum lunas.
            </p>
          </div>

          <div class="flex flex-wrap gap-2">
            <BaseButton
              v-for="fine in lastResult.finesCreated.filter((f) => f.status === 'PAID')"
              :key="fine.id"
              variant="secondary"
              size="sm"
              @click="openReceipt(fine.id)"
            >
              <template #icon>
                <Receipt class="w-4 h-4" aria-hidden="true" />
              </template>
              Cetak bukti ({{ fine.type }})
            </BaseButton>
          </div>
        </div>
      </div>
    </section>

    <!-- Panel Preview & Konfirmasi Pengembalian -->
    <section
      v-if="preview"
      class="bg-surface-container-lowest p-5 sm:p-6 rounded border border-outline-variant/60 flex flex-col gap-6"
    >
      <div class="flex flex-col sm:flex-row gap-5 pb-5 border-b border-outline-variant/50">
        <div class="w-20 shrink-0">
          <BookCover :src="preview.loan.bookCoverUrl" :alt="preview.loan.bookTitle" />
        </div>
        <div class="flex-1 flex flex-col gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono text-mono-sm text-primary tabular">
              {{ preview.loan.loanCode }}
            </span>
            <StatusBadge
              kind="loan"
              :value="preview.loan.status"
              :overdue="preview.overdueDays > 0"
              :overdue-days="preview.overdueDays"
            />
          </div>

          <h3 class="text-headline-sm text-on-surface">{{ preview.loan.bookTitle }}</h3>
          <p class="text-body-md text-on-surface-variant">{{ preview.loan.bookAuthor }}</p>

          <dl class="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-body-sm">
            <div>
              <dt class="text-on-surface-variant">Eksemplar</dt>
              <dd><QrCodeText :code="preview.loan.copyQrCode" size="sm" /></dd>
            </div>
            <div>
              <dt class="text-on-surface-variant">Peminjam</dt>
              <dd class="font-medium text-on-surface">
                {{ preview.loan.memberName }}
                <QrCodeText
                  v-if="preview.loan.memberQrCode"
                  :code="preview.loan.memberQrCode"
                  size="sm"
                  class="ml-1"
                />
              </dd>
            </div>
            <div>
              <dt class="text-on-surface-variant">Tanggal Pinjam</dt>
              <dd><DateText :value="preview.loan.borrowedAt" /></dd>
            </div>
            <div>
              <dt class="text-on-surface-variant">Jatuh Tempo</dt>
              <dd class="font-semibold">
                <DateText :value="preview.loan.dueDate" />
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <!-- Kondisi Buku -->
      <div class="flex flex-col gap-2.5">
        <h4 class="text-title-md text-on-surface">Kondisi Eksemplar Saat Dikembalikan</h4>
        <ReturnConditionSelector
          :condition="condition"
          :extra-fine-amount="extraFineAmount"
          :notes="notes"
          :notes-error="notesError"
          :fine-error="fineError"
          @update:condition="condition = $event"
          @update:extra-fine-amount="extraFineAmount = $event"
          @update:notes="notes = $event"
        />
      </div>

      <!-- Ringkasan Denda -->
      <FineSummaryPanel
        :overdue-days="preview.overdueDays"
        :late-fine-per-day="preview.lateFinePerDay"
        :late-amount="fineCalc.late"
        :condition-amount="fineCalc.condition"
        :total-amount="fineCalc.total"
        :lines="fineCalc.lines"
        :other-unpaid-fines-total="preview.memberOtherUnpaidFinesTotal"
      />

      <!-- Tombol Konfirmasi -->
      <footer
        class="pt-4 border-t border-outline-variant/50 flex flex-wrap items-center justify-end gap-3"
      >
        <template v-if="fineCalc.total > 0">
          <BaseButton
            variant="secondary"
            :loading="submitting"
            @click="requestConfirmReturn(false)"
          >
            Konfirmasi (denda belum dibayar)
          </BaseButton>
          <BaseButton variant="primary" :loading="submitting" @click="requestConfirmReturn(true)">
            <template #icon>
              <ArrowDownLeft class="w-4 h-4" aria-hidden="true" />
            </template>
            Konfirmasi &amp; tandai lunas (bayar tunai sekarang)
          </BaseButton>
        </template>

        <BaseButton
          v-else
          variant="primary"
          :loading="submitting"
          @click="requestConfirmReturn(false)"
        >
          <template #icon>
            <ArrowDownLeft class="w-4 h-4" aria-hidden="true" />
          </template>
          Konfirmasi pengembalian
        </BaseButton>
      </footer>
    </section>

    <ConfirmDialog
      :open="lostConfirmPayNow !== null"
      title="Konfirmasi buku hilang?"
      message="Status eksemplar akan diubah menjadi HILANG dan tidak lagi masuk ke stok tersedia. Lanjutkan?"
      confirm-label="Ya, proses buku hilang"
      danger
      :loading="submitting"
      @close="lostConfirmPayNow = null"
      @confirm="executeReturn(Boolean(lostConfirmPayNow))"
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
