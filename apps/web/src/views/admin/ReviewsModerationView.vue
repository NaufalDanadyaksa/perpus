<script setup lang="ts">
import { moderateReviewSchema, type PaginatedMeta, type ReviewDto } from '@perpus/shared';
import { useDebounceFn } from '@vueuse/core';
import { Eye, EyeOff, Search, Trash2 } from 'lucide-vue-next';
import { onMounted, ref } from 'vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import DataTable, { type TableColumn } from '@/components/ui/DataTable.vue';
import DateText from '@/components/ui/DateText.vue';
import FormField from '@/components/ui/FormField.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import StarRating from '@/components/ui/StarRating.vue';
import { reviewsApi } from '@/services/reviews.api';
import { useToastStore } from '@/stores/toast';
import { extractApiError, zodIssuesToFieldErrors } from '@/utils/api-error';

const COLUMNS: ReadonlyArray<TableColumn> = [
  { key: 'bookTitle', label: 'Buku' },
  { key: 'userName', label: 'Member' },
  { key: 'rating', label: 'Rating' },
  { key: 'comment', label: 'Komentar' },
  { key: 'status', label: 'Status' },
  { key: 'createdAt', label: 'Tanggal' },
  { key: 'actions', label: 'Aksi', align: 'right' },
];

const toast = useToastStore();

const rows = ref<ReviewDto[]>([]);
const meta = ref<PaginatedMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
const hiddenFilter = ref<'' | 'true' | 'false'>('');
const ratingFilter = ref('');
const search = ref('');
const page = ref(1);
const limit = ref(20);
const loading = ref(true);
const error = ref<string | null>(null);

const hideTarget = ref<ReviewDto | null>(null);
const hideReason = ref('');
const hideError = ref<string | undefined>(undefined);
const moderating = ref(false);

const deleteTarget = ref<ReviewDto | null>(null);
const deleting = ref(false);

async function fetchReviews(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    const res = await reviewsApi.listAdmin({
      page: page.value,
      limit: limit.value,
      ...(hiddenFilter.value !== '' ? { isHidden: hiddenFilter.value === 'true' } : {}),
      ...(ratingFilter.value ? { rating: Number(ratingFilter.value) } : {}),
      ...(search.value.trim() ? { search: search.value.trim() } : {}),
    });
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
  void fetchReviews();
}, 300);

async function handleHideConfirm(): Promise<void> {
  if (!hideTarget.value) {
    return;
  }
  hideError.value = undefined;
  const parsed = moderateReviewSchema.safeParse({
    isHidden: true,
    reason: hideReason.value.trim(),
  });
  if (!parsed.success) {
    const fieldErrors = zodIssuesToFieldErrors(parsed.error);
    hideError.value =
      fieldErrors['reason'] ?? 'Alasan penyembunyian ulasan wajib diisi minimal 3 karakter.';
    return;
  }
  moderating.value = true;
  try {
    await reviewsApi.moderate(hideTarget.value.id, parsed.data);
    hideTarget.value = null;
    hideReason.value = '';
    hideError.value = undefined;
    toast.success(
      'Ulasan disembunyikan',
      'Ulasan dikecualikan dari daftar publik dan rata-rata rating.',
    );
    await fetchReviews();
  } catch (err) {
    const apiErr = extractApiError(err);
    hideError.value = apiErr.fieldErrors['reason'];
    toast.error('Gagal memoderasi ulasan', apiErr.message);
  } finally {
    moderating.value = false;
  }
}

async function handleUnhide(review: ReviewDto): Promise<void> {
  moderating.value = true;
  try {
    await reviewsApi.moderate(review.id, { isHidden: false });
    toast.success('Ulasan ditampilkan', 'Ulasan kembali tampil di halaman detail buku.');
    await fetchReviews();
  } catch (err) {
    toast.error('Gagal menampilkan ulasan', extractApiError(err).message);
  } finally {
    moderating.value = false;
  }
}

async function handleDelete(): Promise<void> {
  if (!deleteTarget.value) {
    return;
  }
  deleting.value = true;
  try {
    await reviewsApi.remove(deleteTarget.value.id);
    deleteTarget.value = null;
    toast.success('Ulasan dihapus', 'Ulasan telah dihapus secara permanen.');
    await fetchReviews();
  } catch (err) {
    toast.error('Gagal menghapus ulasan', extractApiError(err).message);
  } finally {
    deleting.value = false;
  }
}

onMounted(() => {
  void fetchReviews();
});
</script>

