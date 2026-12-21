<script setup lang="ts">
import { X } from 'lucide-vue-next';
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    description?: string;
    maxWidthClass?: string;
    printOnly?: boolean;
  }>(),
  {
    maxWidthClass: 'max-w-lg',
    printOnly: false,
  },
);

const emit = defineEmits<{
  close: [];
}>();

const titleId = `modal-title-${useId()}`;
const dialogRef = ref<HTMLElement | null>(null);
let previouslyFocused: HTMLElement | null = null;
let addedPrintOnlyClass = false;

function syncPrintOnlyBodyClass(active: boolean): void {
  if (typeof document === 'undefined') {
    return;
  }
  if (active && !addedPrintOnlyClass) {
    document.body.classList.add('has-print-only-modal');
    addedPrintOnlyClass = true;
  } else if (!active && addedPrintOnlyClass) {
    document.body.classList.remove('has-print-only-modal');
    addedPrintOnlyClass = false;
  }
}

function handleKeydown(event: KeyboardEvent): void {
  if (!props.open) {
    return;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    emit('close');
    return;
  }
  if (event.key === 'Tab' && dialogRef.value) {
    const focusables = dialogRef.value.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (focusables.length === 0) {
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first && last) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last && first) {
      event.preventDefault();
      first.focus();
    }
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    if (typeof document === 'undefined') {
      return;
    }
    if (isOpen) {
      previouslyFocused = document.activeElement as HTMLElement | null;
      document.addEventListener('keydown', handleKeydown);
      await nextTick();
      const firstInput = dialogRef.value?.querySelector<HTMLElement>(
        'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])',
      );
      (firstInput ?? dialogRef.value)?.focus();
    } else {
      document.removeEventListener('keydown', handleKeydown);
      previouslyFocused?.focus?.();
      previouslyFocused = null;
    }
  },
  { immediate: true },
);

watch(
  () => [props.open, props.printOnly] as const,
  ([isOpen, isPrintOnly]) => {
    syncPrintOnlyBodyClass(isOpen && isPrintOnly);
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  syncPrintOnlyBodyClass(false);
  if (typeof document !== 'undefined') {
    document.removeEventListener('keydown', handleKeydown);
  }
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="props.open"
      :data-print-only="props.printOnly ? 'true' : undefined"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-inverse-surface/45 print:static print:p-0 print:bg-transparent"
      @mousedown.self="emit('close')"
    >
      <div
        ref="dialogRef"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
        :class="[
          'w-full bg-surface-container-lowest rounded-md border border-outline-variant/60 p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto focus:outline-none print:max-w-none print:max-h-none print:overflow-visible print:border-0 print:p-0 print:bg-[#FFFFFF]',
          props.maxWidthClass,
        ]"
      >
        <header class="flex items-start justify-between gap-4 print:hidden">
          <div class="flex flex-col gap-1">
            <h2 :id="titleId" class="text-headline-sm text-on-surface">
              {{ props.title }}
            </h2>
            <p v-if="props.description" class="text-body-sm text-on-surface-variant">
              {{ props.description }}
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup dialog"
            class="w-8 h-8 rounded-sm inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low transition-colors cursor-pointer"
            @click="emit('close')"
          >
            <X class="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div>
          <slot />
        </div>

        <footer
          v-if="$slots['footer']"
          class="pt-3 border-t border-outline-variant/50 flex items-center justify-end gap-2.5 print:hidden"
        >
          <slot name="footer" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>
