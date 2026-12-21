<script setup lang="ts">
import { FINE_TYPE_LABEL, type FineReceiptDto } from '@perpus/shared';
import { Printer } from 'lucide-vue-next';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import DateText from '@/components/ui/DateText.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import MoneyText from '@/components/ui/MoneyText.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';

const props = defineProps<{
  open: boolean;
  receipt: FineReceiptDto | null;
  loading?: boolean;
  error?: string | null;
}>();

const emit = defineEmits<{
  close: [];
  retry: [];
}>();

function handlePrint(): void {
  window.print();
}
</script>

<template>
  <BaseModal
    :open="props.open"
    title="Bukti Pembayaran Denda"
    max-width-class="max-w-md"
    print-only
    @close="emit('close')"
  >
    <ErrorState v-if="props.error" :message="props.error" @retry="emit('retry')" />

    <div v-else-if="props.loading" class="flex flex-col gap-3">
      <SkeletonBlock class-name="h-6 w-2/3" />
      <SkeletonBlock class-name="h-32 w-full" />
    </div>

    <div
      v-else-if="props.receipt"
      class="bg-surface-container-low p-5 rounded border border-outline-variant/60 flex flex-col gap-4 print:bg-[#FFFFFF] print:text-[#000000] print:border print:border-dashed print:border-neutral-400 print:p-4 print:w-[80mm] print:max-w-full print:mx-auto print:rounded-none"
    >
      <header class="text-center pb-3 border-b border-dashed border-outline-variant">
        <p class="font-serif text-2xl text-on-surface">{{ props.receipt.libraryName }}</p>
        <p class="text-body-sm text-on-surface-variant">{{ props.receipt.libraryAddress }}</p>
        <p class="text-label-md font-mono text-primary mt-2 tabular">
          {{ props.receipt.receiptNumber }}
        </p>
      </header>

      <dl class="flex flex-col gap-2 text-body-sm">
        <div class="flex items-center justify-between gap-2">
          <dt class="text-on-surface-variant">Tanggal Bayar</dt>
          <dd class="text-on-surface font-medium">
            <DateText :value="props.receipt.paidAt" with-time />
          </dd>
        </div>
        <div class="flex items-center justify-between gap-2">
          <dt class="text-on-surface-variant">Member</dt>
          <dd class="text-on-surface font-medium text-right">
            {{ props.receipt.memberName }}
            <QrCodeText
              v-if="props.receipt.memberQrCode"
              :code="props.receipt.memberQrCode"
              size="sm"
              class="ml-1"
            />
          </dd>
        </div>
        <div class="flex items-center justify-between gap-2">
          <dt class="text-on-surface-variant">Kode Pinjam</dt>
          <dd class="font-mono text-mono-sm text-on-surface tabular">
            {{ props.receipt.fine.loanCode }}
          </dd>
        </div>
        <div class="flex items-start justify-between gap-2">
          <dt class="text-on-surface-variant shrink-0">Judul Buku</dt>
          <dd class="text-on-surface text-right">{{ props.receipt.fine.bookTitle }}</dd>
        </div>
        <div class="flex items-center justify-between gap-2">
          <dt class="text-on-surface-variant">Jenis Denda</dt>
          <dd class="text-on-surface">
            {{ FINE_TYPE_LABEL[props.receipt.fine.type] }}
            <span v-if="props.receipt.fine.overdueDays > 0" class="tabular">
              ({{ props.receipt.fine.overdueDays }} hari)
            </span>
          </dd>
        </div>
        <div v-if="props.receipt.staffName" class="flex items-center justify-between gap-2">
          <dt class="text-on-surface-variant">Petugas Penerima</dt>
          <dd class="text-on-surface">{{ props.receipt.staffName }}</dd>
        </div>
      </dl>

      <div
        class="pt-3 border-t border-dashed border-outline-variant flex items-center justify-between"
      >
        <span class="text-title-md text-on-surface">Total Dibayar (LUNAS)</span>
        <MoneyText :amount="props.receipt.fine.amount" class="text-headline-sm text-success" />
      </div>
    </div>

    <template #footer>
      <BaseButton variant="secondary" @click="emit('close')">Tutup</BaseButton>
      <BaseButton v-if="props.receipt" variant="primary" @click="handlePrint">
        <template #icon>
          <Printer class="w-4 h-4" aria-hidden="true" />
        </template>
        Cetak bukti
      </BaseButton>
    </template>
  </BaseModal>
</template>
