<script setup lang="ts">
import type { BookListItemDto } from '@perpus/shared';
import { Star } from 'lucide-vue-next';
import { RouterLink } from 'vue-router';
import BookCover from './BookCover.vue';
import StockBadge from './StockBadge.vue';

defineProps<{
  book: BookListItemDto;
  reason?: string;
}>();
</script>

<template>
  <RouterLink
    :to="`/books/${book.id}`"
    class="group bg-surface-container-lowest p-4 rounded flex flex-col justify-between gap-3 h-full border border-outline-variant/30 hover:bg-surface-container-low hover:-translate-y-1 transition-[transform,background-color] duration-200 focus-visible:outline-2 focus-visible:outline-primary"
  >
    <div class="flex flex-col gap-3">
      <div class="aspect-[2/3] w-full bg-surface-container overflow-hidden rounded-sm">
        <BookCover
          :src="book.coverUrl"
          :alt="book.title"
          size-class="w-full h-full group-hover:scale-[1.03] transition-transform duration-200 border-0"
        />
      </div>

      <div class="flex items-center justify-between gap-2">
        <span class="text-label-sm text-on-surface-variant truncate">
          {{ book.categories[0]?.name ?? 'Koleksi Umum' }}
        </span>
        <span
          v-if="book.rack"
          class="font-mono text-mono-sm bg-surface-container px-1.5 py-0.5 rounded-sm text-on-surface-variant tabular shrink-0"
        >
          Rak {{ book.rack.code }}
        </span>
      </div>

      <header class="flex flex-col gap-0.5">
        <h3
          class="text-title-md text-on-surface group-hover:text-primary transition-colors line-clamp-2"
        >
          {{ book.title }}
        </h3>
        <p class="text-body-sm text-on-surface-variant truncate">
          {{ book.author }}<template v-if="book.publishYear"> · {{ book.publishYear }}</template>
        </p>
        <p
          v-if="reason"
          class="text-label-sm text-secondary mt-1 line-clamp-2"
        >
          {{ reason }}
        </p>
      </header>
    </div>

    <div class="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/40">
      <StockBadge :available-copies="book.availableCopies" :total-copies="book.totalCopies" />

      <span class="inline-flex items-center gap-1 tabular">
        <Star class="w-3.5 h-3.5 fill-warning text-warning" aria-hidden="true" />
        <span class="text-label-md text-on-surface">
          {{ book.reviewCount > 0 ? book.averageRating.toFixed(1) : '—' }}
        </span>
      </span>
    </div>
  </RouterLink>
</template>
