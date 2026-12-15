<script setup lang="ts">
import type { BookDetailDto, PaginatedMeta, ReviewDto } from '@perpus/shared';
import { ArrowLeft, MapPin, MessageSquare } from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import BookCard from '@/components/book/BookCard.vue';
import BookCover from '@/components/book/BookCover.vue';
import ReviewForm from '@/components/book/ReviewForm.vue';
import StockBadge from '@/components/book/StockBadge.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import DateText from '@/components/ui/DateText.vue';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import StarRating from '@/components/ui/StarRating.vue';
import { booksApi } from '@/services/books.api';
import { reviewsApi } from '@/services/reviews.api';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { extractApiError } from '@/utils/api-error';
import NotFoundView from './NotFoundView.vue';

const route = useRoute();
const auth = useAuthStore();
const toast = useToastStore();

const book = ref<BookDetailDto | null>(null);
const loading = ref(true);
const notFound = ref(false);
const error = ref<string | null>(null);
const synopsisExpanded = ref(false);

const reviews = ref<ReviewDto[]>([]);
const reviewsMeta = ref<PaginatedMeta>({ page: 1, limit: 10, total: 0, totalPages: 1 });
const reviewsLoading = ref(false);
const reviewSubmitting = ref(false);
const confirmDeleteOpen = ref(false);

const bookId = computed(() => String(route.params['id'] ?? ''));

const hasLongSynopsis = computed(() => (book.value?.synopsis?.length ?? 0) > 360);

async function loadBookDetail(): Promise<void> {
  if (!bookId.value) {
    return;
  }
  loading.value = true;
  notFound.value = false;
  error.value = null;
  try {
    book.value = await booksApi.getDetail(bookId.value);
    await loadReviews(1);
  } catch (err) {
    const parsed = extractApiError(err);
    if (parsed.status === 404 || parsed.code === 'NOT_FOUND') {
      notFound.value = true;
    } else {
      error.value = parsed.message;
    }
  } finally {
    loading.value = false;
  }
}

async function loadReviews(page = 1): Promise<void> {
  if (!bookId.value) {
    return;
  }
  reviewsLoading.value = true;
  try {
    const res = await reviewsApi.listByBook(bookId.value, { page, limit: 10 });
    reviews.value = res.items;
    reviewsMeta.value = res.meta;
  } catch {
    reviews.value = book.value?.recentReviews ?? [];
  } finally {
    reviewsLoading.value = false;
  }
}

async function handleSubmitReview(payload: { rating: number; comment?: string }): Promise<void> {
  if (!book.value) {
    return;
  }
  reviewSubmitting.value = true;
  try {
    await reviewsApi.upsert(book.value.id, payload);
    toast.success('Ulasan tersimpan', 'Terima kasih atas ulasan Anda.');
    await loadBookDetail();
  } catch (err) {
    toast.error('Gagal menyimpan ulasan', extractApiError(err).message);
  } finally {
    reviewSubmitting.value = false;
  }
}

async function handleDeleteMyReview(): Promise<void> {
  const myReview = book.value?.viewer?.myReview;
  if (!myReview) {
    return;
  }
  reviewSubmitting.value = true;
  try {
    await reviewsApi.remove(myReview.id);
    confirmDeleteOpen.value = false;
    toast.success('Ulasan dihapus', 'Ulasan Anda telah dihapus.');
    await loadBookDetail();
  } catch (err) {
    toast.error('Gagal menghapus ulasan', extractApiError(err).message);
  } finally {
    reviewSubmitting.value = false;
  }
}

watch(
  bookId,
  () => {
    synopsisExpanded.value = false;
    void loadBookDetail();
  },
  { immediate: true },
);
</script>

