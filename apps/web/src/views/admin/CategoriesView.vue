<script setup lang="ts">
import {
  createCategorySchema,
  updateCategorySchema,
  type CategoryDto,
  type PaginatedMeta,
} from '@perpus/shared';
import { useDebounceFn } from '@vueuse/core';
import { Pencil, Plus, Search, Trash2 } from 'lucide-vue-next';
import { onMounted, ref } from 'vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import DataTable, { type TableColumn } from '@/components/ui/DataTable.vue';
import FormField from '@/components/ui/FormField.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import { categoriesApi } from '@/services/categories.api';
import { useToastStore } from '@/stores/toast';
import { extractApiError, zodIssuesToFieldErrors } from '@/utils/api-error';

const COLUMNS: ReadonlyArray<TableColumn> = [
  { key: 'name', label: 'Nama Kategori' },
  { key: 'slug', label: 'Slug' },
  { key: 'description', label: 'Deskripsi' },
  { key: 'bookCount', label: 'Jumlah Buku', align: 'right' },
  { key: 'actions', label: 'Aksi', align: 'right' },
];

const toast = useToastStore();

const rows = ref<CategoryDto[]>([]);
const meta = ref<PaginatedMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
const search = ref('');
const page = ref(1);
const limit = ref(20);
const loading = ref(true);
const error = ref<string | null>(null);

const modalOpen = ref(false);
const editingItem = ref<CategoryDto | null>(null);
const name = ref('');
const description = ref('');
const fieldErrors = ref<Record<string, string>>({});
const saving = ref(false);

const deleteTarget = ref<CategoryDto | null>(null);
const deleting = ref(false);

async function fetchCategories(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    const res = await categoriesApi.list({
      page: page.value,
      limit: limit.value,
      ...(search.value.trim() ? { search: search.value.trim() } : {}),
    });
    rows.value = res.items;
    meta.value = res.meta ?? {
      page: page.value,
      limit: limit.value,
      total: res.items.length,
      totalPages: 1,
    };
  } catch (err) {
    error.value = extractApiError(err).message;
  } finally {
    loading.value = false;
  }
}

const debouncedFetch = useDebounceFn(() => {
  page.value = 1;
  void fetchCategories();
}, 300);

function openCreate(): void {
  editingItem.value = null;
  name.value = '';
  description.value = '';
  fieldErrors.value = {};
  modalOpen.value = true;
}

function openEdit(item: CategoryDto): void {
  editingItem.value = item;
  name.value = item.name;
  description.value = item.description ?? '';
  fieldErrors.value = {};
  modalOpen.value = true;
}

async function handleSave(): Promise<void> {
  fieldErrors.value = {};
  const payload = {
    name: name.value,
    description: description.value.trim() ? description.value.trim() : null,
  };

  saving.value = true;
  try {
    if (editingItem.value) {
      const parsed = updateCategorySchema.safeParse(payload);
      if (!parsed.success) {
        fieldErrors.value = zodIssuesToFieldErrors(parsed.error);
        return;
      }
      await categoriesApi.update(editingItem.value.id, parsed.data);
      toast.success('Kategori diperbarui', `Kategori "${payload.name}" berhasil disimpan.`);
    } else {
      const parsed = createCategorySchema.safeParse(payload);
      if (!parsed.success) {
        fieldErrors.value = zodIssuesToFieldErrors(parsed.error);
        return;
      }
      await categoriesApi.create(parsed.data);
      toast.success('Kategori ditambahkan', `Kategori "${payload.name}" berhasil dibuat.`);
    }
    modalOpen.value = false;
    await fetchCategories();
  } catch (err) {
    const apiErr = extractApiError(err);
    fieldErrors.value = apiErr.fieldErrors;
    toast.error('Gagal menyimpan kategori', apiErr.message);
  } finally {
    saving.value = false;
  }
}

