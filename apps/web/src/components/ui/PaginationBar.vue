<script setup lang="ts">
import type { PaginatedMeta } from '@perpus/shared';
import { ChevronLeft, ChevronRight } from 'lucide-vue-next';
import { computed } from 'vue';
import BaseButton from './BaseButton.vue';

const props = withDefaults(
  defineProps<{
    meta: PaginatedMeta;
    showLimitSelector?: boolean;
  }>(),
  {
    showLimitSelector: true,
  },
);

const emit = defineEmits<{
  'update:page': [page: number];
  'update:limit': [limit: number];
}>();

const rangeStart = computed(() => {
  if (props.meta.total === 0) {
    return 0;
  }
  return (props.meta.page - 1) * props.meta.limit + 1;
});

const rangeEnd = computed(() => {
  if (props.meta.total === 0) {
    return 0;
  }
  return Math.min(props.meta.page * props.meta.limit, props.meta.total);
});

const canPrev = computed(() => props.meta.page > 1);
const canNext = computed(() => props.meta.page < props.meta.totalPages);

function onLimitChange(event: Event): void {
  const next = Number((event.target as HTMLSelectElement).value);
  if (!Number.isNaN(next) && next > 0) {
    emit('update:limit', next);
  }
}
</script>

<template>
  <div
    v-if="props.meta.total > 0"
    class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4"
  >
    <p class="text-body-sm text-on-surface-variant tabular">
      Menampilkan
      <span class="font-semibold text-on-surface">{{ rangeStart }}–{{ rangeEnd }}</span> dari
      <span class="font-semibold text-on-surface">{{ props.meta.total }}</span>
    </p>

    <div class="flex items-center gap-3">
      <label
        v-if="props.showLimitSelector"
        class="inline-flex items-center gap-2 text-body-sm text-on-surface-variant"
      >
        <span>Baris:</span>
        <select
          :value="props.meta.limit"
          aria-label="Jumlah baris per halaman"
          class="px-2 py-1 rounded-sm border border-outline-variant bg-surface-container-lowest text-on-surface text-body-sm tabular"
          @change="onLimitChange"
        >
          <option :value="10">10</option>
          <option :value="20">20</option>
          <option :value="50">50</option>
        </select>
      </label>

      <div class="inline-flex items-center gap-1.5">
        <BaseButton
          variant="secondary"
          size="sm"
          :disabled="!canPrev"
          aria-label="Halaman sebelumnya"
          @click="emit('update:page', props.meta.page - 1)"
        >
          <template #icon>
            <ChevronLeft class="w-4 h-4" aria-hidden="true" />
          </template>
          Sebelumnya
        </BaseButton>

        <span class="px-2.5 text-label-md text-on-surface-variant tabular">
          {{ props.meta.page }} / {{ props.meta.totalPages }}
        </span>

        <BaseButton
          variant="secondary"
          size="sm"
          :disabled="!canNext"
          aria-label="Halaman berikutnya"
          @click="emit('update:page', props.meta.page + 1)"
        >
          Berikutnya
          <ChevronRight class="w-4 h-4" aria-hidden="true" />
        </BaseButton>
      </div>
    </div>
  </div>
</template>
