<script setup lang="ts">
import { ArrowRight, Construction } from 'lucide-vue-next';
import { computed } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import BaseButton from '@/components/ui/BaseButton.vue';

const route = useRoute();
const title = computed(() =>
  typeof route.meta['title'] === 'string' ? route.meta['title'] : 'Halaman Admin',
);
</script>

<template>
  <div
    class="max-w-lg mx-auto py-14 text-center flex flex-col items-center gap-4 bg-surface-container-lowest p-8 rounded border border-outline-variant/50"
  >
    <div
      class="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center text-primary"
    >
      <Construction class="w-6 h-6" aria-hidden="true" />
    </div>
    <h2 class="text-headline-sm text-on-surface">{{ title }}</h2>
    <p class="text-body-md text-on-surface-variant">
      Halaman ini dijadwalkan pada Fase 14–15. Sementara itu, fitur Counter Pinjam, Counter
      Kembali, dan Daftar Transaksi sudah siap digunakan.
    </p>
    <div class="flex flex-wrap items-center justify-center gap-2.5 pt-2">
      <RouterLink to="/admin/counter/borrow">
        <BaseButton variant="primary" size="sm">
          Counter Pinjam
          <ArrowRight class="w-4 h-4" aria-hidden="true" />
        </BaseButton>
      </RouterLink>
      <RouterLink to="/admin/counter/return">
        <BaseButton variant="secondary" size="sm">Counter Kembali</BaseButton>
      </RouterLink>
      <RouterLink to="/admin/loans">
        <BaseButton variant="secondary" size="sm">Daftar Transaksi</BaseButton>
      </RouterLink>
    </div>
  </div>
</template>
