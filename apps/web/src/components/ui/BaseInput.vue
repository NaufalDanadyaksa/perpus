<script setup lang="ts">
import { computed, ref } from 'vue';

const props = withDefaults(
  defineProps<{
    modelValue: string | number;
    id?: string;
    type?: string;
    placeholder?: string;
    disabled?: boolean;
    readonly?: boolean;
    invalid?: boolean;
    describedBy?: string;
    autocomplete?: string;
    maxlength?: number;
    min?: number | string;
    max?: number | string;
    step?: number | string;
    mono?: boolean;
    hasLeadingIcon?: boolean;
    hasTrailingSlot?: boolean;
  }>(),
  {
    type: 'text',
    disabled: false,
    readonly: false,
    invalid: false,
    mono: false,
    hasLeadingIcon: false,
    hasTrailingSlot: false,
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
  keydown: [event: KeyboardEvent];
}>();

const inputRef = ref<HTMLInputElement | null>(null);

const inputClasses = computed(() => {
  const paddingLeft = props.hasLeadingIcon ? 'pl-10' : 'px-3.5';
  const paddingRight = props.hasTrailingSlot ? 'pr-10' : 'pr-3.5';
  const borderClass = props.invalid
    ? 'border-error focus:border-error focus:ring-1 focus:ring-error'
    : 'border-outline-variant focus:border-primary focus:ring-1 focus:ring-primary';
  const fontClass = props.mono ? 'font-mono text-mono-md' : 'text-body-md';
  const disabledClass = props.disabled
    ? 'bg-surface-container text-on-surface-variant cursor-not-allowed'
    : 'bg-surface-container-lowest text-on-surface';

  return `w-full ${paddingLeft} ${paddingRight} py-2.5 rounded border ${borderClass} ${fontClass} ${disabledClass} placeholder:text-on-surface-variant/70 transition-colors focus:outline-none`;
});

function handleInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  emit('update:modelValue', target.value);
}

function focus(): void {
  inputRef.value?.focus();
}

defineExpose({ focus, inputRef });
</script>

<template>
  <div class="relative flex items-center w-full">
    <span
      v-if="$slots['leading']"
      class="absolute left-3.5 text-on-surface-variant pointer-events-none flex items-center"
    >
      <slot name="leading" />
    </span>

    <input
      :id="props.id"
      ref="inputRef"
      :type="props.type"
      :value="props.modelValue"
      :placeholder="props.placeholder"
      :disabled="props.disabled"
      :readonly="props.readonly"
      :autocomplete="props.autocomplete"
      :maxlength="props.maxlength"
      :min="props.min"
      :max="props.max"
      :step="props.step"
      :aria-invalid="props.invalid || undefined"
      :aria-describedby="props.describedBy"
      :class="inputClasses"
      @input="handleInput"
      @keydown="emit('keydown', $event)"
    />

    <span v-if="$slots['trailing']" class="absolute right-2.5 flex items-center">
      <slot name="trailing" />
    </span>
  </div>
</template>
