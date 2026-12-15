<script setup lang="ts">
export interface TabItem {
  key: string;
  label: string;
  count?: number;
}

const props = defineProps<{
  modelValue: string;
  tabs: ReadonlyArray<TabItem>;
}>();

const emit = defineEmits<{
  'update:modelValue': [key: string];
}>();
</script>

<template>
  <div
    role="tablist"
    class="flex items-center gap-1 border-b border-outline-variant overflow-x-auto"
  >
    <button
      v-for="tab in props.tabs"
      :key="tab.key"
      type="button"
      role="tab"
      :aria-selected="props.modelValue === tab.key"
      :class="[
        'px-4 py-2.5 text-label-lg whitespace-nowrap border-b-2 -mb-px transition-colors inline-flex items-center gap-2 cursor-pointer',
        props.modelValue === tab.key
          ? 'border-primary text-primary font-semibold'
          : 'border-transparent text-on-surface-variant hover:text-on-surface hover:border-outline-variant',
      ]"
      @click="emit('update:modelValue', tab.key)"
    >
      <span>{{ tab.label }}</span>
      <span
        v-if="tab.count !== undefined"
        :class="[
          'inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-label-sm tabular',
          props.modelValue === tab.key
            ? 'bg-primary text-on-primary'
            : 'bg-surface-container-high text-on-surface-variant',
        ]"
      >
        {{ tab.count }}
      </span>
    </button>
  </div>
</template>
