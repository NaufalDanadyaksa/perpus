<script setup lang="ts">
import type { PrintLabelDto } from '@perpus/shared';
import { computed, ref, watch } from 'vue';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import QrImage from '@/components/qr/QrImage.vue';

export type PrintLabelPaperMode = 'a4' | 'thermal-58';

const LABELS_PER_A4_PAGE = 24;

const props = withDefaults(
  defineProps<{
    labels: ReadonlyArray<PrintLabelDto>;
    mode?: PrintLabelPaperMode;
  }>(),
  {
    mode: 'a4',
  },
);

const emit = defineEmits<{
  'all-ready': [ready: boolean];
}>();

const settledIds = ref<Set<string>>(new Set());

const expectedCount = computed(() => new Set(props.labels.map((item) => item.copyId)).size);

const a4Pages = computed(() => {
  const chunks: PrintLabelDto[][] = [];
  for (let i = 0; i < props.labels.length; i += LABELS_PER_A4_PAGE) {
    chunks.push(props.labels.slice(i, i + LABELS_PER_A4_PAGE));
  }
  return chunks;
});

watch(
  () => [props.labels, props.mode] as const,
  ([nextLabels]) => {
    settledIds.value = new Set();
    emit('all-ready', nextLabels.length === 0);
  },
  { immediate: true },
);

function markSettled(copyId: string): void {
  if (settledIds.value.has(copyId)) {
    return;
  }
  const next = new Set(settledIds.value);
  next.add(copyId);
  settledIds.value = next;
  if (next.size >= expectedCount.value) {
    emit('all-ready', true);
  }
}
</script>

<template>
  <!-- Mode A4: 3 kolom x 8 baris (24 label per lembar) -->
  <div v-if="props.mode === 'a4'" class="flex flex-col gap-6 print:gap-0">
    <section
      v-for="(pageItems, pageIdx) in a4Pages"
      :key="pageIdx"
      class="bg-[#FFFFFF] mx-auto p-[8mm] border border-outline-variant/60 print:border-0 print:p-0 print-page"
    >
      <div class="grid grid-cols-3 gap-x-[2.5mm] gap-y-[2mm] label-grid">
        <article
          v-for="label in pageItems"
          :key="label.copyId"
          class="border border-outline-variant/50 print:border-[#000000]/40 rounded-sm p-[2mm] flex items-center gap-[2.5mm] h-[33.9mm] w-[63.5mm] overflow-hidden break-inside-avoid bg-[#FFFFFF] text-[#000000]"
        >
          <div class="shrink-0">
            <QrImage
              :code="label.qrCode"
              :size="78"
              compact
              @ready="markSettled(label.copyId)"
              @error="markSettled(label.copyId)"
            />
          </div>
          <div class="min-w-0 flex-1 flex flex-col justify-between h-full py-0.5">
            <QrCodeText
              :code="label.qrCode"
              size="lg"
              class="!text-[13pt] leading-none print:!text-[#000000] print:!bg-transparent print:!border-0 print:!p-0"
            />
            <p
              class="text-[8pt] leading-tight font-semibold text-on-surface print:text-[#000000] line-clamp-2"
            >
              {{ label.bookTitle }}
            </p>
            <div
              class="flex items-center justify-between gap-1 text-[7pt] text-on-surface-variant print:text-[#000000]"
            >
              <span v-if="label.rackCode" class="font-mono font-semibold shrink-0">
                Rak {{ label.rackCode }}
              </span>
              <span class="truncate">{{ label.libraryName }}</span>
            </div>
          </div>
        </article>
      </div>
    </section>
  </div>

  <!-- Mode Termal 55/58 mm: 1 kolom gulung (area konten bersih 48mm) -->
  <div v-else class="flex justify-center print:block">
    <section
      class="w-[54mm] max-w-full bg-[#FFFFFF] text-[#000000] border border-outline-variant/60 px-[3mm] py-[2mm] print:border-0 print:mx-0 print:w-[54mm] print:px-[3mm] print:py-[1.5mm]"
    >
      <article
        v-for="label in props.labels"
        :key="label.copyId"
        class="flex items-center gap-[2mm] py-[2.5mm] border-b border-dashed border-neutral-400 print:border-[#000000] last:border-b-0 break-inside-avoid"
      >
        <div class="shrink-0">
          <QrImage
            :code="label.qrCode"
            :size="68"
            compact
            @ready="markSettled(label.copyId)"
            @error="markSettled(label.copyId)"
          />
        </div>
        <div class="min-w-0 flex-1 flex flex-col gap-0.5">
          <span
            class="font-mono text-[12pt] font-bold tracking-[0.06em] leading-none text-[#000000]"
          >
            {{ label.qrCode }}
          </span>
          <p class="text-[7.5pt] leading-tight font-semibold text-[#000000] line-clamp-2">
            {{ label.bookTitle }}
          </p>
          <p class="text-[6.5pt] leading-tight text-neutral-700 print:text-[#000000] truncate">
            <span v-if="label.rackCode" class="font-mono font-semibold">
              Rak {{ label.rackCode }} ·
            </span>
            <span>{{ label.libraryName }}</span>
          </p>
        </div>
      </article>
    </section>
  </div>
</template>

<style scoped>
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
