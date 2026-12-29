<script setup lang="ts">
withDefaults(
  defineProps<{
    className?: string;
  }>(),
  {
    className: 'h-4 w-full',
  },
);
</script>

<template>
  <div
    aria-hidden="true"
    :class="['rounded-sm bg-surface-container-high animate-pulse', className]"
  />
</template>
