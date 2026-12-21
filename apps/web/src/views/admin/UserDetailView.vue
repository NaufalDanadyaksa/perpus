<script setup lang="ts">
import type { FineDto, LoanDto, MemberCardDto, UserDetailDto } from '@perpus/shared';
import { ArrowLeft, CreditCard, Trash2 } from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import DigitalLibraryCard from '@/components/loan/DigitalLibraryCard.vue';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import DataTable, { type TableColumn } from '@/components/ui/DataTable.vue';
import DateText from '@/components/ui/DateText.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import MoneyText from '@/components/ui/MoneyText.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import TabNav from '@/components/ui/TabNav.vue';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import { finesApi } from '@/services/fines.api';
import { loansApi } from '@/services/loans.api';
import { usersApi } from '@/services/users.api';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';
import { useToastStore } from '@/stores/toast';
import { extractApiError } from '@/utils/api-error';

const LOAN_COLUMNS: ReadonlyArray<TableColumn> = [
  { key: 'loanCode', label: 'Kode' },
  { key: 'bookTitle', label: 'Judul & QR' },
  { key: 'borrowedAt', label: 'Tgl Pinjam' },
  { key: 'dueDate', label: 'Jatuh Tempo' },
  { key: 'status', label: 'Status' },
];

const FINE_COLUMNS: ReadonlyArray<TableColumn> = [
  { key: 'bookTitle', label: 'Buku' },
  { key: 'type', label: 'Jenis' },
  { key: 'amount', label: 'Nominal', align: 'right' },
  { key: 'status', label: 'Status' },
  { key: 'createdAt', label: 'Tanggal' },
];

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const settings = useSettingsStore();
const toast = useToastStore();

const userId = computed(() => String(route.params['id'] ?? ''));

const user = ref<UserDetailDto | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);

const activeTab = ref<'loans' | 'fines'>('loans');
const loans = ref<LoanDto[]>([]);
const fines = ref<FineDto[]>([]);
const subLoading = ref(false);

const cardModalOpen = ref(false);
const deleteOpen = ref(false);
const deleting = ref(false);

const memberCardPreview = computed<MemberCardDto | null>(() => {
  if (!user.value || !user.value.memberQrCode) {
    return null;
  }
  return {
    id: user.value.id,
    name: user.value.name,
    email: user.value.email,
    status: user.value.status,
    memberQrCode: user.value.memberQrCode,
    avatarUrl: user.value.avatarUrl,
    activeLoansCount: user.value.stats.activeLoans,
    maxBooksPerMember: settings.publicSettings.maxBooksPerMember,
    joinedAt: user.value.createdAt,
    libraryName: settings.libraryName,
  };
});

async function loadUser(): Promise<void> {
  if (!userId.value) {
    return;
  }
  loading.value = true;
  error.value = null;
  try {
    user.value = await usersApi.getDetail(userId.value);
    if (user.value.role === 'MEMBER') {
      subLoading.value = true;
      const [loansRes, finesRes] = await Promise.all([
        loansApi.list({ memberId: user.value.id, limit: 25 }),
        finesApi.list({ memberId: user.value.id, limit: 25 }),
      ]);
      loans.value = loansRes.items;
      fines.value = finesRes.items;
    }
  } catch (err) {
    error.value = extractApiError(err).message;
  } finally {
    loading.value = false;
    subLoading.value = false;
  }
}

async function handleDeleteUser(): Promise<void> {
  if (!user.value) {
    return;
  }
  deleting.value = true;
  try {
    await usersApi.remove(user.value.id);
    toast.success('Pengguna dihapus', `Akun ${user.value.name} telah dihapus.`);
    await router.push('/admin/users');
  } catch (err) {
    deleteOpen.value = false;
    toast.error('Tidak dapat menghapus pengguna', extractApiError(err).message);
  } finally {
    deleting.value = false;
  }
}

watch(
  userId,
  () => {
    void loadUser();
  },
  { immediate: true },
);
</script>

