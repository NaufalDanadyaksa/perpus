<script setup lang="ts">
import { BookOpen, type LucideIcon } from 'lucide-vue-next';

withDefaults(
  defineProps<{
    title: string;
    description?: string;
    icon?: LucideIcon;
  }>(),
  {
    icon: () => BookOpen,
  },
);
</script>

<template>
  <div
    class="bg-surface-container-lowest rounded p-8 md:p-10 text-center flex flex-col items-center gap-3 border border-outline-variant/40"
  >
    <div
      class="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant"
    >
      <component :is="icon" class="w-6 h-6" aria-hidden="true" />
    </div>
    <h3 class="text-title-lg text-on-surface">{{ title }}</h3>
    <p v-if="description" class="text-body-md text-on-surface-variant max-w-md">
      {{ description }}
    </p>
    <div v-if="$slots['action']" class="pt-2">
      <slot name="action" />
    </div>
  </div>
</template>
