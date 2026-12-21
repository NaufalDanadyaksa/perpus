<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  availableCopies: number;
  totalCopies?: number;
}>();

const badge = computed(() => {
  if (props.availableCopies <= 0) {
    return {
      label: 'Stok habis',
      classes: 'bg-surface-container-high text-on-surface-variant',
    };
  }
  if (props.availableCopies === 1) {
    return {
      label: 'Sisa 1 eksemplar',
      classes: 'bg-warning-container text-on-warning-container',
    };
  }
  return {
    label: `Tersedia ${String(props.availableCopies)}`,
    classes: 'bg-success-container text-on-success-container',
  };
});
</script>

<template>
  <span
    role="status"
    :class="[
      'inline-flex items-center px-2 py-0.5 rounded-sm text-label-md tabular',
      badge.classes,
    ]"
  >
    {{ badge.label }}
  </span>
</template>
