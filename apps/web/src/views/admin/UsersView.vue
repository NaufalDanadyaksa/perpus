<script setup lang="ts">
import {
  createUserSchema,
  updateUserSchema,
  updateUserStatusSchema,
  type PaginatedMeta,
  type Role,
  type UserListItemDto,
  type UserStatus,
} from '@perpus/shared';
import { useDebounceFn } from '@vueuse/core';
import { Ban, CheckCircle2, Eye, Pencil, Plus, Search } from 'lucide-vue-next';
import { computed, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import DataTable, { type TableColumn } from '@/components/ui/DataTable.vue';
import DateText from '@/components/ui/DateText.vue';
import FormField from '@/components/ui/FormField.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import TabNav from '@/components/ui/TabNav.vue';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import { usersApi } from '@/services/users.api';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { extractApiError, zodIssuesToFieldErrors } from '@/utils/api-error';

type UserTab = 'MEMBER' | 'STAFF_ADMIN';

const COLUMNS: ReadonlyArray<TableColumn> = [
  { key: 'name', label: 'Pengguna' },
  { key: 'memberQrCode', label: 'Kode QR' },
  { key: 'role', label: 'Peran' },
  { key: 'status', label: 'Status' },
  { key: 'createdAt', label: 'Bergabung' },
  { key: 'actions', label: 'Aksi', align: 'right' },
];

const auth = useAuthStore();
const toast = useToastStore();

const activeTab = ref<UserTab>('MEMBER');
const staffRoleFilter = ref<'STAFF' | 'ADMIN'>('STAFF');
const statusFilter = ref<'' | UserStatus>('');
const search = ref('');
const page = ref(1);
const limit = ref(20);

const rows = ref<UserListItemDto[]>([]);
const meta = ref<PaginatedMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
const loading = ref(true);
const error = ref<string | null>(null);

// Create/Edit modal
const formOpen = ref(false);
const editingUser = ref<UserListItemDto | null>(null);
const formName = ref('');
const formEmail = ref('');
const formPassword = ref('');
const formPhone = ref('');
const formAddress = ref('');
const formRole = ref<Role>('MEMBER');
const formErrors = ref<Record<string, string>>({});
const savingForm = ref(false);

// Status modal
const statusTarget = ref<UserListItemDto | null>(null);
const suspendReason = ref('');
const statusError = ref<string | undefined>(undefined);
const savingStatus = ref(false);

const tabs = computed(() => {
  const base = [{ key: 'MEMBER', label: 'Member' }];
  if (auth.isAdmin) {
    base.push({ key: 'STAFF_ADMIN', label: 'Karyawan & Admin' });
  }
  return base;
});

async function fetchUsers(): Promise<void> {
  loading.value = true;
  error.value = null;
  const role: Role = activeTab.value === 'MEMBER' ? 'MEMBER' : staffRoleFilter.value;
  try {
    const res = await usersApi.list({
      page: page.value,
      limit: limit.value,
      role,
      ...(statusFilter.value ? { status: statusFilter.value } : {}),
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
  void fetchUsers();
}, 300);

function openCreateModal(): void {
  editingUser.value = null;
  formName.value = '';
  formEmail.value = '';
  formPassword.value = '';
  formPhone.value = '';
  formAddress.value = '';
  formRole.value = auth.isAdmin && activeTab.value === 'STAFF_ADMIN' ? 'STAFF' : 'MEMBER';
  formErrors.value = {};
  formOpen.value = true;
}

function openEditModal(user: UserListItemDto): void {
  editingUser.value = user;
  formName.value = user.name;
  formEmail.value = user.email;
  formPassword.value = '';
  formPhone.value = user.phone ?? '';
  formAddress.value = '';
  formRole.value = user.role;
  formErrors.value = {};
  formOpen.value = true;
}

async function handleSaveForm(): Promise<void> {
  formErrors.value = {};
  savingForm.value = true;
  try {
    if (editingUser.value) {
      const parsed = updateUserSchema.safeParse({
        name: formName.value,
        phone: formPhone.value.trim() ? formPhone.value.trim() : null,
        ...(formAddress.value.trim() ? { address: formAddress.value.trim() } : {}),
      });
      if (!parsed.success) {
        formErrors.value = zodIssuesToFieldErrors(parsed.error);
        return;
      }
      await usersApi.update(editingUser.value.id, parsed.data);
      toast.success('Pengguna diperbarui', `Data ${formName.value} berhasil disimpan.`);
    } else {
      const parsed = createUserSchema.safeParse({
        name: formName.value,
        email: formEmail.value,
        password: formPassword.value,
        role: auth.isAdmin ? formRole.value : 'MEMBER',
        phone: formPhone.value.trim() ? formPhone.value.trim() : null,
        address: formAddress.value.trim() ? formAddress.value.trim() : null,
      });
      if (!parsed.success) {
        formErrors.value = zodIssuesToFieldErrors(parsed.error);
        return;
      }
      await usersApi.create(parsed.data);
      toast.success('Pengguna ditambahkan', `Akun ${formName.value} berhasil dibuat.`);
    }
    formOpen.value = false;
    await fetchUsers();
  } catch (err) {
    const apiErr = extractApiError(err);
    formErrors.value = apiErr.fieldErrors;
    toast.error('Gagal menyimpan pengguna', apiErr.message);
  } finally {
    savingForm.value = false;
  }
}

function openStatusModal(user: UserListItemDto): void {
  statusTarget.value = user;
  suspendReason.value = '';
  statusError.value = undefined;
}

async function handleUpdateStatus(): Promise<void> {
  if (!statusTarget.value) {
    return;
  }
  const nextStatus: UserStatus = statusTarget.value.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
  const parsed = updateUserStatusSchema.safeParse({
    status: nextStatus,
    ...(nextStatus === 'SUSPENDED' ? { reason: suspendReason.value.trim() } : {}),
  });
  if (!parsed.success) {
    statusError.value = parsed.error.issues[0]?.message ?? 'Alasan penangguhan wajib diisi.';
    return;
  }

  savingStatus.value = true;
  try {
    await usersApi.updateStatus(statusTarget.value.id, parsed.data);
    toast.success(
      nextStatus === 'SUSPENDED' ? 'Akun ditangguhkan' : 'Akun diaktifkan',
      `Status ${statusTarget.value.name} berhasil diperbarui.`,
    );
    statusTarget.value = null;
    await fetchUsers();
  } catch (err) {
    toast.error('Gagal mengubah status', extractApiError(err).message);
  } finally {
    savingStatus.value = false;
  }
}

onMounted(() => {
  void fetchUsers();
});
</script>

<template>
  <div class="flex flex-col gap-6">
    <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h2 class="text-headline-lg text-on-surface">Master pengguna</h2>
        <p class="text-body-md text-on-surface-variant">
          Kelola akun member perpustakaan{{ auth.isAdmin ? ', petugas, dan admin' : '' }}.
        </p>
      </div>
      <BaseButton variant="primary" @click="openCreateModal">
        <template #icon>
          <Plus class="w-4 h-4" aria-hidden="true" />
        </template>
        Tambah pengguna
      </BaseButton>
    </header>

    <TabNav
      :model-value="activeTab"
      :tabs="tabs"
      @update:model-value="
        activeTab = $event as UserTab;
        page = 1;
        fetchUsers();
      "
    />

    <div
      class="bg-surface-container-lowest p-4 rounded border border-outline-variant/50 grid grid-cols-1 md:grid-cols-12 gap-3"
    >
      <div class="md:col-span-6">
        <BaseInput
          v-model="search"
          type="search"
          has-leading-icon
          placeholder="Cari nama, email, atau kode QR persis..."
          aria-label="Cari pengguna"
          @update:model-value="debouncedFetch"
        >
          <template #leading>
            <Search class="w-4 h-4" aria-hidden="true" />
          </template>
        </BaseInput>
      </div>

      <div v-if="activeTab === 'STAFF_ADMIN' && auth.isAdmin" class="md:col-span-3">
        <BaseSelect
          :model-value="staffRoleFilter"
          :options="[
            { value: 'STAFF', label: 'Petugas (Staff)' },
            { value: 'ADMIN', label: 'Admin' },
          ]"
          aria-label="Filter peran karyawan"
          @update:model-value="
            staffRoleFilter = $event as 'STAFF' | 'ADMIN';
            page = 1;
            fetchUsers();
          "
        />
      </div>

      <div class="md:col-span-3">
        <BaseSelect
          :model-value="statusFilter"
          placeholder="Semua status"
          :options="[
            { value: 'ACTIVE', label: 'Aktif' },
            { value: 'SUSPENDED', label: 'Ditangguhkan' },
          ]"
          aria-label="Filter status akun"
          @update:model-value="
            statusFilter = $event as '' | UserStatus;
            page = 1;
            fetchUsers();
          "
        />
      </div>
    </div>

    <DataTable
      :columns="COLUMNS"
      :rows="rows"
      :loading="loading"
      :error="error"
      empty-title="Tidak ada pengguna ditemukan"
      empty-description="Coba ubah kata kunci pencarian atau filter status."
      @retry="fetchUsers"
    >
      <template #cell-name="{ row }">
        <div class="flex items-center gap-2.5 min-w-0">
          <UserAvatar :src="row.avatarUrl" :name="row.name" size="sm" />
          <div class="min-w-0">
            <RouterLink
              :to="`/admin/users/${row.id}`"
              class="text-title-md text-on-surface hover:text-primary block truncate"
            >
              {{ row.name }}
            </RouterLink>
            <span class="text-body-sm text-on-surface-variant block truncate">{{ row.email }}</span>
          </div>
        </div>
      </template>

      <template #cell-memberQrCode="{ row }">
        <QrCodeText v-if="row.memberQrCode" :code="row.memberQrCode" size="sm" />
        <span v-else class="text-outline">—</span>
      </template>

      <template #cell-role="{ row }">
        <StatusBadge kind="role" :value="row.role" />
      </template>

      <template #cell-status="{ row }">
        <StatusBadge kind="user" :value="row.status" />
      </template>

      <template #cell-createdAt="{ row }">
        <DateText :value="row.createdAt" />
      </template>

      <template #cell-actions="{ row }">
        <div class="inline-flex items-center gap-1.5">
          <BaseButton variant="ghost" size="sm" @click="openEditModal(row)">
            <Pencil class="w-3.5 h-3.5" aria-hidden="true" />
          </BaseButton>
          <BaseButton
            v-if="row.id !== auth.user?.id"
            variant="ghost"
            size="sm"
            :title="row.status === 'ACTIVE' ? 'Tangguhkan akun' : 'Aktifkan kembali'"
            @click="openStatusModal(row)"
          >
            <Ban v-if="row.status === 'ACTIVE'" class="w-3.5 h-3.5 text-error" aria-hidden="true" />
            <CheckCircle2 v-else class="w-3.5 h-3.5 text-success" aria-hidden="true" />
          </BaseButton>
          <RouterLink :to="`/admin/users/${row.id}`">
            <BaseButton variant="secondary" size="sm">
              <template #icon>
                <Eye class="w-3.5 h-3.5" aria-hidden="true" />
              </template>
              Detail
            </BaseButton>
          </RouterLink>
        </div>
      </template>
    </DataTable>

    <PaginationBar
      :meta="meta"
      @update:page="
        page = $event;
        fetchUsers();
      "
      @update:limit="
        limit = $event;
        page = 1;
        fetchUsers();
      "
    />

    <!-- Modal Tambah / Edit Pengguna -->
    <BaseModal
      :open="formOpen"
      :title="editingUser ? 'Edit data pengguna' : 'Tambah pengguna baru'"
      @close="formOpen = false"
    >
      <form class="flex flex-col gap-4" @submit.prevent="handleSaveForm">
        <FormField label="Nama Lengkap" :error="formErrors['name']" required>
          <template #default="{ id, invalid, describedBy }">
            <BaseInput :id="id" v-model="formName" :invalid="invalid" :described-by="describedBy" />
          </template>
        </FormField>

        <FormField v-if="!editingUser" label="Email" :error="formErrors['email']" required>
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="formEmail"
              type="email"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>

        <FormField
          v-if="!editingUser"
          label="Password Awal"
          hint="Minimal 8 karakter"
          :error="formErrors['password']"
          required
        >
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="formPassword"
              type="password"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>

        <FormField v-if="!editingUser" label="Peran">
          <template #default="{ id }">
            <BaseSelect
              :id="id"
              :model-value="formRole"
              :disabled="!auth.isAdmin"
              :options="[
                { value: 'MEMBER', label: 'Member' },
                { value: 'STAFF', label: 'Petugas (Staff)' },
                { value: 'ADMIN', label: 'Admin' },
              ]"
              @update:model-value="formRole = $event as Role"
            />
          </template>
        </FormField>

        <FormField label="Nomor Telepon" :error="formErrors['phone']">
          <template #default="{ id }">
            <BaseInput :id="id" v-model="formPhone" type="tel" />
          </template>
        </FormField>

        <FormField label="Alamat" :error="formErrors['address']">
          <template #default="{ id }">
            <BaseTextarea :id="id" v-model="formAddress" :rows="2" />
          </template>
        </FormField>
      </form>
      <template #footer>
        <BaseButton variant="secondary" :disabled="savingForm" @click="formOpen = false">
          Batal
        </BaseButton>
        <BaseButton variant="primary" :loading="savingForm" @click="handleSaveForm">
          Simpan
        </BaseButton>
      </template>
    </BaseModal>

    <!-- Modal Suspend / Aktifkan -->
    <BaseModal
      :open="Boolean(statusTarget)"
      :title="
        statusTarget?.status === 'ACTIVE'
          ? `Tangguhkan akun ${statusTarget.name}?`
          : `Aktifkan kembali ${statusTarget?.name ?? ''}?`
      "
      @close="statusTarget = null"
    >
      <div class="flex flex-col gap-4">
        <p class="text-body-md text-on-surface-variant">
          {{
            statusTarget?.status === 'ACTIVE'
              ? 'Pengguna yang ditangguhkan tidak dapat meminjam atau memperpanjang buku, dan seluruh sesi aktifnya akan dicabut.'
              : 'Pengguna akan dapat kembali menggunakan layanan peminjaman sesuai ketentuan.'
          }}
        </p>

        <FormField
          v-if="statusTarget?.status === 'ACTIVE'"
          label="Alasan Penangguhan"
          :error="statusError"
          required
        >
          <template #default="{ id, invalid, describedBy }">
            <BaseTextarea
              :id="id"
              v-model="suspendReason"
              :rows="3"
              placeholder="Tuliskan alasan penangguhan akun..."
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>
      </div>
      <template #footer>
        <BaseButton variant="secondary" :disabled="savingStatus" @click="statusTarget = null">
          Batal
        </BaseButton>
        <BaseButton
          :variant="statusTarget?.status === 'ACTIVE' ? 'danger' : 'primary'"
          :loading="savingStatus"
          @click="handleUpdateStatus"
        >
          {{ statusTarget?.status === 'ACTIVE' ? 'Tangguhkan akun' : 'Aktifkan akun' }}
        </BaseButton>
      </template>
    </BaseModal>
  </div>
</template>
