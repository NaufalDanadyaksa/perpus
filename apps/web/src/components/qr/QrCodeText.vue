<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    code: string;
    size?: 'sm' | 'md' | 'lg' | 'xl';
  }>(),
  {
    size: 'md',
  },
);

const SIZE_CLASSES = {
  sm: 'text-mono-sm tracking-[0.12em]',
  md: 'text-mono-md tracking-[0.16em]',
  lg: 'text-xl font-semibold tracking-[0.22em]',
  xl: 'text-3xl font-semibold tracking-[0.28em]',
} as const;
</script>

<template>
  <code
    :class="[
      'font-mono tabular select-all inline-block text-on-surface',
      SIZE_CLASSES[props.size],
    ]"
  >{{ props.code }}</code>
</template>
