<script setup lang="ts">
import { formatDateTimeId, isoToLocalDateId } from '@/utils/date-display';

const props = withDefaults(
  defineProps<{
    value: string | null | undefined;
    withTime?: boolean;
  }>(),
  {
    withTime: false,
  },
);
</script>

<template>
  <span class="tabular whitespace-nowrap">
    {{ props.withTime ? formatDateTimeId(props.value) : isoToLocalDateId(props.value) }}
  </span>
</template>
