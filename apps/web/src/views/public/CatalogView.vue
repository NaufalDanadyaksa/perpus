<script setup lang="ts">
import type { BookListItemDto, CategoryDto, PaginatedMeta, RackDto } from '@perpus/shared';
import { useDebounceFn } from '@vueuse/core';
import { Search, SlidersHorizontal } from 'lucide-vue-next';
import { onMounted, ref, watch } from 'vue';
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router';
import BookCard from '@/components/book/BookCard.vue';
import FilterPanel from '@/components/book/FilterPanel.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import { booksApi, type BooksCatalogParams } from '@/services/books.api';
import { categoriesApi } from '@/services/categories.api';
import { racksApi } from '@/services/racks.api';
import { extractApiError } from '@/utils/api-error';

type SortMode = 'newest' | 'title' | 'rating' | 'popular';

const SORT_OPTIONS = [
  { value: 'newest', label: 'Terbaru ditambahkan' },
  { value: 'title', label: 'Judul A–Z' },
  { value: 'rating', label: 'Rating tertinggi' },
  { value: 'popular', label: 'Terpopuler' },
] as const;

const route = useRoute();
const router = useRouter();

const categories = ref<CategoryDto[]>([]);
const racks = ref<RackDto[]>([]);

const search = ref('');
const selectedCategoryIds = ref<string[]>([]);
const rackId = ref('');
const availableOnly = ref(false);
const yearFrom = ref('');
const yearTo = ref('');
const sort = ref<SortMode>('newest');
const page = ref(1);
const limit = ref(12);

const books = ref<BookListItemDto[]>([]);
const meta = ref<PaginatedMeta>({ page: 1, limit: 12, total: 0, totalPages: 1 });
const loading = ref(true);
const error = ref<string | null>(null);
const mobileFiltersOpen = ref(false);

let activeRequest = 0;

function hydrateFromQuery(): void {
  const q = route.query;
  search.value = typeof q['search'] === 'string' ? q['search'] : '';
  selectedCategoryIds.value =
    typeof q['categoryIds'] === 'string' && q['categoryIds'].length > 0
      ? q['categoryIds'].split(',').filter(Boolean)
      : [];
  rackId.value = typeof q['rackId'] === 'string' ? q['rackId'] : '';
  availableOnly.value = q['availability'] === 'available';
  yearFrom.value = typeof q['yearFrom'] === 'string' ? q['yearFrom'] : '';
  yearTo.value = typeof q['yearTo'] === 'string' ? q['yearTo'] : '';
  const rawSort = q['sort'];
  sort.value =
    rawSort === 'title' || rawSort === 'rating' || rawSort === 'popular' ? rawSort : 'newest';
  const parsedPage = Number(q['page']);
  page.value = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
}

function syncUrlQuery(): void {
  const nextQuery: LocationQueryRaw = {};
  if (search.value.trim()) {
    nextQuery['search'] = search.value.trim();
  }
  if (selectedCategoryIds.value.length > 0) {
    nextQuery['categoryIds'] = selectedCategoryIds.value.join(',');
  }
  if (rackId.value) {
    nextQuery['rackId'] = rackId.value;
  }
  if (availableOnly.value) {
    nextQuery['availability'] = 'available';
  }
  if (yearFrom.value.trim()) {
    nextQuery['yearFrom'] = yearFrom.value.trim();
  }
  if (yearTo.value.trim()) {
    nextQuery['yearTo'] = yearTo.value.trim();
  }
  if (sort.value !== 'newest') {
    nextQuery['sort'] = sort.value;
  }
  if (page.value > 1) {
    nextQuery['page'] = String(page.value);
  }
  void router.replace({ query: nextQuery });
}

async function fetchBooks(): Promise<void> {
  const reqId = ++activeRequest;
  loading.value = true;
  error.value = null;

  const params: BooksCatalogParams = {
    page: page.value,
    limit: limit.value,
    sort: sort.value,
    availability: availableOnly.value ? 'available' : 'all',
  };
  if (search.value.trim()) {
    params.search = search.value.trim();
  }
  if (selectedCategoryIds.value.length > 0) {
    params.categoryIds = selectedCategoryIds.value.join(',');
  }
  if (rackId.value) {
    params.rackId = rackId.value;
  }
  const yFrom = Number(yearFrom.value);
  if (yearFrom.value.trim() && Number.isInteger(yFrom) && yFrom >= 1000) {
    params.yearFrom = yFrom;
  }
  const yTo = Number(yearTo.value);
  if (yearTo.value.trim() && Number.isInteger(yTo) && yTo >= 1000) {
    params.yearTo = yTo;
  }

  try {
    const res = await booksApi.list(params);
    if (reqId !== activeRequest) {
      return;
    }
    books.value = res.items;
    meta.value = res.meta;
  } catch (err) {
    if (reqId !== activeRequest) {
      return;
    }
    error.value = extractApiError(err).message;
  } finally {
    if (reqId === activeRequest) {
      loading.value = false;
    }
  }
}

const debouncedApply = useDebounceFn(() => {
  page.value = 1;
  syncUrlQuery();
  void fetchBooks();
}, 300);

function applyFilterNow(): void {
  page.value = 1;
  syncUrlQuery();
  void fetchBooks();
}

function resetFilters(): void {
  search.value = '';
  selectedCategoryIds.value = [];
  rackId.value = '';
  availableOnly.value = false;
  yearFrom.value = '';
  yearTo.value = '';
  sort.value = 'newest';
  page.value = 1;
  mobileFiltersOpen.value = false;
  syncUrlQuery();
  void fetchBooks();
}

