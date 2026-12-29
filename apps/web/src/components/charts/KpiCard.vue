<script setup lang="ts">
import type { LucideIcon } from 'lucide-vue-next';
import { RouterLink } from 'vue-router';

const props = withDefaults(
  defineProps<{
    label: string;
    value: string | number;
    icon: LucideIcon;
    subtext?: string;
    alert?: boolean;
    to?: string;
  }>(),
  {
    alert: false,
  },
);
</script>

<template>
  <component
    :is="props.to ? RouterLink : 'article'"
    :to="props.to"
    :class="[
      'bg-surface-container-lowest p-5 sm:p-6 rounded border flex flex-col justify-between gap-4 transition-colors',
      props.alert ? 'border-error/45 bg-error-container/15' : 'border-outline-variant/50',
      props.to
        ? 'hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary'
        : '',
    ]"
  >
    <header class="flex items-center justify-between gap-2">
      <h3 class="text-label-lg text-on-surface-variant">{{ props.label }}</h3>
      <component
        :is="props.icon"
        :class="['w-5 h-5 shrink-0', props.alert ? 'text-error' : 'text-primary']"
        aria-hidden="true"
      />
    </header>

    <div class="flex flex-col gap-2">
      <div class="flex items-baseline justify-between gap-3 flex-wrap">
        <p
          :class="[
            'font-serif text-display-md tabular leading-none',
            props.alert ? 'text-error' : 'text-on-surface',
          ]"
        >
          {{ props.value }}
        </p>
        <span
          v-if="props.subtext"
          :class="[
            'text-body-sm tabular',
            props.alert ? 'text-error font-medium' : 'text-on-surface-variant',
          ]"
        >
          {{ props.subtext }}
        </span>
      </div>

      <slot name="footer" />
    </div>
  </component>
</template>
