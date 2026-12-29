<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { RouterLink } from 'vue-router';
import { useOperatingStore } from '@/stores/operating';

const operating = useOperatingStore();

onMounted(() => {
  operating.startAutoRefresh();
});

const statusText = computed(() => {
  const s = operating.status;
  if (!s) {
    return 'Memuat jadwal';
  }
  if (s.isOpenNow && s.today.closeTime) {
    return `Buka s/d ${s.today.closeTime}`;
  }
  if (s.today.holidayName) {
    return `Libur · ${s.today.holidayName}`;
  }
  return 'Tutup sekarang';
});
</script>

<template>
  <RouterLink
    to="/operating-hours"
    :class="[
      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-label-md transition-colors tabular',
      operating.status?.isOpenNow
        ? 'bg-success-container text-on-success-container hover:opacity-90'
        : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest',
    ]"
  >
    <span
      :class="[
        'w-1.5 h-1.5 rounded-full shrink-0',
        operating.status?.isOpenNow ? 'bg-success' : 'bg-outline',
      ]"
      aria-hidden="true"
    />
    <span>{{ statusText }}</span>
  </RouterLink>
</template>
