<script setup lang="ts">
import {
  createBookSchema,
  updateBookSchema,
  type CategoryDto,
  type RackDto,
} from '@perpus/shared';
import { ArrowLeft, Save, Search } from 'lucide-vue-next';
import { computed, onMounted, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import CoverUploader from '@/components/book/CoverUploader.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import FormField from '@/components/ui/FormField.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import { booksApi } from '@/services/books.api';
import { categoriesApi } from '@/services/categories.api';
import { racksApi } from '@/services/racks.api';
import { useToastStore } from '@/stores/toast';
import { extractApiError, zodIssuesToFieldErrors } from '@/utils/api-error';

const route = useRoute();
const router = useRouter();
const toast = useToastStore();

const editId = computed(() => (typeof route.params['id'] === 'string' ? route.params['id'] : null));
const isEditMode = computed(() => Boolean(editId.value));

const categories = ref<CategoryDto[]>([]);
const racks = ref<RackDto[]>([]);
const categorySearch = ref('');

const loading = ref(false);
const loadError = ref<string | null>(null);
const saving = ref(false);
const fieldErrors = ref<Record<string, string>>({});

// Form fields
const title = ref('');
const author = ref('');
const publisher = ref('');
const publishYear = ref('');
const isbn = ref('');
const pages = ref('');
const language = ref('Indonesia');
const rackId = ref('');
const synopsis = ref('');
const selectedCategoryIds = ref<string[]>([]);
const initialCopies = ref('1');

const existingCoverUrl = ref<string | null>(null);
const pendingCoverFile = ref<File | null>(null);
const removeExistingCover = ref(false);

const filteredCategories = computed(() => {
  const q = categorySearch.value.trim().toLowerCase();
  if (!q) {
    return categories.value;
  }
  return categories.value.filter((c) => c.name.toLowerCase().includes(q));
});

function toggleCategory(id: string): void {
  if (selectedCategoryIds.value.includes(id)) {
    selectedCategoryIds.value = selectedCategoryIds.value.filter((cid) => cid !== id);
  } else {
    selectedCategoryIds.value = [...selectedCategoryIds.value, id];
  }
}

async function loadData(): Promise<void> {
  loading.value = true;
  loadError.value = null;
  try {
    const [catRes, rackRes] = await Promise.all([
      categoriesApi.list({ all: true }),
      racksApi.list({ all: true }),
    ]);
    categories.value = catRes.items;
    racks.value = rackRes.items;

    if (editId.value) {
      const book = await booksApi.getDetail(editId.value);
      title.value = book.title;
      author.value = book.author;
      publisher.value = book.publisher ?? '';
      publishYear.value = book.publishYear ? String(book.publishYear) : '';
      isbn.value = book.isbn ?? '';
      pages.value = book.pages ? String(book.pages) : '';
      language.value = book.language || 'Indonesia';
      rackId.value = book.rack?.id ?? '';
      synopsis.value = book.synopsis ?? '';
      selectedCategoryIds.value = book.categories.map((c) => c.id);
      existingCoverUrl.value = book.coverUrl;
    }
  } catch (err) {
    loadError.value = extractApiError(err).message;
  } finally {
    loading.value = false;
  }
}

async function handleSubmit(): Promise<void> {
  fieldErrors.value = {};

  const parsedYear = publishYear.value.trim() ? Number(publishYear.value) : null;
  const parsedPages = pages.value.trim() ? Number(pages.value) : null;

  const basePayload = {
    title: title.value,
    author: author.value,
    publisher: publisher.value.trim() ? publisher.value.trim() : null,
    publishYear: parsedYear,
    isbn: isbn.value.trim() ? isbn.value.trim() : null,
    pages: parsedPages,
    language: language.value.trim() || 'Indonesia',
    rackId: rackId.value ? rackId.value : null,
    synopsis: synopsis.value.trim() ? synopsis.value.trim() : null,
    categoryIds: selectedCategoryIds.value,
  };

  let savedBookId = editId.value;
  saving.value = true;

  try {
    if (isEditMode.value && editId.value) {
      const parsed = updateBookSchema.safeParse(basePayload);
      if (!parsed.success) {
        fieldErrors.value = zodIssuesToFieldErrors(parsed.error);
        saving.value = false;
        return;
      }
      const updated = await booksApi.update(editId.value, parsed.data);
      savedBookId = updated.id;
    } else {
      const parsed = createBookSchema.safeParse({
        ...basePayload,
        initialCopies: Number(initialCopies.value),
      });
      if (!parsed.success) {
        fieldErrors.value = zodIssuesToFieldErrors(parsed.error);
        saving.value = false;
        return;
      }
      const created = await booksApi.create(parsed.data);
      savedBookId = created.id;
    }
  } catch (err) {
    const apiErr = extractApiError(err);
    fieldErrors.value = apiErr.fieldErrors;
    toast.error('Gagal menyimpan buku', apiErr.message);
    saving.value = false;
    return;
  }

  // Langkah 2: unggah atau hapus cover bila berubah
  if (savedBookId) {
    try {
      if (pendingCoverFile.value) {
        await booksApi.uploadCover(savedBookId, pendingCoverFile.value);
      } else if (isEditMode.value && removeExistingCover.value) {
        await booksApi.deleteCover(savedBookId);
      }
    } catch {
      toast.warning(
        'Buku tersimpan, tetapi cover gagal diunggah',
        'Silakan unggah ulang sampul buku pada halaman edit.',
      );
      saving.value = false;
      if (!isEditMode.value) {
        await router.replace(`/admin/books/${savedBookId}/edit`);
      }
      return;
    }
  }

  saving.value = false;
  toast.success(
    isEditMode.value ? 'Buku diperbarui' : 'Buku ditambahkan',
    'Data buku berhasil disimpan.',
  );
  if (savedBookId) {
    await router.push(`/admin/books/${savedBookId}`);
  }
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="max-w-3xl mx-auto flex flex-col gap-6">
    <div>
      <RouterLink
        :to="isEditMode && editId ? `/admin/books/${editId}` : '/admin/books'"
        class="inline-flex items-center gap-1.5 text-label-lg text-on-surface-variant hover:text-primary"
      >
        <ArrowLeft class="w-4 h-4" aria-hidden="true" />
        <span>Kembali</span>
      </RouterLink>
    </div>

    <header>
      <h2 class="text-headline-lg text-on-surface">
        {{ isEditMode ? 'Edit data buku' : 'Tambah buku baru' }}
      </h2>
      <p class="text-body-md text-on-surface-variant">
        Lengkapi informasi bibliografi, kategori, rak, dan sampul buku.
      </p>
    </header>

    <ErrorState v-if="loadError" :message="loadError" @retry="loadData" />

    <SkeletonBlock v-else-if="loading" class-name="h-96 w-full" />

    <form
      v-else
      class="bg-surface-container-lowest p-6 rounded border border-outline-variant/60 flex flex-col gap-5"
      novalidate
      @submit.prevent="handleSubmit"
    >
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Judul Buku" :error="fieldErrors['title']" required class="sm:col-span-2">
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="title"
              placeholder="Contoh: Laut Bercerita"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>

        <FormField label="Penulis" :error="fieldErrors['author']" required>
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="author"
              placeholder="Nama penulis"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>

        <FormField label="Penerbit" :error="fieldErrors['publisher']">
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="publisher"
              placeholder="Nama penerbit"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>

        <FormField label="ISBN" :error="fieldErrors['isbn']">
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="isbn"
              mono
              placeholder="978-602-..."
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>

        <FormField label="Lokasi Rak" :error="fieldErrors['rackId']">
          <template #default="{ id, invalid, describedBy }">
            <BaseSelect
              :id="id"
              v-model="rackId"
              placeholder="Belum ditentukan"
              :options="racks.map((r) => ({ value: r.id, label: `${r.code} — ${r.name}` }))"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>

        <FormField label="Tahun Terbit" :error="fieldErrors['publishYear']">
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="publishYear"
              type="number"
              placeholder="2024"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>

        <FormField label="Jumlah Halaman" :error="fieldErrors['pages']">
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="pages"
              type="number"
              :min="1"
              placeholder="320"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>

        <FormField label="Bahasa" :error="fieldErrors['language']">
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="language"
              placeholder="Indonesia"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>

        <FormField
          v-if="!isEditMode"
          label="Jumlah Eksemplar Awal"
          hint="Kode QR 5 karakter unik akan dibuat otomatis (0–100)"
          :error="fieldErrors['initialCopies']"
        >
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="initialCopies"
              type="number"
              :min="0"
              :max="100"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>
      </div>

      <!-- Multi-select Kategori dengan pencarian -->
      <div class="flex flex-col gap-2">
        <span class="text-label-md text-on-surface">
          Kategori ({{ selectedCategoryIds.length }} dipilih)
        </span>
        <BaseInput
          v-model="categorySearch"
          has-leading-icon
          placeholder="Cari kategori..."
          aria-label="Cari kategori"
        >
          <template #leading>
            <Search class="w-4 h-4" aria-hidden="true" />
          </template>
        </BaseInput>
        <div class="flex flex-wrap gap-2 pt-1">
          <button
            v-for="cat in filteredCategories"
            :key="cat.id"
            type="button"
            :class="[
              'px-3 py-1.5 rounded text-label-md border transition-colors cursor-pointer',
              selectedCategoryIds.includes(cat.id)
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container-low text-on-surface border-outline-variant hover:bg-surface-container',
            ]"
            @click="toggleCategory(cat.id)"
          >
            {{ cat.name }}
          </button>
        </div>
      </div>

      <FormField label="Sinopsis" :error="fieldErrors['synopsis']">
        <template #default="{ id, invalid, describedBy }">
          <BaseTextarea
            :id="id"
            v-model="synopsis"
            :rows="4"
            placeholder="Ringkasan isi buku..."
            :invalid="invalid"
            :described-by="describedBy"
          />
        </template>
      </FormField>

      <CoverUploader
        :existing-cover-url="existingCoverUrl"
        :disabled="saving"
        @update:file="
          pendingCoverFile = $event;
          removeExistingCover = false;
        "
        @remove-existing="
          pendingCoverFile = null;
          removeExistingCover = true;
        "
      />

      <footer class="pt-4 border-t border-outline-variant/50 flex items-center justify-end gap-3">
        <RouterLink :to="isEditMode && editId ? `/admin/books/${editId}` : '/admin/books'">
          <BaseButton variant="secondary" :disabled="saving">Batal</BaseButton>
        </RouterLink>
        <BaseButton type="submit" variant="primary" :loading="saving">
          <template #icon>
            <Save class="w-4 h-4" aria-hidden="true" />
          </template>
          {{ isEditMode ? 'Simpan perubahan' : 'Simpan buku' }}
        </BaseButton>
      </footer>
    </form>
  </div>
</template>
