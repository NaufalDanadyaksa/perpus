<script setup lang="ts">
import { FINE_TYPE_LABEL, formatRupiah, type FineLine } from '@perpus/shared';
import { CircleCheck, TriangleAlert } from 'lucide-vue-next';
import MoneyText from '@/components/ui/MoneyText.vue';

const props = defineProps<{
  overdueDays: number;
  lateFinePerDay: number;
  lateAmount: number;
  conditionAmount: number;
  totalAmount: number;
  lines: ReadonlyArray<FineLine>;
  otherUnpaidFinesTotal: number;
}>();
</script>

<template>
  <section
    v-if="props.totalAmount > 0"
    role="alert"
    class="bg-warning-container/60 border border-warning/50 rounded p-5 flex flex-col gap-3 text-on-warning-container"
  >
    <header class="flex items-center gap-2">
      <TriangleAlert class="w-5 h-5 shrink-0" aria-hidden="true" />
      <h3 class="text-title-md">Rincian Denda Pengembalian</h3>
    </header>

    <dl class="flex flex-col gap-1.5 text-body-md">
      <div v-if="props.lateAmount > 0" class="flex items-center justify-between gap-2">
        <dt>
          Denda keterlambatan ({{ props.overdueDays }} hari operasional ×
          {{ formatRupiah(props.lateFinePerDay) }})
        </dt>
        <dd class="font-medium">
          <MoneyText :amount="props.lateAmount" />
        </dd>
      </div>

      <div
        v-for="line in props.lines.filter((l) => l.type !== 'LATE')"
        :key="line.type"
        class="flex items-center justify-between gap-2"
      >
        <dt>Denda {{ FINE_TYPE_LABEL[line.type] }}</dt>
        <dd class="font-medium">
          <MoneyText :amount="line.amount" />
        </dd>
      </div>

      <div
        class="pt-2 mt-1 border-t border-warning/40 flex items-center justify-between gap-2 text-title-lg"
      >
        <dt>Total Denda Transaksi Ini</dt>
        <dd>
          <MoneyText :amount="props.totalAmount" class="font-semibold" />
        </dd>
      </div>
    </dl>

    <p
      v-if="props.otherUnpaidFinesTotal > 0"
      class="text-body-sm bg-error-container/70 text-on-error-container px-3 py-2 rounded-sm"
    >
      Catatan: Member ini juga masih memiliki denda lain belum lunas sebesar
      <strong><MoneyText :amount="props.otherUnpaidFinesTotal" /></strong>.
    </p>
  </section>

  <section
    v-else
    class="bg-success-container/50 border border-success/35 rounded p-4 flex items-center justify-between gap-3 text-on-success-container"
  >
    <div class="flex items-center gap-2.5">
      <CircleCheck class="w-5 h-5 shrink-0 text-success" aria-hidden="true" />
      <span class="text-body-md font-medium">Tidak ada denda untuk pengembalian ini.</span>
    </div>
    <span v-if="props.otherUnpaidFinesTotal > 0" class="text-body-sm">
      Denda lain belum lunas:
      <MoneyText :amount="props.otherUnpaidFinesTotal" class="font-semibold" />
    </span>
  </section>
</template>
