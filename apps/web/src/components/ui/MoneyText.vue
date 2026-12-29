<script setup lang="ts">
import { formatRupiah } from '@perpus/shared';

const props = defineProps<{
  amount: number;
}>();
</script>

<template>
  <span class="tabular whitespace-nowrap">{{ formatRupiah(props.amount) }}</span>
</template>
