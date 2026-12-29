<script setup lang="ts">
import { ArrowLeft, ShieldAlert } from 'lucide-vue-next';
import { RouterLink } from 'vue-router';
import BaseButton from '@/components/ui/BaseButton.vue';
</script>

<template>
  <div class="max-w-lg mx-auto py-16 text-center flex flex-col items-center gap-4">
    <div
      class="w-14 h-14 rounded-full bg-error-container text-on-error-container flex items-center justify-center"
    >
      <ShieldAlert class="w-7 h-7" aria-hidden="true" />
    </div>
    <p class="text-label-md uppercase tracking-wider text-error">Kode 403</p>
    <h1 class="text-display-md text-on-surface">Akses tidak diizinkan</h1>
    <p class="text-body-lg text-on-surface-variant">
      Akun Anda tidak memiliki hak akses untuk membuka halaman ini.
    </p>
    <div class="pt-2">
      <RouterLink to="/">
        <BaseButton variant="primary">
          <template #icon>
            <ArrowLeft class="w-4 h-4" aria-hidden="true" />
          </template>
          Kembali ke beranda
        </BaseButton>
      </RouterLink>
    </div>
  </div>
</template>
