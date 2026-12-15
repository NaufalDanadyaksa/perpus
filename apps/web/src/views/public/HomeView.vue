<script setup lang="ts">
import {
  DAY_OF_WEEK_LABEL,
  formatDateId,
  type BookListItemDto,
  type CategoryDto,
  type PaginatedMeta,
  type RackDto,
  type RecommendationDto,
} from '@perpus/shared';
import { useDebounceFn } from '@vueuse/core';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Library,
  Search,
  SearchX,
  SlidersHorizontal,
  Star,
} from 'lucide-vue-next';
import { computed, onMounted, ref } from 'vue';
import { RouterLink, useRouter, type LocationQueryRaw } from 'vue-router';
import BookCard from '@/components/book/BookCard.vue';
import BookCover from '@/components/book/BookCover.vue';
import StockBadge from '@/components/book/StockBadge.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import { booksApi, type BooksCatalogParams } from '@/services/books.api';
import { categoriesApi } from '@/services/categories.api';
import { racksApi } from '@/services/racks.api';
import { recommendationsApi } from '@/services/recommendations.api';
import { useAuthStore } from '@/stores/auth';
import { useOperatingStore } from '@/stores/operating';
import { useSettingsStore } from '@/stores/settings';
import { extractApiError } from '@/utils/api-error';

type SortMode = 'popular' | 'rating' | 'newest' | 'title';

const HERO_ILLUSTRATION_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrBkD1Cub_J_VjDrhr5Wl-DuryixymYroJ0gZ6LapCLBKKaXIDc4k7w-WCOV0jXgU-yIPqZhe5wuS64enMOHZ5Iqle9jQR8eGcbE73xke31pZ3Cmd31mZ2B4_OnYoL0PIIQfR9q_VpgzhhmRQvxeh6Xua9oQ8pXq6tvYglgG5gAiH_SWZf-xkJkQVNB_BnWbjpxD_UiwBK_jOFUjFmh-Jga2RFS5gHkLC34LdItiGip8NUkv6Pgl94vmbVWDbiU6WO5N';

const auth = useAuthStore();
const settings = useSettingsStore();
const operating = useOperatingStore();
const router = useRouter();

const heroImgFailed = ref(false);

// Recommendations (Top 3 horizontal featured cards, matching design/home.html)
const recommendations = ref<RecommendationDto[]>([]);
const recLoading = ref(true);
const recError = ref<string | null>(null);

// Inline Catalog & Filter Section (matching design/home.html)
const categories = ref<CategoryDto[]>([]);
const racks = ref<RackDto[]>([]);

const searchQuery = ref('');
const selectedCategoryId = ref('');
const selectedRackId = ref('');
const availableOnly = ref(false);
const sortBy = ref<SortMode>('popular');
const page = ref(1);
const limit = ref(9);

const catalogBooks = ref<BookListItemDto[]>([]);
const catalogMeta = ref<PaginatedMeta>({ page: 1, limit: 9, total: 0, totalPages: 1 });
const totalCatalogBooks = ref<number | null>(null);
const catalogLoading = ref(true);
const catalogError = ref<string | null>(null);

let activeCatalogRequest = 0;

const todayScheduleLabel = computed(() => {
  const s = operating.status;
  if (!s) {
    return 'Memuat jadwal layanan...';
  }
  const dayName = DAY_OF_WEEK_LABEL[s.today.dayOfWeek] ?? '';
  if (s.today.holidayName) {
    return `${dayName}, Libur (${s.today.holidayName})`;
  }
  if (s.today.isOpen && s.today.openTime && s.today.closeTime) {
    return `${dayName}, ${s.today.openTime}–${s.today.closeTime} WIB`;
  }
  return `${dayName}, Tutup`;
});

const nextHolidayLabel = computed(() => {
  const first = operating.upcomingHolidays[0];
  if (!first) {
    return null;
  }
  return `Libur: ${formatDateId(first.date)}`;
});