<template>
  <div class="flex flex-col gap-6">
    <header>
      <h2 class="text-headline-lg text-on-surface">Moderasi ulasan pembaca</h2>
      <p class="text-body-md text-on-surface-variant">
        Sembunyikan ulasan yang melanggar ketentuan atau hapus permanen. Rata-rata rating buku
        dihitung ulang secara otomatis.
      </p>
    </header>

    <div
      class="bg-surface-container-lowest p-4 rounded border border-outline-variant/50 grid grid-cols-1 md:grid-cols-12 gap-3"
    >
      <div class="md:col-span-6">
        <BaseInput
          v-model="search"
          type="search"
          has-leading-icon
          placeholder="Cari judul buku, nama member, atau isi komentar..."
          aria-label="Cari ulasan"
          @update:model-value="debouncedFetch"
        >
          <template #leading>
            <Search class="w-4 h-4" aria-hidden="true" />
          </template>
        </BaseInput>
      </div>
      <div class="md:col-span-3">
        <BaseSelect
          :model-value="hiddenFilter"
          placeholder="Semua status"
          :options="[
            { value: 'false', label: 'Tampil di publik' },
            { value: 'true', label: 'Disembunyikan' },
          ]"
          aria-label="Filter status moderasi"
          @update:model-value="
            hiddenFilter = $event as '' | 'true' | 'false';
            page = 1;
            fetchReviews();
          "
        />
      </div>
      <div class="md:col-span-3">
        <BaseSelect
          v-model="ratingFilter"
          placeholder="Semua rating"
          :options="[
            { value: '5', label: '5 bintang' },
            { value: '4', label: '4 bintang' },
            { value: '3', label: '3 bintang' },
            { value: '2', label: '2 bintang' },
            { value: '1', label: '1 bintang' },
          ]"
          aria-label="Filter rating"
          @update:model-value="
            page = 1;
            fetchReviews();
          "
        />
      </div>
    </div>

    <DataTable
      :columns="COLUMNS"
      :rows="rows"
      :loading="loading"
      :error="error"
      empty-title="Belum ada ulasan"
      empty-description="Ulasan yang ditulis member pada halaman detail buku akan muncul di sini."
      @retry="fetchReviews"
    >
      <template #cell-bookTitle="{ row }">
        <span class="text-title-md text-on-surface">{{ row.bookTitle ?? row.bookId }}</span>
      </template>
      <template #cell-rating="{ row }">
        <StarRating :model-value="row.rating" size="sm" />
      </template>
      <template #cell-comment="{ row }">
        <p class="text-body-sm text-on-surface-variant max-w-xs line-clamp-2">
          {{ row.comment ?? '—' }}
        </p>
      </template>
      <template #cell-status="{ row }">
        <span
          :class="[
            'inline-flex items-center px-2.5 py-0.5 rounded-sm text-label-md',
            row.isHidden
              ? 'bg-warning-container text-on-warning-container'
              : 'bg-success-container text-on-success-container',
          ]"
        >
          {{ row.isHidden ? 'Tersembunyi' : 'Tampil' }}
        </span>
        <p
          v-if="row.isHidden && row.hiddenReason"
          class="text-label-sm text-on-surface-variant mt-0.5 max-w-44 truncate"
        >
          {{ row.hiddenReason }}
        </p>
      </template>
      <template #cell-createdAt="{ row }">
        <DateText :value="row.createdAt" />
      </template>
      <template #cell-actions="{ row }">
        <div class="inline-flex items-center gap-1.5">
          <BaseButton
            v-if="!row.isHidden"
            variant="secondary"
            size="sm"
            :disabled="moderating"
            @click="
              hideTarget = row;
              hideReason = '';
              hideError = undefined;
            "
          >
            <template #icon>
              <EyeOff class="w-3.5 h-3.5" aria-hidden="true" />
            </template>
            Sembunyikan
          </BaseButton>
          <BaseButton
            v-else
            variant="secondary"
            size="sm"
            :disabled="moderating"
            @click="handleUnhide(row)"
          >
            <template #icon>
              <Eye class="w-3.5 h-3.5" aria-hidden="true" />
            </template>
            Tampilkan
          </BaseButton>
          <BaseButton variant="ghost" size="sm" @click="deleteTarget = row">
            <Trash2 class="w-3.5 h-3.5" aria-hidden="true" />
          </BaseButton>
        </div>
      </template>
    </DataTable>

    <PaginationBar
      :meta="meta"
      @update:page="
        page = $event;
        fetchReviews();
      "
      @update:limit="
        limit = $event;
        page = 1;
        fetchReviews();
      "
    />

    <BaseModal :open="Boolean(hideTarget)" title="Sembunyikan ulasan?" @close="hideTarget = null">
      <div class="flex flex-col gap-4">
        <p class="text-body-md text-on-surface-variant">
          Ulasan dari <strong>{{ hideTarget?.userName }}</strong> akan disembunyikan dari halaman
          detail buku dan tidak dihitung dalam rata-rata rating.
        </p>
        <FormField
          label="Alasan Penyembunyian"
          hint="Minimal 3 karakter"
          :error="hideError"
          required
        >
          <template #default="{ id, invalid, describedBy }">
            <BaseTextarea
              :id="id"
              v-model="hideReason"
              :rows="3"
              placeholder="Contoh: Mengandung kata tidak pantas atau spam"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>
      </div>
      <template #footer>
        <BaseButton variant="secondary" :disabled="moderating" @click="hideTarget = null">
          Batal
        </BaseButton>
        <BaseButton variant="primary" :loading="moderating" @click="handleHideConfirm">
          Sembunyikan ulasan
        </BaseButton>
      </template>
    </BaseModal>

    <ConfirmDialog
      :open="Boolean(deleteTarget)"
      title="Hapus ulasan permanen?"
      :message="`Ulasan dari ${deleteTarget?.userName ?? ''} akan dihapus secara permanen.`"
      confirm-label="Hapus permanen"
      danger
      :loading="deleting"
      @close="deleteTarget = null"
      @confirm="handleDelete"
    />
  </div>
</template>
