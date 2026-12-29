<script setup lang="ts">
import { Loader2 } from 'lucide-vue-next';
import { computed } from 'vue';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'icon';
export type ButtonSize = 'sm' | 'md' | 'lg';

const props = withDefaults(
  defineProps<{
    variant?: ButtonVariant;
    size?: ButtonSize;
    type?: 'button' | 'submit' | 'reset';
    loading?: boolean;
    disabled?: boolean;
    fullWidth?: boolean;
  }>(),
  {
    variant: 'primary',
    size: 'md',
    type: 'button',
    loading: false,
    disabled: false,
    fullWidth: false,
  },
);

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-container',
  secondary:
    'bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low',
  ghost: 'text-primary hover:bg-surface-variant/40',
  danger: 'bg-error text-on-error hover:opacity-90',
  icon: 'w-10 h-10 p-0 bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-label-md gap-1.5',
  md: 'px-5 py-2.5 text-label-lg gap-2',
  lg: 'px-6 py-3 text-label-lg gap-2.5',
};

const isDisabled = computed(() => props.disabled || props.loading);

const classes = computed(() => {
  const base =
    'inline-flex items-center justify-center rounded font-medium transition-colors duration-120 ease-out select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

  if (isDisabled.value) {
    const sizePart = props.variant === 'icon' ? 'w-10 h-10 p-0' : SIZE_CLASSES[props.size];
    const widthPart = props.fullWidth ? 'w-full' : '';
    return `${base} ${sizePart} ${widthPart} bg-surface-container-highest text-on-surface-variant opacity-65 cursor-not-allowed`;
  }

  const sizePart = props.variant === 'icon' ? '' : SIZE_CLASSES[props.size];
  const widthPart = props.fullWidth ? 'w-full' : '';
  return `${base} ${VARIANT_CLASSES[props.variant]} ${sizePart} ${widthPart} cursor-pointer`;
});
</script>

<template>
  <button :type="props.type" :disabled="isDisabled" :class="classes">
    <Loader2 v-if="props.loading" class="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
    <slot v-else name="icon" />
    <slot />
  </button>
</template>