<template>
  <NotFoundView
    v-if="notFound"
    title="Buku tidak ditemukan"
    description="Judul buku yang Anda cari tidak terdaftar atau sudah dihapus dari katalog."
  />

  <ErrorState v-else-if="error" :message="error" @retry="loadBookDetail" />

  <div v-else-if="loading" class="grid grid-cols-1 md:grid-cols-12 gap-8">
    <div class="md:col-span-4 lg:col-span-3">
      <SkeletonBlock class-name="aspect-[2/3] w-full" />
    </div>
    <div class="md:col-span-8 lg:col-span-9 flex flex-col gap-4">
      <SkeletonBlock class-name="h-10 w-2/3" />
      <SkeletonBlock class-name="h-5 w-1/3" />
      <SkeletonBlock class-name="h-32 w-full" />
    </div>
  </div>

  <div v-else-if="book" class="flex flex-col gap-12">
    <div>
      <RouterLink
        to="/books"
        class="inline-flex items-center gap-1.5 text-label-lg text-on-surface-variant hover:text-primary transition-colors"
      >
        <ArrowLeft class="w-4 h-4" aria-hidden="true" />
        <span>Kembali ke katalog</span>
      </RouterLink>
    </div>

    <!-- Detail Utama 2 Kolom -->
    <section class="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
      <div class="md:col-span-4 lg:col-span-3 max-w-xs mx-auto md:mx-0 w-full">
        <BookCover :src="book.coverUrl" :alt="book.title" />
      </div>

      <div class="md:col-span-8 lg:col-span-9 flex flex-col gap-6">
        <header class="flex flex-col gap-2.5">
          <div class="flex flex-wrap items-center gap-2">
            <RouterLink
              v-for="cat in book.categories"
              :key="cat.id"
              :to="{ path: '/books', query: { categoryIds: cat.id } }"
              class="px-2.5 py-1 rounded-sm bg-surface-container-high text-on-surface-variant hover:text-primary text-label-md transition-colors"
            >
              {{ cat.name }}
            </RouterLink>
          </div>

          <h1 class="text-display-md text-on-surface">{{ book.title }}</h1>
          <p class="text-title-lg text-on-surface-variant">{{ book.author }}</p>

          <div class="flex flex-wrap items-center gap-4 pt-1">
            <StarRating
              :model-value="book.averageRating"
              show-value
              :count="book.reviewCount"
            />
            <StockBadge
              :available-copies="book.availableCopies"
              :total-copies="book.totalCopies"
            />
          </div>
        </header>

        <!-- Lokasi Rak & Ketersediaan Eksemplar -->
        <div
          class="bg-surface-container-lowest p-5 rounded border border-outline-variant/50 grid grid-cols-1 sm:grid-cols-2 gap-4"
        >
          <div class="flex items-start gap-3">
            <MapPin class="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p class="text-label-md text-on-surface-variant">Lokasi Rak</p>
              <template v-if="book.rack">
                <p class="text-title-md text-on-surface mt-0.5">
                  <span class="font-mono">{{ book.rack.code }}</span> · {{ book.rack.name }}
                </p>
                <p v-if="book.rack.location" class="text-body-sm text-on-surface-variant">
                  {{ book.rack.location }}
                </p>
              </template>
              <p v-else class="text-body-md text-on-surface-variant mt-0.5">Belum ditempatkan</p>
            </div>
          </div>

          <div>
            <p class="text-label-md text-on-surface-variant">Ringkasan Eksemplar</p>
            <div class="flex flex-wrap items-center gap-3 mt-1.5 text-body-sm tabular">
              <span class="text-on-surface font-semibold">
                Total: {{ book.copiesSummary.total }}
              </span>
              <span class="text-success font-medium">
                Tersedia: {{ book.copiesSummary.available }}
              </span>
              <span class="text-secondary">
                Dipinjam: {{ book.copiesSummary.borrowed }}
              </span>
            </div>
            <p class="text-body-sm text-on-surface-variant mt-1">
              Tunjukkan Kartu Perpus Digital Anda kepada petugas di meja sirkulasi untuk meminjam.
            </p>
          </div>
        </div>

        <!-- Informasi Bibliografi -->
        <dl
          class="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-surface-container-low p-4 rounded border border-outline-variant/40"
        >
          <div>
            <dt class="text-label-sm text-on-surface-variant uppercase">Penerbit</dt>
            <dd class="text-body-md text-on-surface mt-0.5">{{ book.publisher ?? '—' }}</dd>
          </div>
          <div>
            <dt class="text-label-sm text-on-surface-variant uppercase">Tahun Terbit</dt>
            <dd class="text-body-md text-on-surface tabular mt-0.5">
              {{ book.publishYear ?? '—' }}
            </dd>
          </div>
          <div>
            <dt class="text-label-sm text-on-surface-variant uppercase">ISBN</dt>
            <dd class="text-body-md text-on-surface font-mono tabular mt-0.5">
              {{ book.isbn ?? '—' }}
            </dd>
          </div>
          <div>
            <dt class="text-label-sm text-on-surface-variant uppercase">Halaman / Bahasa</dt>
            <dd class="text-body-md text-on-surface tabular mt-0.5">
              {{ book.pages ? `${String(book.pages)} hlm` : '—' }} · {{ book.language }}
            </dd>
          </div>
        </dl>

        <!-- Sinopsis -->
        <div v-if="book.synopsis" class="flex flex-col gap-2">
          <h2 class="text-title-lg text-on-surface">Sinopsis</h2>
          <p
            :class="[
              'text-body-lg text-on-surface-variant whitespace-pre-line leading-relaxed',
              !synopsisExpanded && hasLongSynopsis ? 'line-clamp-5' : '',
            ]"
          >
            {{ book.synopsis }}
          </p>
          <button
            v-if="hasLongSynopsis"
            type="button"
            class="self-start text-label-md text-primary hover:underline cursor-pointer"
            @click="synopsisExpanded = !synopsisExpanded"
          >
            {{ synopsisExpanded ? 'Tampilkan lebih ringkas' : 'Baca selengkapnya' }}
          </button>
        </div>
      </div>
    </section>

    <!-- Ulasan Pembaca -->
    <section class="flex flex-col gap-5 pt-6 border-t border-outline-variant/60">
      <div class="flex items-center justify-between gap-4">
        <h2 class="text-headline-lg text-on-surface">
          Ulasan pembaca ({{ reviewsMeta.total }})
        </h2>
      </div>

      <ReviewForm
        v-if="auth.isMember && book.viewer?.canReview"
        :existing-review="book.viewer.myReview"
        :submitting="reviewSubmitting"
        @submit="handleSubmitReview"
        @delete="confirmDeleteOpen = true"
      />

      <div
        v-else-if="auth.isMember"
        class="bg-surface-container-low px-5 py-4 rounded border border-outline-variant/50 text-body-md text-on-surface-variant flex items-center gap-3"
      >
        <MessageSquare class="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
        <span>Ulasan dapat ditulis setelah kamu meminjam buku ini.</span>
      </div>

      <div
        v-else-if="!auth.isAuthenticated"
        class="bg-surface-container-low px-5 py-4 rounded border border-outline-variant/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <span class="text-body-md text-on-surface-variant">
          Pernah meminjam buku ini? Masuk sebagai member untuk membagikan ulasan.
        </span>
        <RouterLink :to="{ path: '/login', query: { redirect: route.fullPath } }">
          <BaseButton variant="secondary" size="sm">Masuk</BaseButton>
        </RouterLink>
      </div>

      <div v-if="reviewsLoading" class="flex flex-col gap-3">
        <SkeletonBlock v-for="n in 3" :key="n" class-name="h-24 w-full" />
      </div>

      <EmptyState
        v-else-if="reviews.length === 0"
        title="Belum ada ulasan"
        description="Jadilah pembaca pertama yang memberikan ulasan setelah meminjam buku ini."
      />

      <div v-else class="flex flex-col gap-3">
        <article
          v-for="rev in reviews"
          :key="rev.id"
          class="bg-surface-container-lowest p-5 rounded border border-outline-variant/45 flex flex-col gap-2"
        >
          <header class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-3">
              <span class="text-title-md text-on-surface">{{ rev.userName }}</span>
              <StarRating :model-value="rev.rating" size="sm" />
            </div>
            <DateText :value="rev.createdAt" class="text-body-sm text-on-surface-variant" />
          </header>
          <p v-if="rev.comment" class="text-body-md text-on-surface-variant whitespace-pre-line">
            {{ rev.comment }}
          </p>
        </article>

        <PaginationBar
          v-if="reviewsMeta.totalPages > 1"
          :meta="reviewsMeta"
          :show-limit-selector="false"
          @update:page="loadReviews"
        />
      </div>
    </section>

    <!-- Buku Serupa -->
    <section
      v-if="book.similarBooks.length > 0"
      class="flex flex-col gap-5 pt-6 border-t border-outline-variant/60"
    >
      <h2 class="text-headline-lg text-on-surface">Buku serupa</h2>
      <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
        <BookCard v-for="sim in book.similarBooks" :key="sim.id" :book="sim" />
      </div>
    </section>

    <ConfirmDialog
      :open="confirmDeleteOpen"
      title="Hapus ulasan Anda?"
      message="Ulasan yang dihapus tidak lagi dihitung dalam rata-rata penilaian buku ini."
      confirm-label="Hapus ulasan"
      danger
      :loading="reviewSubmitting"
      @close="confirmDeleteOpen = false"
      @confirm="handleDeleteMyReview"
    />
  </div>
</template>
