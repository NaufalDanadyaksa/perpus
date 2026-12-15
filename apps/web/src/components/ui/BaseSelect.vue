<script setup lang="ts">
export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

const props = withDefaults(
  defineProps<{
    modelValue: string;
    options: ReadonlyArray<SelectOption>;
    id?: string;
    placeholder?: string;
    disabled?: boolean;
    invalid?: boolean;
    describedBy?: string;
  }>(),
  {
    disabled: false,
    invalid: false,
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

function onChange(event: Event): void {
  const target = event.target as HTMLSelectElement;
  emit('update:modelValue', target.value);
}
</script>

<template>
  <select
    :id="props.id"
    :value="props.modelValue"
    :disabled="props.disabled"
    :aria-invalid="props.invalid || undefined"
    :aria-describedby="props.describedBy"
    :class="[
      'w-full px-3.5 py-2.5 rounded border text-body-md transition-colors focus:outline-none',
      props.invalid
        ? 'border-error focus:border-error focus:ring-1 focus:ring-error'
        : 'border-outline-variant focus:border-primary focus:ring-1 focus:ring-primary',
      props.disabled
        ? 'bg-surface-container text-on-surface-variant cursor-not-allowed'
        : 'bg-surface-container-lowest text-on-surface',
    ]"
    @change="onChange"
  >
    <option v-if="props.placeholder !== undefined" value="">
      {{ props.placeholder }}
    </option>
    <option
      v-for="opt in props.options"
      :key="opt.value"
      :value="opt.value"
      :disabled="opt.disabled"
    >
      {{ opt.label }}
    </option>
  </select>
</template>
