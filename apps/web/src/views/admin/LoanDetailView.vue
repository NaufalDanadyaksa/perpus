<script setup lang="ts">
import {
  RETURN_CONDITION_LABEL,
  formatDateId,
  type FineDto,
  type FineReceiptDto,
  type LoanDetailDto,
} from '@perpus/shared';
import { ArrowLeft, Banknote, Receipt, RefreshCw } from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import BookCover from '@/components/book/BookCover.vue';
import FineReceiptModal from '@/components/loan/FineReceiptModal.vue';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import DateText from '@/components/ui/DateText.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import MoneyText from '@/components/ui/MoneyText.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import { finesApi } from '@/services/fines.api';
import { loansApi } from '@/services/loans.api';
import { useToastStore } from '@/stores/toast';
import { extractApiError } from '@/utils/api-error';

const route = useRoute();
const toast = useToastStore();

const loanId = computed(() => String(route.params['id'] ?? ''));

const loan = ref<LoanDetailDto | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);

const renewConfirmOpen = ref(false);
const renewing = ref(false);

const payFineTarget = ref<FineDto | null>(null);
const payingFine = ref(false);

const receiptOpen = ref(false);
const receiptFineId = ref<string | null>(null);
const receiptData = ref<FineReceiptDto | null>(null);
const receiptLoading = ref(false);
const receiptError = ref<string | null>(null);

async function loadLoan(): Promise<void> {
  if (!loanId.value) {
    return;
  }
  loading.value = true;
  error.value = null;
  try {
    loan.value = await loansApi.getDetail(loanId.value);
  } catch (err) {
    error.value = extractApiError(err).message;
  } finally {
    loading.value = false;
  }
}

async function handleRenew(): Promise<void> {
  if (!loan.value) {
    return;
  }
  renewing.value = true;
  try {
    const updated = await loansApi.renewLoan(loan.value.id);
    loan.value = updated;
    renewConfirmOpen.value = false;
    toast.success('Perpanjangan berhasil', `Jatuh tempo baru: ${formatDateId(updated.dueDate)}.`);
  } catch (err) {
    toast.error('Perpanjangan ditolak', extractApiError(err).message);
  } finally {
    renewing.value = false;
  }
}

