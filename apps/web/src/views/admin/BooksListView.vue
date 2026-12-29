<script setup lang="ts">
import type { BookListItemDto, CategoryDto, PaginatedMeta, RackDto } from '@perpus/shared';
import { useDebounceFn } from '@vueuse/core';
import { Pencil, Plus, Search, Settings2, Star } from 'lucide-vue-next';
import { onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import BookCover from '@/components/book/BookCover.vue';
import StockBadge from '@/components/book/StockBadge.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import DataTable, { type TableColumn } from '@/components/ui/DataTable.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import { booksApi, type BooksCatalogParams } from '@/services/books.api';
import { categoriesApi } from '@/services/categories.api';
import { racksApi } from '@/services/racks.api';
import { extractApiError } from '@/utils/api-error';

const COLUMNS: ReadonlyArray<TableColumn> = [
  { key: 'title', label: 'Buku' },
  { key: 'categories', label: 'Kategori' },
  { key: 'rack', label: 'Rak' },
  { key: 'copies', label: 'Eksemplar' },
  { key: 'rating', label: 'Rating', align: 'right' },
  { key: 'actions', label: 'Aksi', align: 'right' },
];

const rows = ref<BookListItemDto[]>([]);
const meta = ref<PaginatedMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
const categories = ref<CategoryDto[]>([]);
const racks = ref<RackDto[]>([]);

const search = ref('');
const categoryId = ref('');
const rackId = ref('');
const page = ref(1);
const limit = ref(20);
const loading = ref(true);
const error = ref<string | null>(null);

async function fetchBooks(): Promise<void> {
  loading.value = true;
  error.value = null;
  const params: BooksCatalogParams = {
    page: page.value,
    limit: limit.value,
    sort: 'newest',
  };
  if (search.value.trim()) {
    params.search = search.value.trim();
  }
  if (categoryId.value) {
    params.categoryIds = categoryId.value;
  }
  if (rackId.value) {
    params.rackId = rackId.value;
  }

  try {
    const res = await booksApi.list(params);
    rows.value = res.items;
    meta.value = res.meta;
  } catch (err) {
    error.value = extractApiError(err).message;
  } finally {
    loading.value = false;
  }
}

const debouncedFetch = useDebounceFn(() => {
  page.value = 1;
  void fetchBooks();
}, 300);

onMounted(async () => {
  void fetchBooks();
  const [catRes, rackRes] = await Promise.all([
    categoriesApi.list({ all: true }).catch(() => ({ items: [] })),
    racksApi.list({ all: true }).catch(() => ({ items: [] })),
  ]);
  categories.value = catRes.items;
  racks.value = rackRes.items;
});
</script>

<template>
  <div class="flex flex-col gap-6">
    <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h2 class="text-headline-lg text-on-surface">Master buku &amp; eksemplar</h2>
        <p class="text-body-md text-on-surface-variant">
          Kelola data bibliografi, unggah sampul, tambah eksemplar QR, dan cetak label rak.
        </p>
      </div>
      <RouterLink to="/admin/books/new">
        <BaseButton variant="primary">
          <template #icon>
            <Plus class="w-4 h-4" aria-hidden="true" />
          </template>
          Tambah buku
        </BaseButton>
      </RouterLink>
    </header>

    <div
      class="bg-surface-container-lowest p-4 rounded border border-outline-variant/50 grid grid-cols-1 md:grid-cols-12 gap-3"
    >
      <div class="md:col-span-6">
        <BaseInput
          v-model="search"
          type="search"
          has-leading-icon
          placeholder="Cari judul, penulis, ISBN, penerbit..."
          aria-label="Cari master buku"
          @update:model-value="debouncedFetch"
        >
          <template #leading>
            <Search class="w-4 h-4" aria-hidden="true" />
          </template>
        </BaseInput>
      </div>
      <div class="md:col-span-3">
        <BaseSelect
          v-model="categoryId"
          placeholder="Semua kategori"
          :options="categories.map((c) => ({ value: c.id, label: c.name }))"
          aria-label="Filter kategori"
          @update:model-value="
            page = 1;
            fetchBooks();
          "
        />
      </div>
      <div class="md:col-span-3">
        <BaseSelect
          v-model="rackId"
          placeholder="Semua rak"
          :options="racks.map((r) => ({ value: r.id, label: `${r.code} — ${r.name}` }))"
          aria-label="Filter rak"
          @update:model-value="
            page = 1;
            fetchBooks();
          "
        />
      </div>
    </div>

    <DataTable
      :columns="COLUMNS"
      :rows="rows"
      :loading="loading"
      :error="error"
      empty-title="Belum ada buku terdaftar"
      empty-description="Tambahkan judul buku baru untuk mulai mencatat eksemplar perpustakaan."
      @retry="fetchBooks"
    >
      <template #cell-title="{ row }">
        <div class="flex items-center gap-3">
          <div class="w-10 shrink-0">
            <BookCover :src="row.coverUrl" :alt="row.title" />
          </div>
          <div class="min-w-0">
            <RouterLink
              :to="`/admin/books/${row.id}`"
              class="text-title-md text-on-surface hover:text-primary block truncate max-w-xs"
            >
              {{ row.title }}
            </RouterLink>
            <span class="text-body-sm text-on-surface-variant block truncate max-w-xs">
              {{ row.author }}<template v-if="row.publishYear"> · {{ row.publishYear }}</template>
            </span>
          </div>
        </div>
      </template>

      <template #cell-categories="{ row }">
        <div class="flex flex-wrap gap-1 max-w-48">
          <span
            v-for="cat in row.categories"
            :key="cat.id"
            class="px-2 py-0.5 rounded-sm bg-surface-container-high text-on-surface-variant text-label-sm"
          >
            {{ cat.name }}
          </span>
          <span v-if="row.categories.length === 0" class="text-outline">—</span>
        </div>
      </template>

      <template #cell-rack="{ row }">
        <span
          v-if="row.rack"
          class="font-mono text-mono-sm bg-surface-container px-2 py-0.5 rounded-sm text-on-surface-variant"
        >
          {{ row.rack.code }}
        </span>
        <span v-else class="text-outline">—</span>
      </template>

      <template #cell-copies="{ row }">
        <div class="flex flex-col gap-1 items-start">
          <StockBadge :available-copies="row.availableCopies" :total-copies="row.totalCopies" />
          <span class="text-label-sm text-on-surface-variant tabular">
            Total {{ row.totalCopies }} eksemplar
          </span>
        </div>
      </template>

      <template #cell-rating="{ row }">
        <span class="inline-flex items-center gap-1 tabular">
          <Star class="w-3.5 h-3.5 fill-warning text-warning" aria-hidden="true" />
          <span class="text-label-md text-on-surface">
            {{ row.reviewCount > 0 ? row.averageRating.toFixed(1) : '—' }}
          </span>
          <span class="text-label-sm text-outline">({{ row.reviewCount }})</span>
        </span>
      </template>

      <template #cell-actions="{ row }">
        <div class="inline-flex items-center gap-1.5">
          <RouterLink :to="`/admin/books/${row.id}/edit`">
            <BaseButton variant="ghost" size="sm">
              <template #icon>
                <Pencil class="w-3.5 h-3.5" aria-hidden="true" />
              </template>
              Edit
            </BaseButton>
          </RouterLink>
          <RouterLink :to="`/admin/books/${row.id}`">
            <BaseButton variant="secondary" size="sm">
              <template #icon>
                <Settings2 class="w-3.5 h-3.5" aria-hidden="true" />
              </template>
              Eksemplar &amp; QR
            </BaseButton>
          </RouterLink>
        </div>
      </template>
    </DataTable>

    <PaginationBar
      :meta="meta"
      @update:page="
        page = $event;
        fetchBooks();
      "
      @update:limit="
        limit = $event;
        page = 1;
        fetchBooks();
      "
    />
  </div>
</template>
