<script setup lang="ts">
import { CircleAlert, CircleCheck, Info, TriangleAlert, X, type LucideIcon } from 'lucide-vue-next';
import { useToastStore, type ToastVariant } from '@/stores/toast';

const toast = useToastStore();

interface ToastVisual {
  container: string;
  iconColor: string;
  icon: LucideIcon;
}

const TOAST_VISUALS: Record<ToastVariant, ToastVisual> = {
  success: {
    container: 'bg-surface-container-lowest border-success/45',
    iconColor: 'text-success',
    icon: CircleCheck,
  },
  error: {
    container: 'bg-surface-container-lowest border-error/50',
    iconColor: 'text-error',
    icon: CircleAlert,
  },
  warning: {
    container: 'bg-surface-container-lowest border-warning/50',
    iconColor: 'text-warning',
    icon: TriangleAlert,
  },
  info: {
    container: 'bg-surface-container-lowest border-secondary/45',
    iconColor: 'text-secondary',
    icon: Info,
  },
};
</script>

<template>
  <Teleport to="body">
    <div
      aria-live="polite"
      class="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 w-full max-w-sm px-4 sm:px-0 pointer-events-none print:hidden"
    >
      <article
        v-for="item in toast.items"
        :key="item.id"
        role="status"
        :class="[
          'pointer-events-auto rounded border p-4 flex items-start gap-3 transition-all',
          TOAST_VISUALS[item.type].container,
        ]"
      >
        <component
          :is="TOAST_VISUALS[item.type].icon"
          :class="['w-5 h-5 shrink-0 mt-0.5', TOAST_VISUALS[item.type].iconColor]"
          aria-hidden="true"
        />
        <div class="flex-1 min-w-0">
          <p class="text-title-md text-on-surface">{{ item.title }}</p>
          <p v-if="item.message" class="text-body-sm text-on-surface-variant mt-0.5 break-words">
            {{ item.message }}
          </p>
        </div>
        <button
          type="button"
          aria-label="Tutup pemberitahuan"
          class="text-on-surface-variant hover:text-on-surface p-0.5 rounded-sm cursor-pointer"
          @click="toast.dismiss(item.id)"
        >
          <X class="w-4 h-4" aria-hidden="true" />
        </button>
      </article>
    </div>
  </Teleport>
</template>
