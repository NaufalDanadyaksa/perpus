<script setup lang="ts">
import { FINE_TYPE_LABEL, type FineReceiptDto } from '@perpus/shared';
import { Printer } from 'lucide-vue-next';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import DateText from '@/components/ui/DateText.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import MoneyText from '@/components/ui/MoneyText.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import { usePrintPageStyle } from '@/composables/usePrintPageStyle';

const THERMAL_RECEIPT_PAGE_CSS = '@page { size: 58mm auto; margin: 0mm; }';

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

usePrintPageStyle('thermal-receipt', THERMAL_RECEIPT_PAGE_CSS, () => props.open);

function handlePrint(): void {
  window.print();
}
</script>

<template>
  <BaseModal
    :open="props.open"
    title="Bukti Pembayaran Denda"
    max-width-class="max-w-sm"
    print-only
    @close="emit('close')"
  >
    <ErrorState v-if="props.error" :message="props.error" @retry="emit('retry')" />

    <div v-else-if="props.loading" class="flex flex-col gap-3">
      <SkeletonBlock class-name="h-6 w-2/3" />
      <SkeletonBlock class-name="h-44 w-full" />
    </div>

    <div
      v-else-if="props.receipt"
      data-thermal-receipt="58mm"
      class="thermal-receipt mx-auto w-full max-w-[260px] bg-[#FFFFFF] text-on-surface border border-dashed border-outline-variant rounded-sm px-4 py-4 flex flex-col gap-2.5 text-[11px] leading-[1.4] print:max-w-none print:w-[54mm] print:mx-0 print:px-[3mm] print:py-[2.5mm] print:border-0 print:rounded-none print:text-[#000000] print:text-[8.5pt] print:leading-[1.35]"
    >
      <!-- Kop Perpustakaan -->
      <header class="text-center pb-2 border-b border-dashed border-outline print:border-[#000000]">
        <p class="font-bold uppercase tracking-wide text-[13px] leading-snug print:text-[10.5pt]">
          {{ props.receipt.libraryName }}
        </p>
        <p
          v-if="props.receipt.libraryAddress"
          class="mt-0.5 text-[10px] text-on-surface-variant print:text-[#000000] print:text-[7.5pt] leading-tight text-pretty"
        >
          {{ props.receipt.libraryAddress }}
        </p>
      </header>

      <!-- Judul & Nomor Struk -->
      <div class="text-center pb-2 border-b border-dashed border-outline print:border-[#000000]">
        <p class="font-bold uppercase tracking-[0.06em] text-[10.5px] print:text-[8.5pt]">
          BUKTI PEMBAYARAN DENDA
        </p>
        <p class="font-mono font-semibold text-[11px] print:text-[8.5pt] mt-0.5 tabular">
          No: {{ props.receipt.receiptNumber }}
        </p>
      </div>

      <!-- Informasi Transaksi (Ramah 48mm) -->
      <dl
        class="flex flex-col gap-1 pb-2 border-b border-dashed border-outline print:border-[#000000]"
      >
        <div class="flex items-start justify-between gap-2">
          <dt class="shrink-0 text-on-surface-variant print:text-[#000000]">Tgl Bayar</dt>
          <dd class="text-right font-medium tabular">
            <DateText :value="props.receipt.paidAt" with-time />
          </dd>
        </div>
        <div class="flex items-start justify-between gap-2">
          <dt class="shrink-0 text-on-surface-variant print:text-[#000000]">Kode Pinjam</dt>
          <dd class="text-right font-mono font-medium tabular">
            {{ props.receipt.fine.loanCode }}
          </dd>
        </div>
        <div class="flex items-start justify-between gap-2">
          <dt class="shrink-0 text-on-surface-variant print:text-[#000000]">Anggota</dt>
          <dd class="text-right font-medium break-words min-w-0">
            <span>{{ props.receipt.memberName }}</span>
            <span
              v-if="props.receipt.memberQrCode"
              class="block font-mono font-semibold tracking-wider text-[10.5px] print:text-[8pt]"
            >
              [{{ props.receipt.memberQrCode }}]
            </span>
          </dd>
        </div>
        <div v-if="props.receipt.staffName" class="flex items-start justify-between gap-2">
          <dt class="shrink-0 text-on-surface-variant print:text-[#000000]">Petugas</dt>
          <dd class="text-right break-words min-w-0">{{ props.receipt.staffName }}</dd>
        </div>
      </dl>

      <!-- Detail Buku & Denda (Stacked penuh lebar 48mm) -->
      <div
        class="flex flex-col gap-1.5 pb-2 border-b border-dashed border-outline print:border-[#000000]"
      >
        <div>
          <p class="text-[10px] text-on-surface-variant print:text-[#000000] print:text-[7.5pt]">
            Judul Buku
          </p>
          <p class="font-semibold break-words leading-snug">
            {{ props.receipt.fine.bookTitle }}
          </p>
        </div>
        <div class="flex items-start justify-between gap-2">
          <span class="shrink-0 text-on-surface-variant print:text-[#000000]">Jenis Denda</span>
          <span class="text-right font-medium">
            {{ FINE_TYPE_LABEL[props.receipt.fine.type] }}
            <span v-if="props.receipt.fine.overdueDays > 0" class="tabular">
              ({{ props.receipt.fine.overdueDays }} hr)
            </span>
          </span>
        </div>
      </div>

      <!-- Blok Total & Status Lunas -->
      <div
        class="flex flex-col gap-1 pb-2 border-b-2 border-double border-on-surface print:border-[#000000]"
      >
        <div class="flex items-baseline justify-between gap-2">
          <span class="font-bold uppercase text-[11px] print:text-[8.5pt]">TOTAL DIBAYAR</span>
          <MoneyText
            :amount="props.receipt.fine.amount"
            class="font-mono font-bold text-[14px] text-success print:text-[#000000] print:text-[10.5pt]"
          />
        </div>
        <div class="flex items-center justify-between text-[10px] print:text-[8pt]">
          <span class="text-on-surface-variant print:text-[#000000]">Status</span>
          <span class="font-bold tracking-wider uppercase">LUNAS (TUNAI)</span>
        </div>
      </div>

      <!-- Catatan Kaki & Ruang Sobek (Tear-off) -->
      <footer class="text-center pt-0.5 print:pb-[4mm]">
        <p class="text-[9.5px] text-on-surface-variant print:text-[#000000] print:text-[7.5pt]">
          Terima kasih. Simpan struk ini sebagai bukti pembayaran yang sah.
        </p>
      </footer>
    </div>

    <template #footer>
      <div class="w-full flex flex-wrap items-center justify-between gap-2">
        <span class="text-label-sm text-on-surface-variant">Format Termal 55/58 mm</span>
        <div class="flex items-center gap-2">
          <BaseButton variant="secondary" @click="emit('close')">Tutup</BaseButton>
          <BaseButton v-if="props.receipt" variant="primary" @click="handlePrint">
            <template #icon>
              <Printer class="w-4 h-4" aria-hidden="true" />
            </template>
            Cetak struk
          </BaseButton>
        </div>
      </div>
    </template>
  </BaseModal>
</template>