async function handlePayFine(): Promise<void> {
  if (!payFineTarget.value) {
    return;
  }
  payingFine.value = true;
  try {
    const paid = await finesApi.pay(payFineTarget.value.id);
    payFineTarget.value = null;
    toast.success('Pembayaran dicatat', `Nomor struk: ${paid.receiptNumber ?? '—'}`);
    await loadLoan();
    await openReceipt(paid.id);
  } catch (err) {
    toast.error('Gagal mencatat pembayaran', extractApiError(err).message);
  } finally {
    payingFine.value = false;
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
  loanId,
  () => {
    void loadLoan();
  },
  { immediate: true },
);
</script>

<template>
  <div class="max-w-4xl mx-auto flex flex-col gap-6">
    <div>
      <RouterLink
        to="/admin/loans"
        class="inline-flex items-center gap-1.5 text-label-lg text-on-surface-variant hover:text-primary"
      >
        <ArrowLeft class="w-4 h-4" aria-hidden="true" />
        <span>Kembali ke daftar transaksi</span>
      </RouterLink>
    </div>

    <ErrorState v-if="error" :message="error" @retry="loadLoan" />

    <div v-else-if="loading" class="flex flex-col gap-4">
      <SkeletonBlock class-name="h-44 w-full" />
      <SkeletonBlock class-name="h-32 w-full" />
    </div>

    <template v-else-if="loan">
      <!-- Ringkasan Transaksi -->
      <section
        class="bg-surface-container-lowest p-6 rounded border border-outline-variant/60 flex flex-col gap-5"
      >
        <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div class="flex items-start gap-4">
            <div class="w-16 shrink-0">
              <BookCover :src="loan.bookCoverUrl" :alt="loan.bookTitle" />
            </div>
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono text-mono-md text-primary tabular">{{ loan.loanCode }}</span>
                <StatusBadge
                  kind="loan"
                  :value="loan.status"
                  :overdue="loan.isOverdue"
                  :overdue-days="loan.overdueDays"
                />
              </div>
              <h2 class="text-headline-sm text-on-surface mt-1">{{ loan.bookTitle }}</h2>
              <p class="text-body-sm text-on-surface-variant">
                {{ loan.bookAuthor }} · Eksemplar: <QrCodeText :code="loan.copyQrCode" size="sm" />
              </p>
            </div>
          </div>

          <BaseButton
            v-if="loan.status === 'BORROWED'"
            variant="secondary"
            size="sm"
            @click="renewConfirmOpen = true"
          >
            <template #icon>
              <RefreshCw class="w-4 h-4" aria-hidden="true" />
            </template>
            Perpanjang pinjaman
          </BaseButton>
        </div>

        <dl
          class="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-outline-variant/50 text-body-sm"
        >
          <div>
            <dt class="text-on-surface-variant">Member Peminjam</dt>
            <dd class="text-title-md text-on-surface mt-0.5">
              <RouterLink
                :to="`/admin/users/${loan.memberId}`"
                class="hover:text-primary hover:underline"
              >
                {{ loan.memberName }}
              </RouterLink>
              <QrCodeText
                v-if="loan.memberQrCode"
                :code="loan.memberQrCode"
                size="sm"
                class="block mt-0.5"
              />
            </dd>
          </div>
          <div>
            <dt class="text-on-surface-variant">Tanggal Pinjam</dt>
            <dd class="text-on-surface font-medium mt-0.5">
              <DateText :value="loan.borrowedAt" with-time />
            </dd>
          </div>
          <div>
            <dt class="text-on-surface-variant">Jatuh Tempo</dt>
            <dd
              :class="['font-semibold mt-0.5', loan.isOverdue ? 'text-error' : 'text-on-surface']"
            >
              <DateText :value="loan.dueDate" />
            </dd>
          </div>
          <div>
            <dt class="text-on-surface-variant">Petugas Peminjaman</dt>
            <dd class="text-on-surface mt-0.5">{{ loan.borrowedByStaffName }}</dd>
          </div>
          <div>
            <dt class="text-on-surface-variant">Tanggal Kembali &amp; Petugas</dt>
            <dd class="text-on-surface mt-0.5">
              <template v-if="loan.returnedAt">
                <DateText :value="loan.returnedAt" with-time />
                <span v-if="loan.returnedByStaffName" class="block text-on-surface-variant">
                  Oleh: {{ loan.returnedByStaffName }}
                </span>
              </template>
              <span v-else>—</span>
            </dd>
          </div>
          <div>
            <dt class="text-on-surface-variant">Kondisi &amp; Perpanjangan</dt>
            <dd class="text-on-surface mt-0.5 tabular">
              {{
                loan.returnCondition
                  ? RETURN_CONDITION_LABEL[loan.returnCondition]
                  : 'Belum dikembalikan'
              }}
              · Perpanjangan {{ loan.renewalCount }}/{{ loan.maxRenewals }}
            </dd>
          </div>
        </dl>

        <div v-if="loan.notes" class="bg-surface-container-low p-3.5 rounded text-body-sm">
          <span class="font-medium text-on-surface">Catatan: </span>
          <span class="text-on-surface-variant">{{ loan.notes }}</span>
        </div>
      </section>

      <!-- Riwayat Perpanjangan -->
      <section
        class="bg-surface-container-lowest p-6 rounded border border-outline-variant/60 flex flex-col gap-3"
      >
        <h3 class="text-title-lg text-on-surface">
          Riwayat perpanjangan ({{ loan.renewals.length }})
        </h3>
        <p v-if="loan.renewals.length === 0" class="text-body-sm text-on-surface-variant">
          Transaksi ini belum pernah diperpanjang.
        </p>
        <div v-else class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr class="bg-surface-container-low border-b border-outline-variant">
                <th class="py-2.5 px-3 text-label-md text-on-surface-variant">Jatuh Tempo Lama</th>
                <th class="py-2.5 px-3 text-label-md text-on-surface-variant">Jatuh Tempo Baru</th>
                <th class="py-2.5 px-3 text-label-md text-on-surface-variant">Diproses Oleh</th>
                <th class="py-2.5 px-3 text-label-md text-on-surface-variant">Waktu</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline-variant/50">
              <tr v-for="ren in loan.renewals" :key="ren.id">
                <td class="py-2.5 px-3"><DateText :value="ren.previousDueDate" /></td>
                <td class="py-2.5 px-3 font-semibold text-primary">
                  <DateText :value="ren.newDueDate" />
                </td>
                <td class="py-2.5 px-3">{{ ren.renewedByName }}</td>
                <td class="py-2.5 px-3"><DateText :value="ren.renewedAt" with-time /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Denda Terkait -->
      <section
        class="bg-surface-container-lowest p-6 rounded border border-outline-variant/60 flex flex-col gap-3"
      >
        <h3 class="text-title-lg text-on-surface">Denda terkait ({{ loan.fines.length }})</h3>
        <p v-if="loan.fines.length === 0" class="text-body-sm text-on-surface-variant">
          Tidak ada denda yang tercatat pada transaksi ini.
        </p>
        <div v-else class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr class="bg-surface-container-low border-b border-outline-variant">
                <th class="py-2.5 px-3 text-label-md text-on-surface-variant">Jenis</th>
                <th class="py-2.5 px-3 text-label-md text-on-surface-variant">Nominal</th>
                <th class="py-2.5 px-3 text-label-md text-on-surface-variant">Status</th>
                <th class="py-2.5 px-3 text-right text-label-md text-on-surface-variant">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline-variant/50">
              <tr v-for="fine in loan.fines" :key="fine.id">
                <td class="py-3 px-3">
                  <StatusBadge kind="fineType" :value="fine.type" />
                </td>
                <td class="py-3 px-3 font-semibold">
                  <MoneyText :amount="fine.amount" />
                </td>
                <td class="py-3 px-3">
                  <StatusBadge kind="fine" :value="fine.status" />
                </td>
                <td class="py-3 px-3 text-right">
                  <BaseButton
                    v-if="fine.status === 'UNPAID'"
                    variant="primary"
                    size="sm"
                    @click="payFineTarget = fine"
                  >
                    <template #icon>
                      <Banknote class="w-4 h-4" aria-hidden="true" />
                    </template>
                    Terima bayar tunai
                  </BaseButton>
                  <BaseButton
                    v-else-if="fine.status === 'PAID'"
                    variant="ghost"
                    size="sm"
                    @click="openReceipt(fine.id)"
                  >
                    <template #icon>
                      <Receipt class="w-4 h-4" aria-hidden="true" />
                    </template>
                    Lihat bukti
                  </BaseButton>
                  <span v-else class="text-outline">—</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <ConfirmDialog
      :open="renewConfirmOpen"
      title="Perpanjang pinjaman ini?"
      message="Sistem akan memvalidasi kelayakan member dan menambah masa pinjam sesuai jadwal operasional."
      confirm-label="Perpanjang"
      :loading="renewing"
      @close="renewConfirmOpen = false"
      @confirm="handleRenew"
    />

    <ConfirmDialog
      :open="Boolean(payFineTarget)"
      title="Konfirmasi pelunasan tunai?"
      :message="`Tandai denda sebesar Rp ${payFineTarget?.amount.toLocaleString('id-ID') ?? '0'} sebagai LUNAS?`"
      confirm-label="Tandai lunas"
      :loading="payingFine"
      @close="payFineTarget = null"
      @confirm="handlePayFine"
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