async function loadRecommendations(): Promise<void> {
  recLoading.value = true;
  recError.value = null;
  try {
    recommendations.value = await recommendationsApi.list(3);
  } catch (err) {
    recError.value = extractApiError(err).message;
  } finally {
    recLoading.value = false;
  }
}

async function fetchCatalog(): Promise<void> {
  const reqId = ++activeCatalogRequest;
  catalogLoading.value = true;
  catalogError.value = null;

  const params: BooksCatalogParams = {
    page: page.value,
    limit: limit.value,
    sort: sortBy.value,
    availability: availableOnly.value ? 'available' : 'all',
  };
  if (searchQuery.value.trim()) {
    params.search = searchQuery.value.trim();
  }
  if (selectedCategoryId.value) {
    params.categoryIds = selectedCategoryId.value;
  }
  if (selectedRackId.value) {
    params.rackId = selectedRackId.value;
  }

  try {
    const res = await booksApi.list(params);
    if (reqId !== activeCatalogRequest) {
      return;
    }
    catalogBooks.value = res.items;
    catalogMeta.value = res.meta;
    if (
      totalCatalogBooks.value === null &&
      !params.search &&
      !params.categoryIds &&
      !params.rackId &&
      params.availability === 'all'
    ) {
      totalCatalogBooks.value = res.meta.total;
    }
  } catch (err) {
    if (reqId !== activeCatalogRequest) {
      return;
    }
    catalogError.value = extractApiError(err).message;
  } finally {
    if (reqId === activeCatalogRequest) {
      catalogLoading.value = false;
    }
  }
}

const debouncedFetchCatalog = useDebounceFn(() => {
  page.value = 1;
  void fetchCatalog();
}, 280);