async function handleDelete(): Promise<void> {
  if (!deleteTarget.value) {
    return;
  }
  deleting.value = true;
  try {
    await categoriesApi.remove(deleteTarget.value.id);
    toast.success('Kategori dihapus', `Kategori "${deleteTarget.value.name}" telah dihapus.`);
    deleteTarget.value = null;
    await fetchCategories();
  } catch (err) {
    toast.error('Gagal menghapus kategori', extractApiError(err).message);
  } finally {
    deleting.value = false;
  }
}

onMounted(() => {
  void fetchCategories();
});
</script>

<template>
  <div class="flex flex-col gap-6">
    <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h2 class="text-headline-lg text-on-surface">Kategori buku</h2>
        <p class="text-body-md text-on-surface-variant">
          Kelola klasifikasi genre dan topik untuk pengelompokan katalog perpustakaan.
        </p>
      </div>
      <BaseButton variant="primary" @click="openCreate">
        <template #icon>
          <Plus class="w-4 h-4" aria-hidden="true" />
        </template>
        Tambah kategori
      </BaseButton>
    </header>

    <div class="bg-surface-container-lowest p-4 rounded border border-outline-variant/50 max-w-md">
      <BaseInput
        v-model="search"
        type="search"
        has-leading-icon
        placeholder="Cari nama kategori..."
        aria-label="Cari kategori"
        @update:model-value="debouncedFetch"
      >
        <template #leading>
          <Search class="w-4 h-4" aria-hidden="true" />
        </template>
      </BaseInput>
    </div>

    <DataTable
      :columns="COLUMNS"
      :rows="rows"
      :loading="loading"
      :error="error"
      empty-title="Belum ada kategori"
      empty-description="Tambahkan kategori untuk mempermudah pembaca menelusuri katalog."
      @retry="fetchCategories"
    >
      <template #cell-name="{ row }">
        <span class="text-title-md text-on-surface">{{ row.name }}</span>
      </template>
      <template #cell-slug="{ row }">
        <span class="font-mono text-mono-sm text-on-surface-variant">{{ row.slug }}</span>
      </template>
      <template #cell-description="{ row }">
        <span class="text-body-sm text-on-surface-variant">{{ row.description ?? '—' }}</span>
      </template>
      <template #cell-bookCount="{ row }">
        <span class="tabular font-medium">{{ row.bookCount ?? 0 }}</span>
      </template>
      <template #cell-actions="{ row }">
        <div class="inline-flex items-center gap-1.5">
          <BaseButton variant="secondary" size="sm" @click="openEdit(row)">
            <template #icon>
              <Pencil class="w-3.5 h-3.5" aria-hidden="true" />
            </template>
            Edit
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
        fetchCategories();
      "
      @update:limit="
        limit = $event;
        page = 1;
        fetchCategories();
      "
    />

    <BaseModal
      :open="modalOpen"
      :title="editingItem ? 'Edit kategori' : 'Tambah kategori baru'"
      @close="modalOpen = false"
    >
      <form class="flex flex-col gap-4" @submit.prevent="handleSave">
        <FormField label="Nama Kategori" :error="fieldErrors['name']" required>
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="name"
              placeholder="Contoh: Fiksi & Sastra"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>
        <FormField label="Deskripsi (opsional)" :error="fieldErrors['description']">
          <template #default="{ id, invalid, describedBy }">
            <BaseTextarea
              :id="id"
              v-model="description"
              :rows="3"
              placeholder="Penjelasan singkat kategori..."
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>
      </form>
      <template #footer>
        <BaseButton variant="secondary" :disabled="saving" @click="modalOpen = false">
          Batal
        </BaseButton>
        <BaseButton variant="primary" :loading="saving" @click="handleSave">
          Simpan
        </BaseButton>
      </template>
    </BaseModal>

    <ConfirmDialog
      :open="Boolean(deleteTarget)"
      title="Hapus kategori?"
      :message="`Kategori &quot;${deleteTarget?.name ?? ''}&quot; saat ini digunakan pada ${String(deleteTarget?.bookCount ?? 0)} buku. Relasi kategori pada buku tersebut akan dilepas.`"
      confirm-label="Hapus kategori"
      danger
      :loading="deleting"
      @close="deleteTarget = null"
      @confirm="handleDelete"
    />
  </div>
</template>