<template>
  <div class="flex flex-col gap-6">
    <div>
      <RouterLink
        to="/admin/users"
        class="inline-flex items-center gap-1.5 text-label-lg text-on-surface-variant hover:text-primary"
      >
        <ArrowLeft class="w-4 h-4" aria-hidden="true" />
        <span>Kembali ke master pengguna</span>
      </RouterLink>
    </div>

    <ErrorState v-if="error" :message="error" @retry="loadUser" />
    <SkeletonBlock v-else-if="loading" class-name="h-44 w-full" />

    <template v-else-if="user">
      <section
        class="bg-surface-container-lowest p-6 rounded border border-outline-variant/60 flex flex-col gap-5"
      >
        <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div class="flex items-start gap-4 min-w-0">
            <UserAvatar :src="user.avatarUrl" :name="user.name" size="lg" />
            <div class="flex flex-col gap-1.5 min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <StatusBadge kind="role" :value="user.role" />
                <StatusBadge kind="user" :value="user.status" />
              </div>
              <h2 class="text-headline-md text-on-surface truncate">{{ user.name }}</h2>
              <p class="text-body-md text-on-surface-variant truncate">{{ user.email }}</p>
              <p v-if="user.suspendedReason" class="text-body-sm text-error mt-1">
                Alasan penangguhan: {{ user.suspendedReason }}
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <BaseButton
              v-if="memberCardPreview"
              variant="secondary"
              size="sm"
              @click="cardModalOpen = true"
            >
              <template #icon>
                <CreditCard class="w-4 h-4" aria-hidden="true" />
              </template>
              Lihat kartu digital
            </BaseButton>
            <BaseButton
              v-if="auth.isAdmin && user.id !== auth.user?.id"
              variant="ghost"
              size="sm"
              @click="deleteOpen = true"
            >
              <template #icon>
                <Trash2 class="w-4 h-4" aria-hidden="true" />
              </template>
              Hapus akun
            </BaseButton>
          </div>
        </div>

        <dl
          class="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-outline-variant/50 text-body-sm"
        >
          <div>
            <dt class="text-on-surface-variant">Kode QR</dt>
            <dd class="mt-0.5">
              <QrCodeText v-if="user.memberQrCode" :code="user.memberQrCode" size="md" />
              <span v-else>—</span>
            </dd>
          </div>
          <div>
            <dt class="text-on-surface-variant">Pinjaman Aktif / Total</dt>
            <dd class="text-title-md text-on-surface tabular mt-0.5">
              {{ user.stats.activeLoans }} / {{ user.stats.totalLoans }}
            </dd>
          </div>
          <div>
            <dt class="text-on-surface-variant">Denda Belum Lunas</dt>
            <dd
              :class="[
                'text-title-md mt-0.5',
                user.stats.unpaidFinesTotal > 0 ? 'text-error' : 'text-on-surface',
              ]"
            >
              <MoneyText :amount="user.stats.unpaidFinesTotal" />
            </dd>
          </div>
          <div>
            <dt class="text-on-surface-variant">Telepon &amp; Bergabung</dt>
            <dd class="text-on-surface mt-0.5">
              <span>{{ user.phone ?? '—' }}</span>
              <span class="block text-on-surface-variant">
                <DateText :value="user.createdAt" />
              </span>
            </dd>
          </div>
        </dl>
      </section>

      <template v-if="user.role === 'MEMBER'">
        <TabNav
          :model-value="activeTab"
          :tabs="[
            { key: 'loans', label: 'Riwayat Pinjaman', count: loans.length },
            { key: 'fines', label: 'Denda', count: fines.length },
          ]"
          @update:model-value="activeTab = $event as 'loans' | 'fines'"
        />

        <DataTable
          v-if="activeTab === 'loans'"
          :columns="LOAN_COLUMNS"
          :rows="loans"
          :loading="subLoading"
          empty-title="Belum ada pinjaman"
          empty-description="Member ini belum memiliki catatan peminjaman."
        >
          <template #cell-loanCode="{ row }">
            <RouterLink
              :to="`/admin/loans/${row.id}`"
              class="font-mono text-mono-sm text-primary hover:underline"
            >
              {{ row.loanCode }}
            </RouterLink>
          </template>
          <template #cell-bookTitle="{ row }">
            <span class="block text-on-surface">{{ row.bookTitle }}</span>
            <QrCodeText :code="row.copyQrCode" size="sm" />
          </template>
          <template #cell-borrowedAt="{ row }">
            <DateText :value="row.borrowedAt" />
          </template>
          <template #cell-dueDate="{ row }">
            <DateText :value="row.dueDate" />
          </template>
          <template #cell-status="{ row }">
            <StatusBadge
              kind="loan"
              :value="row.status"
              :overdue="row.isOverdue"
              :overdue-days="row.overdueDays"
            />
          </template>
        </DataTable>

        <DataTable
          v-else
          :columns="FINE_COLUMNS"
          :rows="fines"
          :loading="subLoading"
          empty-title="Tidak ada denda"
          empty-description="Member ini tidak memiliki catatan denda."
        >
          <template #cell-type="{ row }">
            <StatusBadge kind="fineType" :value="row.type" />
          </template>
          <template #cell-amount="{ row }">
            <MoneyText :amount="row.amount" class="font-semibold" />
          </template>
          <template #cell-status="{ row }">
            <StatusBadge kind="fine" :value="row.status" />
          </template>
          <template #cell-createdAt="{ row }">
            <DateText :value="row.createdAt" />
          </template>
        </DataTable>
      </template>
    </template>

    <BaseModal
      :open="cardModalOpen"
      title="Kartu Perpus Digital"
      max-width-class="max-w-md"
      @close="cardModalOpen = false"
    >
      <DigitalLibraryCard v-if="memberCardPreview" :card="memberCardPreview" />
    </BaseModal>

    <ConfirmDialog
      :open="deleteOpen"
      title="Hapus akun pengguna?"
      :message="`Akun ${user?.name ?? ''} akan dihapus permanen bila tidak memiliki riwayat peminjaman maupun denda.`"
      confirm-label="Hapus pengguna"
      danger
      :loading="deleting"
      @close="deleteOpen = false"
      @confirm="handleDeleteUser"
    />
  </div>
</template>
