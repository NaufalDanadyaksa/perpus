<script setup lang="ts">
import type { BookListItemDto, CopyDto } from '@perpus/shared';
import { useDebounceFn } from '@vueuse/core';
import { ArrowLeft, Plus, Search } from 'lucide-vue-next';
import { ref } from 'vue';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import { booksApi } from '@/services/books.api';
import { copiesApi } from '@/services/copies.api';

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
  }>(),
  {
    disabled: false,
  },
);

const emit = defineEmits<{
  select: [copyQrCode: string];
}>();

const query = ref('');
const books = ref<BookListItemDto[]>([]);
const selectedBook = ref<BookListItemDto | null>(null);
const copies = ref<CopyDto[]>([]);
const loading = ref(false);

const searchBooks = useDebounceFn(async () => {
  const term = query.value.trim();
  selectedBook.value = null;
  copies.value = [];
  if (term.length < 2) {
    books.value = [];
    return;
  }
  loading.value = true;
  try {
    const res = await booksApi.list({ search: term, availability: 'available', limit: 6 });
    books.value = res.items;
  } catch {
    books.value = [];
  } finally {
    loading.value = false;
  }
}, 300);

async function pickBook(book: BookListItemDto): Promise<void> {
  selectedBook.value = book;
  loading.value = true;
  try {
    const res = await copiesApi.listByBook(book.id, { status: 'AVAILABLE', limit: 25 });
    copies.value = res.items;
  } catch {
    copies.value = [];
  } finally {
    loading.value = false;
  }
}

function selectCopy(copy: CopyDto): void {
  emit('select', copy.qrCode);
  selectedBook.value = null;
  copies.value = [];
  books.value = [];
  query.value = '';
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <BaseInput
      v-model="query"
      has-leading-icon
      :disabled="props.disabled"
      placeholder="Cari judul buku untuk memilih eksemplar tersedia..."
      aria-label="Cari buku manual"
      @update:model-value="searchBooks"
    >
      <template #leading>
        <Search class="w-4 h-4" aria-hidden="true" />
      </template>
    </BaseInput>

    <div
      v-if="selectedBook"
      class="bg-surface-container-low p-3.5 rounded border border-outline-variant flex flex-col gap-2.5"
    >
      <div class="flex items-center justify-between gap-2">
        <p class="text-title-md text-on-surface truncate">{{ selectedBook.title }}</p>
        <button
          type="button"
          class="inline-flex items-center gap-1 text-label-md text-primary hover:underline shrink-0 cursor-pointer"
          @click="selectedBook = null"
        >
          <ArrowLeft class="w-3.5 h-3.5" aria-hidden="true" />
          <span>Ganti judul</span>
        </button>
      </div>

      <p v-if="loading" class="text-body-sm text-on-surface-variant">Memuat eksemplar...</p>
      <p v-else-if="copies.length === 0" class="text-body-sm text-on-surface-variant">
        Tidak ada eksemplar tersedia untuk judul ini.
      </p>
      <div v-else class="flex flex-wrap gap-2">
        <BaseButton
          v-for="copy in copies"
          :key="copy.id"
          variant="secondary"
          size="sm"
          @click="selectCopy(copy)"
        >
          <template #icon>
            <Plus class="w-3.5 h-3.5" aria-hidden="true" />
          </template>
          <QrCodeText :code="copy.qrCode" size="sm" />
        </BaseButton>
      </div>
    </div>

    <div
      v-else-if="query.trim().length >= 2"
      class="bg-surface-container-lowest rounded border border-outline-variant divide-y divide-outline-variant/50 max-h-56 overflow-y-auto"
    >
      <p v-if="loading" class="px-4 py-3 text-body-sm text-on-surface-variant">Mencari buku...</p>
      <p v-else-if="books.length === 0" class="px-4 py-3 text-body-sm text-on-surface-variant">
        Tidak ada judul buku dengan stok tersedia yang cocok.
      </p>
      <button
        v-for="book in books"
        :key="book.id"
        type="button"
        class="w-full text-left px-4 py-2.5 hover:bg-surface-container-low transition-colors flex items-center justify-between gap-3 cursor-pointer"
        @click="pickBook(book)"
      >
        <div class="min-w-0">
          <p class="text-title-md text-on-surface truncate">{{ book.title }}</p>
          <p class="text-body-sm text-on-surface-variant truncate">{{ book.author }}</p>
        </div>
        <span
          class="px-2 py-0.5 rounded-sm bg-success-container text-on-success-container text-label-sm tabular shrink-0"
        >
          Tersedia {{ book.availableCopies }}
        </span>
      </button>
    </div>
  </div>
</template>
