<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue: string;
    id?: string;
    rows?: number;
    placeholder?: string;
    disabled?: boolean;
    invalid?: boolean;
    describedBy?: string;
    maxlength?: number;
  }>(),
  {
    rows: 3,
    disabled: false,
    invalid: false,
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

function onInput(event: Event): void {
  const target = event.target as HTMLTextAreaElement;
  emit('update:modelValue', target.value);
}
</script>

<template>
  <textarea
    :id="props.id"
    :rows="props.rows"
    :value="props.modelValue"
    :placeholder="props.placeholder"
    :disabled="props.disabled"
    :maxlength="props.maxlength"
    :aria-invalid="props.invalid || undefined"
    :aria-describedby="props.describedBy"
    :class="[
      'w-full px-3.5 py-2.5 rounded border text-body-md placeholder:text-on-surface-variant/70 transition-colors focus:outline-none',
      props.invalid
        ? 'border-error focus:border-error focus:ring-1 focus:ring-error'
        : 'border-outline-variant focus:border-primary focus:ring-1 focus:ring-primary',
      props.disabled
        ? 'bg-surface-container text-on-surface-variant cursor-not-allowed'
        : 'bg-surface-container-lowest text-on-surface',
    ]"
    @input="onInput"
  />
</template>