function handleHeroSearchSubmit(): void {
  page.value = 1;
  void fetchCatalog();
  const section = document.getElementById('katalog');
  section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function selectCategory(categoryId: string): void {
  selectedCategoryId.value = categoryId;
  page.value = 1;
  void fetchCatalog();
}

function resetFilters(): void {
  searchQuery.value = '';
  selectedCategoryId.value = '';
  selectedRackId.value = '';
  availableOnly.value = false;
  sortBy.value = 'popular';
  page.value = 1;
  void fetchCatalog();
}

function handleCatalogPageChange(nextPage: number): void {
  const query: LocationQueryRaw = {
    page: String(nextPage),
  };
  if (searchQuery.value.trim()) {
    query['search'] = searchQuery.value.trim();
  }
  if (selectedCategoryId.value) {
    query['categoryIds'] = selectedCategoryId.value;
  }
  if (selectedRackId.value) {
    query['rackId'] = selectedRackId.value;
  }
  if (availableOnly.value) {
    query['availability'] = 'available';
  }
  if (sortBy.value !== 'newest') {
    query['sort'] = sortBy.value;
  }
  void router.push({ path: '/books', query });
}

onMounted(async () => {
  operating.startAutoRefresh();
  void loadRecommendations();
  void fetchCatalog();

  const [catRes, rackRes] = await Promise.all([
    categoriesApi.list({ all: true }).catch(() => ({ items: [] })),
    racksApi.list({ all: true }).catch(() => ({ items: [] })),
  ]);
  categories.value = catRes.items;
  racks.value = rackRes.items;
});
</script>

<template>
  <div class="flex flex-col">
    <!-- Editorial Search Hero (matching design/home.html) -->
    <section id="beranda" class="bg-surface-container-low border-b border-outline-variant/60">
      <div
        class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center"
      >
        <div class="lg:col-span-6 flex flex-col gap-5 animate-fade-up">
          <div class="flex items-center gap-2 text-on-surface-variant">
            <BookOpen class="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span class="text-label-md tabular">
              Perpustakaan Digital &amp; Sirkulasi Fisik
              <template v-if="totalCatalogBooks !== null">
                · {{ totalCatalogBooks.toLocaleString('id-ID') }} Judul Terkatalog
              </template>
            </span>
          </div>

          <h1 class="text-display-lg text-on-surface text-balance">
            Temukan bacaan berikutnya, cek stok rak secara langsung.
          </h1>

          <p class="text-body-lg text-on-surface-variant max-w-prose text-pretty">
            Telusuri koleksi buku berdasarkan judul, penulis, ISBN, atau lokasi rak, lalu pinjam
            langsung di counter dengan kartu digital QR Anda.
          </p>

          <!-- Search Bar -->
          <form
            class="mt-1 flex flex-col sm:flex-row gap-3"
            @submit.prevent="handleHeroSearchSubmit"
          >
            <label class="flex-1 flex flex-col">
              <span class="sr-only">Cari Katalog Buku</span>
              <div class="relative flex items-center">
                <Search
                  class="w-4 h-4 text-on-surface-variant absolute left-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  v-model="searchQuery"
                  type="search"
                  placeholder="Cari judul buku, penulis, ISBN, atau penerbit..."
                  class="w-full pl-11 pr-4 py-3 rounded bg-surface-container-lowest text-on-surface placeholder:text-on-surface-variant/70 border border-outline-variant focus:border-primary focus:ring-1 focus:ring-primary text-body-md transition-colors focus:outline-none"
                  @input="debouncedFetchCatalog"
                />
              </div>
            </label>

            <BaseButton type="submit" variant="primary" size="lg" class="shrink-0">
              Cari Katalog
            </BaseButton>
          </form>

          <!-- Compact Library Hours Strip -->
          <div
            class="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 border-t border-outline-variant/60 text-on-surface-variant text-body-sm tabular"
          >
            <RouterLink
              to="/operating-hours"
              class="inline-flex items-center gap-1.5 text-on-surface hover:text-primary transition-colors"
            >
              <Clock class="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
              <span>{{ todayScheduleLabel }}</span>
            </RouterLink>
            <span>Durasi pinjam {{ settings.publicSettings.loanDurationDays }} hari</span>
            <span>Maks. {{ settings.publicSettings.maxBooksPerMember }} buku</span>
            <RouterLink
              v-if="nextHolidayLabel"
              to="/operating-hours"
              class="text-primary hover:underline"
            >
              {{ nextHolidayLabel }}
            </RouterLink>
          </div>
        </div>

        <!-- Isometric Library Illustration -->
        <div class="lg:col-span-6 flex items-center justify-center animate-fade-up delay-100">
          <div
            v-if="!heroImgFailed"
            class="w-full max-w-xl rounded-lg overflow-hidden"
          >
            <img
              :src="HERO_ILLUSTRATION_URL"
              :alt="`Ilustrasi isometrik ruang baca dan layanan sirkulasi ${settings.libraryName}`"
              class="w-full h-auto object-contain mix-blend-multiply"
              @error="heroImgFailed = true"
            />
          </div>
          <div
            v-else
            class="w-full max-w-xl aspect-[4/3] rounded-lg bg-surface-container border border-outline-variant/50 flex flex-col items-center justify-center gap-3 p-8 text-center text-on-surface-variant"
          >
            <Library class="w-12 h-12 text-primary" aria-hidden="true" />
            <p class="font-serif text-headline-lg text-on-surface">{{ settings.libraryName }}</p>
            <p class="text-body-sm max-w-xs">
              Ruang baca arsip &amp; layanan sirkulasi buku berbasis QR 5 karakter.
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- Rekomendasi Populer / Untukmu Section (3 Horizontal Featured Cards) -->
    <section
      class="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 border-b border-outline-variant/60 animate-fade-up delay-200"
    >
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h2 class="text-headline-lg text-on-surface">
            {{ auth.isMember ? 'Rekomendasi Untukmu' : 'Rekomendasi Populer' }}
          </h2>
          <p class="text-body-md text-on-surface-variant">
            {{
              auth.isMember
                ? 'Disusun dari riwayat bacaan, minat pembaca serupa, dan ulasan terbaik.'
                : 'Dipilih berdasarkan frekuensi peminjaman 30 hari terakhir dan ulasan pembaca.'
            }}
          </p>
        </div>
        <RouterLink
          to="/books"
          class="inline-flex items-center gap-1 text-primary hover:underline text-label-lg shrink-0"
        >
          <span>Lihat semua katalog</span>
          <ArrowRight class="w-4 h-4" aria-hidden="true" />
        </RouterLink>
      </div>

      <ErrorState v-if="recError" :message="recError" @retry="loadRecommendations" />

      <div v-else-if="recLoading" class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <SkeletonBlock v-for="n in 3" :key="n" class-name="h-44 w-full" />
      </div>

      <div
        v-else-if="recommendations.length > 0"
        class="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch"
      >
        <RouterLink
          v-for="rec in recommendations"
          :key="rec.book.id"
          :to="`/books/${rec.book.id}`"
          class="group bg-surface-container-lowest p-5 rounded border border-outline-variant/30 flex gap-4 hover:bg-surface-container-low hover:-translate-y-1 transition-[transform,background-color] duration-200 focus-visible:outline-2 focus-visible:outline-primary"
        >
          <div class="w-24 h-36 overflow-hidden rounded-sm shrink-0 bg-surface-container">
            <BookCover
              :src="rec.book.coverUrl"
              :alt="rec.book.title"
              size-class="w-full h-full group-hover:scale-[1.04] transition-transform duration-200 border-0"
            />
          </div>

          <div class="flex flex-col justify-between gap-2 min-w-0 flex-1">
            <div class="flex flex-col gap-1">
              <span class="text-label-sm text-secondary line-clamp-1">
                {{ rec.reason }}
              </span>
              <h3
                class="text-title-lg text-on-surface group-hover:text-primary transition-colors line-clamp-2"
              >
                {{ rec.book.title }}
              </h3>
              <p class="text-body-sm text-on-surface-variant truncate">
                {{ rec.book.author }}
                <template v-if="rec.book.publishYear"> · {{ rec.book.publishYear }}</template>
              </p>
            </div>

            <div class="flex items-center justify-between gap-2 pt-2">
              <StockBadge
                :available-copies="rec.book.availableCopies"
                :total-copies="rec.book.totalCopies"
              />
              <span class="inline-flex items-center gap-1 tabular">
                <Star class="w-3.5 h-3.5 fill-warning text-warning" aria-hidden="true" />
                <span class="text-label-md text-on-surface">
                  {{ rec.book.reviewCount > 0 ? rec.book.averageRating.toFixed(1) : '—' }}
                </span>
              </span>
            </div>
          </div>
        </RouterLink>
      </div>
    </section>

    <!-- Full Catalog & Filter Section (matching design/home.html) -->
    <section id="katalog" class="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h2 class="text-headline-lg text-on-surface">Katalog Koleksi</h2>
          <p class="text-body-md text-on-surface-variant tabular">
            Menampilkan {{ catalogMeta.total }} judul buku
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <label
            class="inline-flex items-center gap-2 px-3 py-2 rounded bg-surface-container-lowest border border-outline-variant cursor-pointer select-none"
          >
            <input
              v-model="availableOnly"
              type="checkbox"
              class="w-4 h-4 rounded-sm accent-primary border-outline"
              @change="
                page = 1;
                fetchCatalog();
              "
            />
            <span class="text-label-md text-on-surface">Tersedia sekarang</span>
          </label>

          <label class="flex items-center gap-2">
            <span class="text-label-md text-on-surface-variant">Urutkan:</span>
            <select
              v-model="sortBy"
              aria-label="Urutkan katalog koleksi"
              class="rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-label-md py-2 pl-3 pr-8 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              @change="
                page = 1;
                fetchCatalog();
              "
            >
              <option value="popular">Terpopuler</option>
              <option value="rating">Rating Tertinggi</option>
              <option value="newest">Terbaru</option>
              <option value="title">Judul A–Z</option>
            </select>
          </label>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <!-- Filter Sidebar -->
        <aside class="lg:col-span-3 bg-surface-container-low p-6 rounded flex flex-col gap-6">
          <div class="flex items-center justify-between">
            <span class="text-title-md text-on-surface flex items-center gap-2">
              <SlidersHorizontal class="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Filter Katalog</span>
            </span>
            <button
              type="button"
              class="text-label-md text-primary hover:underline cursor-pointer"
              @click="resetFilters"
            >
              Reset
            </button>
          </div>

          <div class="flex flex-col gap-2.5">
            <span class="text-label-md text-on-surface-variant">Kategori / Genre</span>
            <div class="flex flex-wrap lg:flex-col gap-1.5">
              <button
                type="button"
                :class="[
                  'text-left px-3 py-1.5 rounded text-label-md transition-colors cursor-pointer',
                  selectedCategoryId === ''
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container-lowest text-on-surface hover:bg-surface-container',
                ]"
                @click="selectCategory('')"
              >
                Semua Kategori
              </button>
              <button
                v-for="cat in categories"
                :key="cat.id"
                type="button"
                :class="[
                  'text-left px-3 py-1.5 rounded text-label-md transition-colors flex items-center justify-between gap-2 cursor-pointer',
                  selectedCategoryId === cat.id
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container-lowest text-on-surface hover:bg-surface-container',
                ]"
                @click="selectCategory(cat.id)"
              >
                <span class="truncate">{{ cat.name }}</span>
                <span
                  v-if="cat.bookCount !== undefined"
                  :class="[
                    'text-label-sm tabular',
                    selectedCategoryId === cat.id
                      ? 'text-on-primary-container'
                      : 'text-on-surface-variant',
                  ]"
                >
                  {{ cat.bookCount }}
                </span>
              </button>
            </div>
          </div>

          <div class="border-t border-outline-variant/60 pt-5 flex flex-col gap-2">
            <label for="home-rack-filter" class="text-label-md text-on-surface-variant">
              Lokasi Rak Fisik
            </label>
            <select
              id="home-rack-filter"
              v-model="selectedRackId"
              class="w-full rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md py-2 px-3 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              @change="
                page = 1;
                fetchCatalog();
              "
            >
              <option value="">Semua Rak</option>
              <option v-for="rack in racks" :key="rack.id" :value="rack.id">
                {{ rack.code }} · {{ rack.name }}
              </option>
            </select>
          </div>
        </aside>

        <!-- Book Grid -->
        <div class="lg:col-span-9 flex flex-col gap-6">
          <ErrorState v-if="catalogError" :message="catalogError" @retry="fetchCatalog" />

          <div
            v-else-if="catalogLoading"
            class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            <div
              v-for="n in 6"
              :key="n"
              class="bg-surface-container-lowest p-4 rounded flex flex-col gap-3"
            >
              <SkeletonBlock class-name="aspect-[2/3] w-full" />
              <SkeletonBlock class-name="h-4 w-3/4" />
              <SkeletonBlock class-name="h-3 w-1/2" />
            </div>
          </div>

          <div
            v-else-if="catalogBooks.length === 0"
            class="bg-surface-container-low p-10 rounded text-center flex flex-col items-center gap-3"
          >
            <SearchX class="w-10 h-10 text-on-surface-variant" aria-hidden="true" />
            <p class="text-title-lg text-on-surface">Tidak ada buku yang cocok</p>
            <p class="text-body-md text-on-surface-variant">
              Coba ubah kata kunci pencarian atau reset filter kategori.
            </p>
            <BaseButton variant="secondary" size="sm" @click="resetFilters">
              Reset filter
            </BaseButton>
          </div>

          <template v-else>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              <BookCard v-for="book in catalogBooks" :key="book.id" :book="book" />
            </div>

            <PaginationBar
              v-if="catalogMeta.totalPages > 1"
              :meta="catalogMeta"
              :show-limit-selector="false"
              @update:page="handleCatalogPageChange"
            />
          </template>
        </div>
      </div>
    </section>
  </div>
</template>