function onPageChange(nextPage: number): void {
  page.value = nextPage;
  syncUrlQuery();
  void fetchBooks();
}

function onLimitChange(nextLimit: number): void {
  limit.value = nextLimit;
  page.value = 1;
  syncUrlQuery();
  void fetchBooks();
}

watch(
  () => route.query,
  () => {
    hydrateFromQuery();
  },
);

onMounted(async () => {
  hydrateFromQuery();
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
    <header class="flex flex-col gap-1.5">
      <h1 class="text-display-md text-on-surface">Katalog buku perpustakaan</h1>
      <p class="text-body-md text-on-surface-variant">
        Cari berdasarkan judul, penulis, ISBN, kategori, lokasi rak, atau ketersediaan eksemplar.
      </p>
    </header>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <!-- Desktop Filter Sidebar -->
      <div class="hidden lg:block lg:col-span-3">
        <FilterPanel
          :categories="categories"
          :racks="racks"
          :selected-category-ids="selectedCategoryIds"
          :rack-id="rackId"
          :available-only="availableOnly"
          :year-from="yearFrom"
          :year-to="yearTo"
          @update:selected-category-ids="
            selectedCategoryIds = $event;
            applyFilterNow();
          "
          @update:rack-id="
            rackId = $event;
            applyFilterNow();
          "
          @update:available-only="
            availableOnly = $event;
            applyFilterNow();
          "
          @update:year-from="
            yearFrom = $event;
            debouncedApply();
          "
          @update:year-to="
            yearTo = $event;
            debouncedApply();
          "
          @reset="resetFilters"
        />
      </div>

      <!-- Main Catalog Column -->
      <div class="lg:col-span-9 flex flex-col gap-5">
        <div
          class="bg-surface-container-lowest p-4 rounded border border-outline-variant/50 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
        >
          <div class="flex-1">
            <BaseInput
              v-model="search"
              type="search"
              has-leading-icon
              placeholder="Cari judul, penulis, ISBN, penerbit..."
              aria-label="Cari katalog buku"
              @update:model-value="debouncedApply"
            >
              <template #leading>
                <Search class="w-4 h-4" aria-hidden="true" />
              </template>
            </BaseInput>
          </div>

          <div class="flex items-center gap-2.5">
            <div class="w-full sm:w-48">
              <BaseSelect
                :model-value="sort"
                :options="SORT_OPTIONS"
                aria-label="Urutkan katalog"
                @update:model-value="
                  sort = $event as SortMode;
                  applyFilterNow();
                "
              />
            </div>

            <div class="lg:hidden">
              <BaseButton variant="secondary" @click="mobileFiltersOpen = true">
                <template #icon>
                  <SlidersHorizontal class="w-4 h-4" aria-hidden="true" />
                </template>
                Filter
              </BaseButton>
            </div>
          </div>
        </div>

        <div class="flex items-center justify-between text-body-sm text-on-surface-variant tabular">
          <span>Ditemukan {{ meta.total }} judul buku</span>
        </div>

        <ErrorState v-if="error" :message="error" @retry="fetchBooks" />

        <div
          v-else-if="loading"
          class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5"
        >
          <div
            v-for="n in 8"
            :key="n"
            class="bg-surface-container-lowest p-4 rounded border border-outline-variant/40 flex flex-col gap-3"
          >
            <SkeletonBlock class-name="aspect-[2/3] w-full" />
            <SkeletonBlock class-name="h-4 w-3/4" />
            <SkeletonBlock class-name="h-3 w-1/2" />
          </div>
        </div>

        <EmptyState
          v-else-if="books.length === 0"
          title="Tidak ada buku yang cocok"
          description="Coba ubah kata kunci pencarian atau longgarkan filter kategori dan tahun terbit."
        >
          <template #action>
            <BaseButton variant="secondary" @click="resetFilters">Reset semua filter</BaseButton>
          </template>
        </EmptyState>

        <template v-else>
          <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            <BookCard v-for="book in books" :key="book.id" :book="book" />
          </div>

          <PaginationBar
            :meta="meta"
            @update:page="onPageChange"
            @update:limit="onLimitChange"
          />
        </template>
      </div>
    </div>

    <!-- Mobile Filter Modal -->
    <BaseModal
      :open="mobileFiltersOpen"
      title="Filter Katalog"
      max-width-class="max-w-md"
      @close="mobileFiltersOpen = false"
    >
      <FilterPanel
        :categories="categories"
        :racks="racks"
        :selected-category-ids="selectedCategoryIds"
        :rack-id="rackId"
        :available-only="availableOnly"
        :year-from="yearFrom"
        :year-to="yearTo"
        @update:selected-category-ids="
          selectedCategoryIds = $event;
          applyFilterNow();
        "
        @update:rack-id="
          rackId = $event;
          applyFilterNow();
        "
        @update:available-only="
          availableOnly = $event;
          applyFilterNow();
        "
        @update:year-from="
          yearFrom = $event;
          debouncedApply();
        "
        @update:year-to="
          yearTo = $event;
          debouncedApply();
        "
        @reset="resetFilters"
      />
      <template #footer>
        <BaseButton variant="primary" full-width @click="mobileFiltersOpen = false">
          Terapkan filter
        </BaseButton>
      </template>
    </BaseModal>
  </div>
</template>
