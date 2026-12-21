<script setup lang="ts">
import type { ChatBookCardDto } from '@perpus/shared';
import { BookOpen, ChevronRight } from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';

const props = defineProps<{
  book: ChatBookCardDto;
}>();

const emit = defineEmits<{
  navigate: [];
}>();

const imageFailed = ref(false);

watch(
  () => props.book.coverUrl,
  () => {
    imageFailed.value = false;
  },
);

const stockBadge = computed(() => {
  if (props.book.availableCopies <= 0) {
    return {
      label: 'Stok habis',
      classes: 'bg-surface-container-high text-on-surface-variant',
    };
  }
  if (props.book.availableCopies === 1) {
    return {
      label: 'Sisa 1',
      classes: 'bg-warning-container text-on-warning-container',
    };
  }
  return {
    label: `Tersedia ${String(props.book.availableCopies)}`,
    classes: 'bg-success-container text-on-success-container',
  };
});
</script>

<template>
  <RouterLink
    :to="`/books/${props.book.id}`"
    class="group flex items-center gap-3 p-2.5 rounded-md bg-surface-container-lowest border border-outline-variant/60 hover:border-primary/50 hover:bg-surface-container-low transition-colors focus-visible:outline-2 focus-visible:outline-primary"
    @click="emit('navigate')"
  >
    <div
      class="w-11 h-16 shrink-0 rounded-sm overflow-hidden bg-surface-container border border-outline-variant/40 flex items-center justify-center"
    >
      <img
        v-if="props.book.coverUrl && !imageFailed"
        :src="props.book.coverUrl"
        :alt="props.book.title"
        loading="lazy"
        class="w-full h-full object-cover"
        @error="imageFailed = true"
      />
      <BookOpen v-else class="w-4 h-4 text-on-surface-variant/75" aria-hidden="true" />
    </div>

    <div class="min-w-0 flex-1 flex flex-col gap-0.5">
      <p
        class="text-label-lg font-semibold text-on-surface group-hover:text-primary transition-colors line-clamp-1"
      >
        {{ props.book.title }}
      </p>
      <p class="text-body-sm text-on-surface-variant line-clamp-1">
        {{ props.book.author }}
      </p>
      <div class="flex flex-wrap items-center gap-1.5 pt-1">
        <span
          :class="[
            'inline-flex items-center px-1.5 py-0.5 rounded-sm text-label-sm tabular',
            stockBadge.classes,
          ]"
        >
          {{ stockBadge.label }}
        </span>
        <span
          v-if="props.book.rackCode"
          class="inline-flex items-center px-1.5 py-0.5 rounded-sm bg-surface-container text-on-surface-variant font-mono text-label-sm"
        >
          Rak {{ props.book.rackCode }}
        </span>
      </div>
    </div>

    <ChevronRight
      class="w-4 h-4 text-on-surface-variant/70 group-hover:text-primary shrink-0 transition-colors"
      aria-hidden="true"
    />
  </RouterLink>
</template>
