<script setup lang="ts">
import {
  addCopiesSchema,
  updateCopySchema,
  type BookDetailDto,
  type CopyDto,
  type PaginatedMeta,
} from '@perpus/shared';
import { ArrowLeft, Pencil, Plus, Printer, Trash2, Wrench } from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import BookCover from '@/components/book/BookCover.vue';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import DataTable, { type TableColumn } from '@/components/ui/DataTable.vue';
import DateText from '@/components/ui/DateText.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import FormField from '@/components/ui/FormField.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import { booksApi } from '@/services/books.api';
import { copiesApi } from '@/services/copies.api';
import { useToastStore } from '@/stores/toast';
import { extractApiError, zodIssuesToFieldErrors } from '@/utils/api-error';

const COPY_COLUMNS: ReadonlyArray<TableColumn> = [
  { key: 'qrCode', label: 'Kode QR' },
  { key: 'status', label: 'Status' },
  { key: 'conditionNotes', label: 'Catatan Kondisi' },
  { key: 'acquiredAt', label: 'Tgl Perolehan' },
  { key: 'activeLoan', label: 'Peminjam Aktif' },
  { key: 'actions', label: 'Aksi', align: 'right' },
];

const route = useRoute();
const router = useRouter();
const toast = useToastStore();

const bookId = computed(() => String(route.params['id'] ?? ''));

const book = ref<BookDetailDto | null>(null);
const loadingBook = ref(true);
const bookError = ref<string | null>(null);

const copies = ref<CopyDto[]>([]);
const copiesMeta = ref<PaginatedMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
const loadingCopies = ref(true);
const copiesError = ref<string | null>(null);

const selectedIds = ref<string[]>([]);

// Add copies modal
const addModalOpen = ref(false);
const addQuantity = ref('1');
const addAcquiredAt = ref('');
const addNotes = ref('');
const addErrors = ref<Record<string, string>>({});
const addingCopies = ref(false);
const newlyCreatedCopies = ref<CopyDto[]>([]);

// Edit copy modal
const editCopyTarget = ref<CopyDto | null>(null);
const editCopyStatus = ref<'AVAILABLE' | 'DAMAGED' | 'LOST'>('AVAILABLE');
const editCopyNotes = ref('');
const updatingCopy = ref(false);

// Delete modals
const deleteBookOpen = ref(false);
const deletingBook = ref(false);
const deleteCopyTarget = ref<CopyDto | null>(null);
const deletingCopy = ref(false);

const allCurrentSelected = computed(
  () => copies.value.length > 0 && copies.value.every((c) => selectedIds.value.includes(c.id)),
);

function toggleSelectAll(checked: boolean): void {
  const currentIds = copies.value.map((c) => c.id);
  if (checked) {
    selectedIds.value = [...new Set([...selectedIds.value, ...currentIds])];
  } else {
    selectedIds.value = selectedIds.value.filter((id) => !currentIds.includes(id));
  }
}

function toggleSelectRow(copyId: string, checked: boolean): void {
  if (checked) {
    if (!selectedIds.value.includes(copyId)) {
      selectedIds.value = [...selectedIds.value, copyId];
    }
  } else {
    selectedIds.value = selectedIds.value.filter((id) => id !== copyId);
  }
}

async function loadBook(): Promise<void> {
  if (!bookId.value) {
    return;
  }
  loadingBook.value = true;
  bookError.value = null;
  try {
    book.value = await booksApi.getDetail(bookId.value);
  } catch (err) {
    bookError.value = extractApiError(err).message;
  } finally {
    loadingBook.value = false;
  }
}

async function loadCopies(page = 1): Promise<void> {
  if (!bookId.value) {
    return;
  }
  loadingCopies.value = true;
  copiesError.value = null;
  try {
    const res = await copiesApi.listByBook(bookId.value, { page, limit: copiesMeta.value.limit });
    copies.value = res.items;
    copiesMeta.value = res.meta;
  } catch (err) {
    copiesError.value = extractApiError(err).message;
  } finally {
    loadingCopies.value = false;
  }
}

