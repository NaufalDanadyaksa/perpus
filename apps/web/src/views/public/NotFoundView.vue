<script setup lang="ts">
import { ArrowLeft, BookX } from 'lucide-vue-next';
import { RouterLink } from 'vue-router';
import BaseButton from '@/components/ui/BaseButton.vue';

withDefaults(
  defineProps<{
    title?: string;
    description?: string;
  }>(),
  {
    title: 'Halaman tidak ditemukan',
    description: 'Alamat yang Anda tuju tidak tersedia atau sudah dipindahkan.',
  },
);
</script>

<template>
  <div class="max-w-lg mx-auto py-16 text-center flex flex-col items-center gap-4">
    <div
      class="w-14 h-14 rounded-full bg-surface-container-high text-on-surface-variant flex items-center justify-center"
    >
      <BookX class="w-7 h-7" aria-hidden="true" />
    </div>
    <p class="text-label-md uppercase tracking-wider text-on-surface-variant">Kode 404</p>
    <h1 class="text-display-md text-on-surface">{{ title }}</h1>
    <p class="text-body-lg text-on-surface-variant">
      {{ description }}
    </p>
    <div class="pt-2 flex items-center gap-3">
      <RouterLink to="/books">
        <BaseButton variant="primary">
          <template #icon>
            <ArrowLeft class="w-4 h-4" aria-hidden="true" />
          </template>
          Jelajahi katalog
        </BaseButton>
      </RouterLink>
      <RouterLink to="/">
        <BaseButton variant="secondary">Ke beranda</BaseButton>
      </RouterLink>
    </div>
  </div>
</template>
