<script setup lang="ts">
import { computed, useId } from 'vue';

const props = defineProps<{
  label?: string;
  fieldId?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  srOnlyLabel?: boolean;
}>();

const generatedId = useId();
const resolvedId = computed(() => props.fieldId ?? `field-${generatedId}`);
const describedBy = computed(() => {
  if (props.error) {
    return `${resolvedId.value}-error`;
  }
  if (props.hint) {
    return `${resolvedId.value}-hint`;
  }
  return undefined;
});
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <label
      v-if="props.label"
      :for="resolvedId"
      :class="props.srOnlyLabel ? 'sr-only' : 'text-label-md text-on-surface flex items-center gap-1'"
    >
      <span>{{ props.label }}</span>
      <span v-if="props.required" class="text-error" aria-hidden="true">*</span>
    </label>

    <slot :id="resolvedId" :described-by="describedBy" :invalid="Boolean(props.error)" />

    <p
      v-if="props.error"
      :id="`${resolvedId}-error`"
      role="alert"
      class="text-body-sm text-error"
    >
      {{ props.error }}
    </p>
    <p
      v-else-if="props.hint"
      :id="`${resolvedId}-hint`"
      class="text-body-sm text-on-surface-variant"
    >
      {{ props.hint }}
    </p>
  </div>
</template>
