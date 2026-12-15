<script setup lang="ts">
import type { PrintLabelDto } from '@perpus/shared';
import { computed, ref, watch } from 'vue';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import QrImage from '@/components/qr/QrImage.vue';

const LABELS_PER_PAGE = 24;

const props = defineProps<{
  labels: ReadonlyArray<PrintLabelDto>;
}>();

const emit = defineEmits<{
  'all-ready': [ready: boolean];
}>();

const readyCount = ref(0);

const pages = computed(() => {
  const chunks: PrintLabelDto[][] = [];
  for (let i = 0; i < props.labels.length; i += LABELS_PER_PAGE) {
    chunks.push(props.labels.slice(i, i + LABELS_PER_PAGE));
  }
  return chunks;
});

watch(
  () => props.labels,
  (next) => {
    readyCount.value = 0;
    emit('all-ready', next.length === 0);
  },
  { immediate: true },
);

function onQrReady(): void {
  readyCount.value += 1;
  if (readyCount.value >= props.labels.length) {
    emit('all-ready', true);
  }
}
</script>

<template>
  <div class="flex flex-col gap-6 print:gap-0">
    <section
      v-for="(pageItems, pageIdx) in pages"
      :key="pageIdx"
      class="bg-[#FFFFFF] mx-auto p-[8mm] border border-outline-variant/60 print:border-0 print:p-0 print-page"
    >
      <div class="grid grid-cols-3 gap-x-[2.5mm] gap-y-[2mm] label-grid">
        <article
          v-for="label in pageItems"
          :key="label.copyId"
          class="border border-outline-variant/50 rounded-sm p-[2mm] flex items-center gap-[2.5mm] h-[33.9mm] w-[63.5mm] overflow-hidden break-inside-avoid bg-[#FFFFFF]"
        >
          <div class="shrink-0">
            <QrImage :code="label.qrCode" :size="84" @ready="onQrReady" />
          </div>
          <div class="min-w-0 flex-1 flex flex-col justify-between h-full py-0.5">
            <QrCodeText :code="label.qrCode" size="lg" class="!text-[14pt] leading-none" />
            <p class="text-[8.5pt] leading-tight font-semibold text-on-surface line-clamp-2">
              {{ label.bookTitle }}
            </p>
            <div class="flex items-center justify-between gap-1 text-[7pt] text-on-surface-variant">
              <span v-if="label.rackCode" class="font-mono font-semibold">
                Rak {{ label.rackCode }}
              </span>
              <span class="truncate">{{ label.libraryName }}</span>
            </div>
          </div>
        </article>
      </div>
    </section>
  </div>
</template>

<style scoped>
@page {
  size: A4;
  margin: 8mm;
}

.label-grid {
  grid-template-columns: repeat(3, 63.5mm);
}

@media print {
  .print-page {
    break-after: page;
    page-break-after: always;
  }

  .print-page:last-child {
    break-after: auto;
    page-break-after: auto;
  }
}
</style>