async function handleAddCopies(): Promise<void> {
  if (!book.value) {
    return;
  }
  addErrors.value = {};
  const parsed = addCopiesSchema.safeParse({
    quantity: Number(addQuantity.value),
    ...(addAcquiredAt.value ? { acquiredAt: addAcquiredAt.value } : {}),
    ...(addNotes.value.trim() ? { conditionNotes: addNotes.value.trim() } : {}),
  });
  if (!parsed.success) {
    addErrors.value = zodIssuesToFieldErrors(parsed.error);
    return;
  }

  addingCopies.value = true;
  try {
    const created = await copiesApi.addCopies(book.value.id, parsed.data);
    newlyCreatedCopies.value = created;
    addModalOpen.value = false;
    addQuantity.value = '1';
    addAcquiredAt.value = '';
    addNotes.value = '';
    toast.success('Eksemplar ditambahkan', `${String(created.length)} kode QR baru dibuat.`);
    await Promise.all([loadBook(), loadCopies(1)]);
  } catch (err) {
    toast.error('Gagal menambah eksemplar', extractApiError(err).message);
  } finally {
    addingCopies.value = false;
  }
}

function openEditCopy(copy: CopyDto): void {
  editCopyTarget.value = copy;
  editCopyStatus.value =
    copy.status === 'DAMAGED' || copy.status === 'LOST' ? copy.status : 'AVAILABLE';
  editCopyNotes.value = copy.conditionNotes ?? '';
}

async function handleUpdateCopy(): Promise<void> {
  if (!editCopyTarget.value) {
    return;
  }
  const parsed = updateCopySchema.safeParse({
    status: editCopyStatus.value,
    conditionNotes: editCopyNotes.value.trim() ? editCopyNotes.value.trim() : null,
  });
  if (!parsed.success) {
    toast.error('Input tidak valid', parsed.error.issues[0]?.message ?? 'Periksa data eksemplar.');
    return;
  }

  updatingCopy.value = true;
  try {
    await copiesApi.updateCopy(editCopyTarget.value.id, parsed.data);
    editCopyTarget.value = null;
    toast.success('Eksemplar diperbarui', 'Status dan catatan kondisi berhasil disimpan.');
    await Promise.all([loadBook(), loadCopies(copiesMeta.value.page)]);
  } catch (err) {
    toast.error('Gagal memperbarui eksemplar', extractApiError(err).message);
  } finally {
    updatingCopy.value = false;
  }
}

async function handleDeleteCopy(): Promise<void> {
  if (!deleteCopyTarget.value) {
    return;
  }
  deletingCopy.value = true;
  try {
    await copiesApi.deleteCopy(deleteCopyTarget.value.id);
    selectedIds.value = selectedIds.value.filter((id) => id !== deleteCopyTarget.value?.id);
    deleteCopyTarget.value = null;
    toast.success('Eksemplar dihapus', 'Eksemplar buku telah dihapus.');
    await Promise.all([loadBook(), loadCopies(copiesMeta.value.page)]);
  } catch (err) {
    toast.error('Gagal menghapus eksemplar', extractApiError(err).message);
  } finally {
    deletingCopy.value = false;
  }
}

async function handleDeleteBook(): Promise<void> {
  if (!book.value) {
    return;
  }
  deletingBook.value = true;
  try {
    await booksApi.remove(book.value.id);
    toast.success('Buku dihapus', `Judul "${book.value.title}" telah dihapus.`);
    await router.push('/admin/books');
  } catch (err) {
    deleteBookOpen.value = false;
    toast.error('Buku tidak dapat dihapus', extractApiError(err).message);
  } finally {
    deletingBook.value = false;
  }
}

function openPrintLabelsForIds(ids: ReadonlyArray<string>): void {
  if (ids.length === 0) {
    return;
  }
  void router.push({
    name: 'admin-print-labels',
    query: {
      ids: ids.join(','),
      from: route.fullPath,
    },
  });
}

