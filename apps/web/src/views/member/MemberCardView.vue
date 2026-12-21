<script setup lang="ts">
import { Ban, CircleAlert, Sun } from 'lucide-vue-next';
import { onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import DigitalLibraryCard from '@/components/loan/DigitalLibraryCard.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import MoneyText from '@/components/ui/MoneyText.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import { finesApi } from '@/services/fines.api';
import { loansApi } from '@/services/loans.api';
import { useAuthStore } from '@/stores/auth';
import { extractApiError } from '@/utils/api-error';

const auth = useAuthStore();

const loading = ref(true);
const error = ref<string | null>(null);
const unpaidFinesTotal = ref(0);
const overdueCount = ref(0);

async function loadCardData(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    const [, finesRes, overdueRes] = await Promise.all([
      auth.refreshMe(),
      finesApi.list({ status: 'UNPAID', limit: 1 }),
      loansApi.list({ status: 'BORROWED', overdue: true, limit: 1 }),
    ]);
    unpaidFinesTotal.value = finesRes.summary.unpaidTotal;
    overdueCount.value = overdueRes.meta.total;
  } catch (err) {
    error.value = extractApiError(err).message;
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadCardData();
});
</script>

<template>
  <div class="max-w-xl mx-auto flex flex-col gap-6">
    <header class="text-center flex flex-col gap-1.5">
      <h1 class="text-display-md text-on-surface">Kartu perpus digital</h1>
      <p class="text-body-md text-on-surface-variant">
        Tunjukkan kode QR ini kepada petugas di meja sirkulasi saat meminjam atau mengembalikan
        buku.
      </p>
    </header>

    <ErrorState v-if="error" :message="error" @retry="loadCardData" />

    <div v-else-if="loading" class="max-w-[420px] w-full mx-auto flex flex-col gap-3">
      <SkeletonBlock class-name="h-[460px] w-full" />
    </div>

    <template v-else-if="auth.memberCard">
      <!-- Peringatan Suspended -->
      <div
        v-if="auth.memberCard.status === 'SUSPENDED'"
        role="alert"
        class="bg-error-container text-on-error-container p-4 rounded border border-error/40 flex items-start gap-3"
      >
        <Ban class="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div class="text-body-sm">
          <p class="font-semibold">Akun keanggotaan Anda sedang ditangguhkan.</p>
          <p class="mt-0.5">
            Peminjaman baru dan perpanjangan dinonaktifkan sementara. Silakan hubungi petugas
            perpustakaan untuk informasi lebih lanjut.
          </p>
        </div>
      </div>

      <!-- Peringatan Denda / Overdue -->
      <div
        v-if="unpaidFinesTotal > 0 || overdueCount > 0"
        role="alert"
        class="bg-warning-container text-on-warning-container p-4 rounded border border-warning/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div class="flex items-start gap-3 text-body-sm">
          <CircleAlert class="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p v-if="overdueCount > 0" class="font-semibold tabular">
              Anda memiliki {{ overdueCount }} buku terlambat dikembalikan.
            </p>
            <p v-if="unpaidFinesTotal > 0" class="mt-0.5">
              Total denda belum lunas:
              <MoneyText :amount="unpaidFinesTotal" class="font-semibold" />
            </p>
          </div>
        </div>
        <RouterLink
          :to="unpaidFinesTotal > 0 ? '/member/loans?tab=fines' : '/member/loans'"
          class="text-label-md underline font-semibold shrink-0"
        >
          Lihat rincian
        </RouterLink>
      </div>

      <DigitalLibraryCard :card="auth.memberCard" />

      <div
        class="bg-surface-container-low px-4 py-3 rounded border border-outline-variant/50 flex items-center gap-3 text-body-sm text-on-surface-variant max-w-[420px] mx-auto w-full"
      >
        <Sun class="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
        <span>
          Tips: Tingkatkan kecerahan layar ponsel Anda agar pemindai kamera maupun USB membaca kode
          QR lebih cepat.
        </span>
      </div>
    </template>
  </div>
</template>
