<script setup lang="ts">
import {
  createRackSchema,
  updateRackSchema,
  type PaginatedMeta,
  type RackDto,
} from '@perpus/shared';
import { useDebounceFn } from '@vueuse/core';
import { Pencil, Plus, Search, Trash2 } from 'lucide-vue-next';
import { onMounted, ref } from 'vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import DataTable, { type TableColumn } from '@/components/ui/DataTable.vue';
import FormField from '@/components/ui/FormField.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import { racksApi } from '@/services/racks.api';
import { useToastStore } from '@/stores/toast';
import { extractApiError, zodIssuesToFieldErrors } from '@/utils/api-error';

const COLUMNS: ReadonlyArray<TableColumn> = [
  { key: 'code', label: 'Kode Rak' },
  { key: 'name', label: 'Nama Rak' },
  { key: 'location', label: 'Lokasi Fisik' },
  { key: 'bookCount', label: 'Jumlah Buku', align: 'right' },
  { key: 'actions', label: 'Aksi', align: 'right' },
];

const toast = useToastStore();

const rows = ref<RackDto[]>([]);
const meta = ref<PaginatedMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
const search = ref('');
const page = ref(1);
const limit = ref(20);
const loading = ref(true);
const error = ref<string | null>(null);

const modalOpen = ref(false);
const editingItem = ref<RackDto | null>(null);
const code = ref('');
const name = ref('');
const location = ref('');
const fieldErrors = ref<Record<string, string>>({});
const saving = ref(false);

const deleteTarget = ref<RackDto | null>(null);
const deleting = ref(false);

async function fetchRacks(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    const res = await racksApi.list({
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
  void fetchRacks();
}, 300);

function openCreate(): void {
  editingItem.value = null;
  code.value = '';
  name.value = '';
  location.value = '';
  fieldErrors.value = {};
  modalOpen.value = true;
}

function openEdit(item: RackDto): void {
  editingItem.value = item;
  code.value = item.code;
  name.value = item.name;
  location.value = item.location ?? '';
  fieldErrors.value = {};
  modalOpen.value = true;
}

async function handleSave(): Promise<void> {
  fieldErrors.value = {};
  const payload = {
    code: code.value,
    name: name.value,
    location: location.value.trim() ? location.value.trim() : null,
  };

  saving.value = true;
  try {
    if (editingItem.value) {
      const parsed = updateRackSchema.safeParse(payload);
      if (!parsed.success) {
        fieldErrors.value = zodIssuesToFieldErrors(parsed.error);
        return;
      }
      await racksApi.update(editingItem.value.id, parsed.data);
      toast.success('Rak diperbarui', `Rak "${payload.code}" berhasil disimpan.`);
    } else {
      const parsed = createRackSchema.safeParse(payload);
      if (!parsed.success) {
        fieldErrors.value = zodIssuesToFieldErrors(parsed.error);
        return;
      }
      await racksApi.create(parsed.data);
      toast.success('Rak ditambahkan', `Rak "${payload.code}" berhasil dibuat.`);
    }
    modalOpen.value = false;
    await fetchRacks();
  } catch (err) {
    const apiErr = extractApiError(err);
    fieldErrors.value = apiErr.fieldErrors;
    toast.error('Gagal menyimpan rak', apiErr.message);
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
    await racksApi.remove(deleteTarget.value.id);
    toast.success('Rak dihapus', `Rak "${deleteTarget.value.code}" telah dihapus.`);
    deleteTarget.value = null;
    await fetchRacks();
  } catch (err) {
    toast.error('Gagal menghapus rak', extractApiError(err).message);
  } finally {
    deleting.value = false;
  }
}

onMounted(() => {
  void fetchRacks();
});
</script>

<template>
  <div class="flex flex-col gap-6">
    <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h2 class="text-headline-lg text-on-surface">Lokasi rak buku</h2>
        <p class="text-body-md text-on-surface-variant">
          Atur kode rak fisik dan lantai penempatan koleksi buku.
        </p>
      </div>
      <BaseButton variant="primary" @click="openCreate">
        <template #icon>
          <Plus class="w-4 h-4" aria-hidden="true" />
        </template>
        Tambah rak
      </BaseButton>
    </header>

    <div class="bg-surface-container-lowest p-4 rounded border border-outline-variant/50 max-w-md">
      <BaseInput
        v-model="search"
        type="search"
        has-leading-icon
        placeholder="Cari kode atau nama rak..."
        aria-label="Cari rak"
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
      empty-title="Belum ada rak terdaftar"
      empty-description="Tambahkan rak untuk menandai posisi fisik setiap judul buku."
      @retry="fetchRacks"
    >
      <template #cell-code="{ row }">
        <span class="font-mono text-mono-md bg-surface-container px-2 py-0.5 rounded-sm text-on-surface">
          {{ row.code }}
        </span>
      </template>
      <template #cell-name="{ row }">
        <span class="text-title-md text-on-surface">{{ row.name }}</span>
      </template>
      <template #cell-location="{ row }">
        <span class="text-body-sm text-on-surface-variant">{{ row.location ?? '—' }}</span>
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
        fetchRacks();
      "
      @update:limit="
        limit = $event;
        page = 1;
        fetchRacks();
      "
    />

    <BaseModal
      :open="modalOpen"
      :title="editingItem ? 'Edit lokasi rak' : 'Tambah rak baru'"
      @close="modalOpen = false"
    >
      <form class="flex flex-col gap-4" @submit.prevent="handleSave">
        <FormField label="Kode Rak" hint="Contoh: A-01, B-04" :error="fieldErrors['code']" required>
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="code"
              mono
              placeholder="A-01"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>
        <FormField label="Nama Rak" :error="fieldErrors['name']" required>
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="name"
              placeholder="Rak Fiksi & Sastra"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>
        <FormField label="Lokasi Fisik (opsional)" :error="fieldErrors['location']">
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="location"
              placeholder="Lantai 1 · Sayap Utara"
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
      title="Hapus lokasi rak?"
      :message="`Rak &quot;${deleteTarget?.code ?? ''}&quot; saat ini menampung ${String(deleteTarget?.bookCount ?? 0)} judul buku. Buku-buku tersebut akan menjadi tanpa lokasi rak.`"
      confirm-label="Hapus rak"
      danger
      :loading="deleting"
      @close="deleteTarget = null"
      @confirm="handleDelete"
    />
  </div>
</template>
