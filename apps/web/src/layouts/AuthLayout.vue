<script setup lang="ts">
import { ArrowLeft, Library } from 'lucide-vue-next';
import { RouterLink } from 'vue-router';
import { useSettingsStore } from '@/stores/settings';

const settings = useSettingsStore();
</script>

<template>
  <div
    class="min-h-screen bg-surface-container-low text-on-surface flex flex-col justify-between p-4 sm:p-8"
  >
    <header class="max-w-5xl w-full mx-auto flex items-center justify-between">
      <RouterLink to="/" class="inline-flex items-center gap-2.5 group">
        <span
          class="w-9 h-9 rounded bg-primary text-on-primary inline-flex items-center justify-center"
        >
          <Library class="w-5 h-5" aria-hidden="true" />
        </span>
        <span
          class="font-serif text-2xl text-on-surface group-hover:text-primary transition-colors"
        >
          {{ settings.libraryName }}
        </span>
      </RouterLink>

      <RouterLink
        to="/books"
        class="inline-flex items-center gap-1.5 text-label-lg text-on-surface-variant hover:text-primary transition-colors"
      >
        <ArrowLeft class="w-4 h-4" aria-hidden="true" />
        <span>Kembali ke katalog</span>
      </RouterLink>
    </header>

    <main class="w-full max-w-md mx-auto my-8">
      <slot />
    </main>

    <footer class="text-center text-body-sm text-on-surface-variant">
      {{ settings.libraryName }} · {{ settings.libraryAddress }}
    </footer>
  </div>
</template>
