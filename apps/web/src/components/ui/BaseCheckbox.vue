<script setup lang="ts">
import { useId } from 'vue';

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    label?: string;
    id?: string;
    disabled?: boolean;
  }>(),
  {
    disabled: false,
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
}>();

const fallbackId = `chk-${useId()}`;

function onChange(event: Event): void {
  const target = event.target as HTMLInputElement;
  emit('update:modelValue', target.checked);
}
</script>

<template>
  <label
    :for="props.id ?? fallbackId"
    :class="[
      'inline-flex items-center gap-2.5 select-none',
      props.disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer',
    ]"
  >
    <input
      :id="props.id ?? fallbackId"
      type="checkbox"
      :checked="props.modelValue"
      :disabled="props.disabled"
      class="w-4 h-4 rounded-sm border-outline-variant accent-primary focus-visible:outline-2 focus-visible:outline-primary"
      @change="onChange"
    />
    <span v-if="props.label || $slots['default']" class="text-body-md text-on-surface">
      <slot>{{ props.label }}</slot>
    </span>
  </label>
</template>