function openPrintLabels(): void {
  openPrintLabelsForIds(selectedIds.value);
}

function openPrintCurrentPageLabels(): void {
  openPrintLabelsForIds(copies.value.map((c) => c.id));
}

function openPrintNewCopies(): void {
  openPrintLabelsForIds(newlyCreatedCopies.value.map((c) => c.id));
}

watch(
  bookId,
  () => {
    selectedIds.value = [];
    newlyCreatedCopies.value = [];
    void loadBook();
    void loadCopies(1);
  },
  { immediate: true },
);
</script>

<template>
  <div class="flex flex-col gap-6">
    <div>
      <RouterLink
        to="/admin/books"
        class="inline-flex items-center gap-1.5 text-label-lg text-on-surface-variant hover:text-primary"
      >
        <ArrowLeft class="w-4 h-4" aria-hidden="true" />
        <span>Kembali ke master buku</span>
      </RouterLink>
    </div>

    <ErrorState v-if="bookError" :message="bookError" @retry="loadBook" />

    <SkeletonBlock v-else-if="loadingBook" class-name="h-44 w-full" />

    <template v-else-if="book">
      <!-- Ringkasan Buku -->
      <section
        class="bg-surface-container-lowest p-6 rounded border border-outline-variant/60 flex flex-col sm:flex-row gap-5 justify-between"
      >
        <div class="flex items-start gap-4">
          <div class="w-20 shrink-0">
            <BookCover :src="book.coverUrl" :alt="book.title" />
          </div>
          <div class="flex flex-col gap-1.5">
            <h2 class="text-headline-sm text-on-surface">{{ book.title }}</h2>
            <p class="text-body-md text-on-surface-variant">
              {{ book.author }}
              <template v-if="book.publisher"> · {{ book.publisher }}</template>
              <template v-if="book.publishYear"> ({{ book.publishYear }})</template>
            </p>
            <div class="flex flex-wrap items-center gap-2 pt-1 text-body-sm tabular">
              <span v-if="book.rack" class="font-mono px-2 py-0.5 rounded-sm bg-surface-container">
                Rak {{ book.rack.code }}
              </span>
              <span class="text-success font-medium">
                Tersedia: {{ book.copiesSummary.available }}
              </span>
              <span class="text-secondary">Dipinjam: {{ book.copiesSummary.borrowed }}</span>
              <span class="text-warning">Rusak: {{ book.copiesSummary.damaged }}</span>
              <span class="text-error">Hilang: {{ book.copiesSummary.lost }}</span>
            </div>
          </div>
        </div>

        <div class="flex sm:flex-col items-start sm:items-end gap-2 shrink-0">
          <RouterLink :to="`/admin/books/${book.id}/edit`">
            <BaseButton variant="secondary" size="sm">
              <template #icon>
                <Pencil class="w-4 h-4" aria-hidden="true" />
              </template>
              Edit buku
            </BaseButton>
          </RouterLink>
          <BaseButton variant="ghost" size="sm" @click="deleteBookOpen = true">
            <template #icon>
              <Trash2 class="w-4 h-4" aria-hidden="true" />
            </template>
            Hapus buku
          </BaseButton>
        </div>
      </section>

      <!-- Banner Eksemplar Baru Dibuat -->
      <section
        v-if="newlyCreatedCopies.length > 0"
        class="bg-success-container/50 border border-success/40 rounded p-4 flex flex-col gap-3"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-title-md text-on-success-container">
            {{ newlyCreatedCopies.length }} kode QR eksemplar baru berhasil dibuat:
          </p>
          <BaseButton variant="secondary" size="sm" @click="openPrintNewCopies">
            <template #icon>
              <Printer class="w-4 h-4" aria-hidden="true" />
            </template>
            Cetak QR baru
          </BaseButton>
        </div>
        <div class="flex flex-wrap gap-2">
          <span
            v-for="c in newlyCreatedCopies"
            :key="c.id"
            class="px-2.5 py-1 rounded-sm bg-surface-container-lowest border border-outline-variant/50"
          >
            <QrCodeText :code="c.qrCode" size="sm" />
          </span>
        </div>
      </section>

      <!-- Toolbar Eksemplar -->
      <section class="flex flex-col gap-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 class="text-headline-sm text-on-surface">
            Daftar Eksemplar ({{ copiesMeta.total }})
          </h3>
          <div class="flex flex-wrap items-center gap-2.5">
            <BaseButton
              v-if="copies.length > 0 && selectedIds.length === 0"
              variant="secondary"
              size="sm"
              @click="openPrintCurrentPageLabels"
            >
              <template #icon>
                <Printer class="w-4 h-4" aria-hidden="true" />
              </template>
              Cetak semua QR ({{ copies.length }})
            </BaseButton>
            <BaseButton
              v-else
              variant="secondary"
              size="sm"
              :disabled="selectedIds.length === 0"
              @click="openPrintLabels"
            >
              <template #icon>
                <Printer class="w-4 h-4" aria-hidden="true" />
              </template>
              Cetak label QR ({{ selectedIds.length }})
            </BaseButton>
            <BaseButton variant="primary" size="sm" @click="addModalOpen = true">
              <template #icon>
                <Plus class="w-4 h-4" aria-hidden="true" />
              </template>
              Tambah eksemplar
            </BaseButton>
          </div>
        </div>

        <DataTable
          :columns="COPY_COLUMNS"
          :rows="copies"
          :loading="loadingCopies"
          :error="copiesError"
          empty-title="Belum ada eksemplar"
          empty-description="Klik Tambah eksemplar untuk membuat kode QR eksemplar baru."
          @retry="loadCopies(copiesMeta.page)"
        >
          <template #head-leading>
            <BaseCheckbox
              :model-value="allCurrentSelected"
              aria-label="Pilih semua eksemplar di halaman ini"
              @update:model-value="toggleSelectAll"
            />
          </template>

          <template #row-leading="{ row }">
            <BaseCheckbox
              :model-value="selectedIds.includes(row.id)"
              :aria-label="`Pilih eksemplar ${row.qrCode}`"
              @update:model-value="toggleSelectRow(row.id, $event)"
            />
          </template>

          <template #cell-qrCode="{ row }">
            <QrCodeText :code="row.qrCode" size="md" />
          </template>

          <template #cell-status="{ row }">
            <StatusBadge kind="copy" :value="row.status" />
          </template>

          <template #cell-conditionNotes="{ row }">
            <span class="text-body-sm text-on-surface-variant">
              {{ row.conditionNotes ?? '—' }}
            </span>
          </template>

          <template #cell-acquiredAt="{ row }">
            <DateText :value="row.acquiredAt" />
          </template>

          <template #cell-activeLoan="{ row }">
            <div v-if="row.activeLoan" class="text-body-sm">
              <RouterLink
                :to="`/admin/loans/${row.activeLoan.loanId}`"
                class="text-primary hover:underline font-medium block"
              >
                {{ row.activeLoan.memberName }}
              </RouterLink>
              <span class="text-on-surface-variant">
                JT: <DateText :value="row.activeLoan.dueDate" />
              </span>
            </div>
            <span v-else class="text-outline">—</span>
          </template>

          <template #cell-actions="{ row }">
            <div class="inline-flex items-center gap-1.5">
              <BaseButton
                variant="secondary"
                size="sm"
                :aria-label="`Cetak QR eksemplar ${row.qrCode}`"
                @click="openPrintLabelsForIds([row.id])"
              >
                <template #icon>
                  <Printer class="w-3.5 h-3.5" aria-hidden="true" />
                </template>
                Cetak QR
              </BaseButton>
              <BaseButton
                variant="secondary"
                size="sm"
                :disabled="row.status === 'BORROWED'"
                @click="openEditCopy(row)"
              >
                <template #icon>
                  <Wrench class="w-3.5 h-3.5" aria-hidden="true" />
                </template>
                Ubah status
              </BaseButton>
              <BaseButton
                variant="ghost"
                size="sm"
                :disabled="row.status === 'BORROWED'"
                @click="deleteCopyTarget = row"
              >
                <Trash2 class="w-3.5 h-3.5" aria-hidden="true" />
              </BaseButton>
            </div>
          </template>
        </DataTable>

        <PaginationBar
          :meta="copiesMeta"
          @update:page="loadCopies"
          @update:limit="
            copiesMeta.limit = $event;
            loadCopies(1);
          "
        />
      </section>
    </template>

    <!-- Modal Tambah Eksemplar -->
    <BaseModal :open="addModalOpen" title="Tambah eksemplar baru" @close="addModalOpen = false">
      <form class="flex flex-col gap-4" @submit.prevent="handleAddCopies">
        <FormField label="Jumlah Eksemplar (1–100)" :error="addErrors['quantity']" required>
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="addQuantity"
              type="number"
              :min="1"
              :max="100"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>

        <FormField label="Tanggal Perolehan (opsional)" :error="addErrors['acquiredAt']">
          <template #default="{ id }">
            <BaseInput :id="id" v-model="addAcquiredAt" type="date" />
          </template>
        </FormField>

        <FormField label="Catatan Kondisi (opsional)" :error="addErrors['conditionNotes']">
          <template #default="{ id }">
            <BaseTextarea
              :id="id"
              v-model="addNotes"
              :rows="2"
              placeholder="Contoh: Cetakan baru"
            />
          </template>
        </FormField>
      </form>
      <template #footer>
        <BaseButton variant="secondary" :disabled="addingCopies" @click="addModalOpen = false">
          Batal
        </BaseButton>
        <BaseButton variant="primary" :loading="addingCopies" @click="handleAddCopies">
          Buat eksemplar
        </BaseButton>
      </template>
    </BaseModal>

    <!-- Modal Ubah Status Eksemplar -->
    <BaseModal
      :open="Boolean(editCopyTarget)"
      :title="`Ubah status eksemplar ${editCopyTarget?.qrCode ?? ''}`"
      @close="editCopyTarget = null"
    >
      <div class="flex flex-col gap-4">
        <FormField label="Status Eksemplar" required>
          <template #default="{ id }">
            <BaseSelect
              :id="id"
              :model-value="editCopyStatus"
              :options="[
                { value: 'AVAILABLE', label: 'Tersedia' },
                { value: 'DAMAGED', label: 'Rusak' },
                { value: 'LOST', label: 'Hilang' },
              ]"
              @update:model-value="editCopyStatus = $event as 'AVAILABLE' | 'DAMAGED' | 'LOST'"
            />
          </template>
        </FormField>

        <FormField label="Catatan Kondisi">
          <template #default="{ id }">
            <BaseTextarea :id="id" v-model="editCopyNotes" :rows="3" />
          </template>
        </FormField>
      </div>
      <template #footer>
        <BaseButton variant="secondary" :disabled="updatingCopy" @click="editCopyTarget = null">
          Batal
        </BaseButton>
        <BaseButton variant="primary" :loading="updatingCopy" @click="handleUpdateCopy">
          Simpan status
        </BaseButton>
      </template>
    </BaseModal>

    <ConfirmDialog
      :open="deleteBookOpen"
      title="Hapus judul buku ini?"
      :message="`Buku &quot;${book?.title ?? ''}&quot; akan dihapus permanen bila tidak memiliki pinjaman aktif maupun riwayat pinjam.`"
      confirm-label="Hapus buku"
      danger
      :loading="deletingBook"
      @close="deleteBookOpen = false"
      @confirm="handleDeleteBook"
    />

    <ConfirmDialog
      :open="Boolean(deleteCopyTarget)"
      title="Hapus eksemplar?"
      :message="`Eksemplar dengan kode QR ${deleteCopyTarget?.qrCode ?? ''} akan dihapus permanen.`"
      confirm-label="Hapus eksemplar"
      danger
      :loading="deletingCopy"
      @close="deleteCopyTarget = null"
      @confirm="handleDeleteCopy"
    />
  </div>
</template>
