<script setup lang="ts">
import { CircleAlert, RotateCw } from 'lucide-vue-next';
import BaseButton from './BaseButton.vue';

withDefaults(
  defineProps<{
    title?: string;
    message: string;
    retryLabel?: string;
  }>(),
  {
    title: 'Gagal memuat data',
    retryLabel: 'Coba lagi',
  },
);

const emit = defineEmits<{
  retry: [];
}>();
</script>

<template>
  <div
    role="alert"
    class="bg-error-container/45 border border-error/30 rounded p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
  >
    <div class="flex items-start gap-3">
      <CircleAlert class="w-5 h-5 text-error shrink-0 mt-0.5" aria-hidden="true" />
      <div class="flex flex-col gap-1">
        <h3 class="text-title-md text-on-surface">{{ title }}</h3>
        <p class="text-body-md text-on-surface-variant">{{ message }}</p>
      </div>
    </div>
    <BaseButton variant="secondary" size="sm" @click="emit('retry')">
      <template #icon>
        <RotateCw class="w-4 h-4" aria-hidden="true" />
      </template>
      {{ retryLabel }}
    </BaseButton>
  </div>
</template>
