<script setup lang="ts">
import { MAX_PRINT_LABELS, uuidSchema, type PrintLabelDto } from '@perpus/shared';
import { ArrowLeft, LayoutGrid, Printer, ReceiptText } from 'lucide-vue-next';
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import PrintLabelGrid, { type PrintLabelPaperMode } from '@/components/qr/PrintLabelGrid.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import { usePrintPageStyle } from '@/composables/usePrintPageStyle';
import { copiesApi } from '@/services/copies.api';
import { extractApiError } from '@/utils/api-error';

const route = useRoute();
const router = useRouter();

const labels = ref<PrintLabelDto[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const qrAllReady = ref(false);
const paperMode = ref<PrintLabelPaperMode>('a4');

const pageTitleLabel = computed(() =>
  paperMode.value === 'thermal-58'
    ? 'Pratinjau Cetak Label QR (Termal 55/58 mm)'
    : 'Pratinjau Cetak Label QR (A4 3×8)',
);

usePrintPageStyle('qr-labels', () =>
  paperMode.value === 'thermal-58'
    ? '@page { size: 58mm auto; margin: 0mm; }'
    : '@page { size: A4; margin: 8mm; }',
);

async function loadLabels(): Promise<void> {
  loading.value = true;
  error.value = null;

  const raw = route.query['ids'];
  const rawIds =
    typeof raw === 'string'
      ? raw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const validIds = rawIds
    .filter((id) => uuidSchema.safeParse(id).success)
    .slice(0, MAX_PRINT_LABELS);

  if (validIds.length === 0) {
    labels.value = [];
    loading.value = false;
    return;
  }

  try {
    labels.value = await copiesApi.getPrintLabels(validIds);
  } catch (err) {
    error.value = extractApiError(err).message;
  } finally {
    loading.value = false;
  }
}

function handlePrint(): void {
  window.print();
}

function handleBack(): void {
  const from = route.query['from'];
  if (typeof from === 'string' && from.startsWith('/admin/')) {
    void router.push(from);
    return;
  }
  if (window.history.length > 1) {
    router.back();
  } else {
    void router.push('/admin/books');
  }
}

onMounted(() => {
  void loadLabels();
});
</script>

<template>
  <div class="min-h-screen flex flex-col gap-6 p-4 sm:p-6 print:p-0 print:min-h-0">
    <!-- Toolbar layar (tersembunyi saat print) -->
    <header
      class="max-w-5xl w-full mx-auto bg-surface-container-lowest px-5 py-3.5 rounded border border-outline-variant/60 flex flex-wrap items-center justify-between gap-3 print:hidden"
    >
      <div class="flex items-center gap-3">
        <BaseButton variant="secondary" size="sm" @click="handleBack">
          <template #icon>
            <ArrowLeft class="w-4 h-4" aria-hidden="true" />
          </template>
          Kembali
        </BaseButton>
        <div>
          <h1 class="text-title-md text-on-surface">{{ pageTitleLabel }}</h1>
          <p class="text-body-sm text-on-surface-variant tabular">
            {{ labels.length }} label siap dicetak
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <div
          role="group"
          aria-label="Pilih ukuran kertas label QR"
          class="inline-flex rounded-sm border border-outline-variant/70 bg-surface-container-low p-0.5"
        >
          <button
            type="button"
            :aria-pressed="paperMode === 'a4'"
            :class="[
              'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-label-md transition-colors cursor-pointer',
              paperMode === 'a4'
                ? 'bg-surface-container-lowest text-primary font-semibold shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface',
            ]"
            @click="paperMode = 'a4'"
          >
            <LayoutGrid class="w-3.5 h-3.5" aria-hidden="true" />
            <span>A4 (3×8)</span>
          </button>
          <button
            type="button"
            :aria-pressed="paperMode === 'thermal-58'"
            :class="[
              'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-label-md transition-colors cursor-pointer',
              paperMode === 'thermal-58'
                ? 'bg-surface-container-lowest text-primary font-semibold shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface',
            ]"
            @click="paperMode = 'thermal-58'"
          >
            <ReceiptText class="w-3.5 h-3.5" aria-hidden="true" />
            <span>Termal 55/58 mm</span>
          </button>
        </div>

        <BaseButton
          variant="primary"
          :disabled="labels.length === 0 || !qrAllReady"
          @click="handlePrint"
        >
          <template #icon>
            <Printer class="w-4 h-4" aria-hidden="true" />
          </template>
          {{ qrAllReady || labels.length === 0 ? 'Cetak Label' : 'Menyiapkan QR...' }}
        </BaseButton>
      </div>
    </header>

    <div class="max-w-5xl w-full mx-auto print:max-w-none print:mx-0">
      <ErrorState v-if="error" :message="error" @retry="loadLabels" />
      <SkeletonBlock v-else-if="loading" class-name="h-96 w-full" />
      <EmptyState
        v-else-if="labels.length === 0"
        title="Tidak ada label QR untuk dicetak"
        description="Pilih minimal satu eksemplar dari halaman Kelola Buku terlebih dahulu."
      />
      <PrintLabelGrid v-else :labels="labels" :mode="paperMode" @all-ready="qrAllReady = $event" />
    </div>
  </div>
</template>
