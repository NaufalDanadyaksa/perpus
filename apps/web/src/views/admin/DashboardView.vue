<script setup lang="ts">
import { formatRupiah, type DashboardDto } from '@perpus/shared';
import {
  ArrowRight,
  Banknote,
  BookCopy,
  BookOpen,
  BookUp,
  Clock,
  Receipt,
  Users,
} from 'lucide-vue-next';
import { computed, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import BookCover from '@/components/book/BookCover.vue';
import KpiCard from '@/components/charts/KpiCard.vue';
import TrendChart from '@/components/charts/TrendChart.vue';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import DateText from '@/components/ui/DateText.vue';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import MoneyText from '@/components/ui/MoneyText.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import { reportsApi } from '@/services/reports.api';
import { extractApiError } from '@/utils/api-error';

type DashboardRange = '7d' | '30d' | '12m';

const RANGE_OPTIONS: ReadonlyArray<{ value: DashboardRange; label: string }> = [
  { value: '7d', label: '7 hari' },
  { value: '30d', label: '30 hari' },
  { value: '12m', label: '12 bulan' },
];

const range = ref<DashboardRange>('30d');
const data = ref<DashboardDto | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);

const copySegments = computed(() => {
  const kpi = data.value?.kpi;
  if (!kpi || kpi.totalCopies === 0) {
    return { available: 0, borrowed: 0, damaged: 0, lost: 0 };
  }
  const total = kpi.totalCopies;
  return {
    available: (kpi.availableCopies / total) * 100,
    borrowed: (kpi.borrowedCopies / total) * 100,
    damaged: (kpi.damagedCopies / total) * 100,
    lost: (kpi.lostCopies / total) * 100,
  };
});

async function loadDashboard(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    data.value = await reportsApi.getDashboard(range.value);
  } catch (err) {
    error.value = extractApiError(err).message;
  } finally {
    loading.value = false;
  }
}

function selectRange(next: DashboardRange): void {
  if (range.value === next) {
    return;
  }
  range.value = next;
  void loadDashboard();
}

onMounted(() => {
  void loadDashboard();
});
</script>

<template>
  <div class="flex flex-col gap-8">
    <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h2 class="text-headline-lg text-on-surface">Dashboard statistik perpustakaan</h2>
        <p class="text-body-md text-on-surface-variant">
          Ringkasan koleksi, sirkulasi aktif, tren peminjaman, dan daftar keterlambatan.
        </p>
      </div>
      <div class="flex items-center gap-2">
        <RouterLink
          to="/admin/counter/borrow"
          class="px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-container text-label-lg transition-colors"
        >
          Counter Pinjam
        </RouterLink>
        <RouterLink
          to="/admin/counter/return"
          class="px-4 py-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low text-label-lg transition-colors"
        >
          Counter Kembali
        </RouterLink>
      </div>
    </header>

    <ErrorState v-if="error" :message="error" @retry="loadDashboard" />

    <template v-else-if="loading && !data">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SkeletonBlock v-for="n in 4" :key="n" class-name="h-32 w-full" />
      </div>
      <SkeletonBlock class-name="h-80 w-full" />
    </template>

    <template v-else-if="data">
      <!-- Baris KPI Utama -->
      <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Judul Buku"
          :value="data.kpi.totalBooks.toLocaleString('id-ID')"
          :icon="BookOpen"
          to="/admin/books"
        />

        <KpiCard
          label="Total Eksemplar"
          :value="data.kpi.totalCopies.toLocaleString('id-ID')"
          :icon="BookCopy"
          :subtext="`${String(data.kpi.availableCopies)} tersedia`"
        >
          <template #footer>
            <div class="flex flex-col gap-1.5 pt-1">
              <div class="h-2 w-full rounded-full overflow-hidden bg-surface-container flex">
                <div
                  class="bg-success h-full"
                  :style="{ width: `${String(copySegments.available)}%` }"
                  :title="`Tersedia: ${String(data.kpi.availableCopies)}`"
                />
                <div
                  class="bg-secondary h-full"
                  :style="{ width: `${String(copySegments.borrowed)}%` }"
                  :title="`Dipinjam: ${String(data.kpi.borrowedCopies)}`"
                />
                <div
                  class="bg-warning h-full"
                  :style="{ width: `${String(copySegments.damaged)}%` }"
                  :title="`Rusak: ${String(data.kpi.damagedCopies)}`"
                />
                <div
                  class="bg-error h-full"
                  :style="{ width: `${String(copySegments.lost)}%` }"
                  :title="`Hilang: ${String(data.kpi.lostCopies)}`"
                />
              </div>
              <div
                class="flex flex-wrap gap-x-2.5 gap-y-0.5 text-label-sm text-on-surface-variant tabular"
              >
                <span>Dipinjam {{ data.kpi.borrowedCopies }}</span>
                <span>Rusak {{ data.kpi.damagedCopies }}</span>
                <span>Hilang {{ data.kpi.lostCopies }}</span>
              </div>
            </div>
          </template>
        </KpiCard>

        <KpiCard
          label="Pinjaman Aktif"
          :value="data.kpi.activeLoans.toLocaleString('id-ID')"
          :icon="BookUp"
          to="/admin/loans"
        />

        <KpiCard
          label="Pinjaman Terlambat"
          :value="data.kpi.overdueLoans.toLocaleString('id-ID')"
          :icon="Clock"
          :alert="data.kpi.overdueLoans > 0"
          :subtext="data.kpi.overdueLoans > 0 ? 'Perlu tindak lanjut' : 'Semua tepat waktu'"
          to="/admin/loans?tab=overdue"
        />
      </section>

      <!-- Baris KPI Sekunder (Member & Denda) -->
      <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <KpiCard
          label="Member Aktif"
          :value="data.kpi.activeMembers.toLocaleString('id-ID')"
          :icon="Users"
          to="/admin/users"
        />

        <KpiCard
          label="Denda Belum Lunas"
          :value="formatRupiah(data.kpi.unpaidFinesTotal)"
          :icon="Receipt"
          :alert="data.kpi.unpaidFinesTotal > 0"
          to="/admin/fines"
        />

        <KpiCard
          v-if="data.kpi.monthlyFineRevenue !== undefined"
          label="Pendapatan Denda Bulan Ini"
          :value="formatRupiah(data.kpi.monthlyFineRevenue)"
          :icon="Banknote"
          subtext="Khusus Admin"
          to="/admin/reports"
        />
      </section>

      <!-- Grafik Tren Peminjaman vs Pengembalian -->
      <section
        class="bg-surface-container-lowest p-6 rounded border border-outline-variant/50 flex flex-col gap-5"
      >
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 class="text-title-lg text-on-surface">Tren Peminjaman &amp; Pengembalian</h3>
            <p class="text-body-sm text-on-surface-variant">
              Perbandingan volume sirkulasi harian/bulanan berdasarkan zona waktu WIB.
            </p>
          </div>
          <div
            class="inline-flex rounded border border-outline-variant bg-surface-container-low p-0.5 self-start"
          >
            <button
              v-for="opt in RANGE_OPTIONS"
              :key="opt.value"
              type="button"
              :class="[
                'px-3 py-1.5 rounded-sm text-label-md transition-colors cursor-pointer',
                range === opt.value
                  ? 'bg-primary text-on-primary font-medium'
                  : 'text-on-surface-variant hover:text-on-surface',
              ]"
              @click="selectRange(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <SkeletonBlock v-if="loading" class-name="h-72 w-full" />
        <TrendChart v-else :points="data.trend" />
      </section>

      <!-- Top 10 Buku & Pinjaman Terlambat -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- Top 10 Buku Terpopuler -->
        <div
          class="lg:col-span-5 bg-surface-container-lowest p-6 rounded border border-outline-variant/50 flex flex-col gap-4"
        >
          <div class="flex items-center justify-between gap-2">
            <div>
              <h3 class="text-title-lg text-on-surface">Top 10 Buku Terpopuler</h3>
              <p class="text-body-sm text-on-surface-variant">90 hari terakhir</p>
            </div>
          </div>

          <EmptyState
            v-if="data.topBooks.length === 0"
            title="Belum ada data"
            description="Statistik buku terpopuler akan muncul setelah ada transaksi peminjaman."
          />

          <ol v-else class="divide-y divide-outline-variant/50">
            <li
              v-for="(item, idx) in data.topBooks"
              :key="item.bookId"
              class="py-3 flex items-center justify-between gap-3"
            >
              <div class="flex items-center gap-3 min-w-0">
                <span class="w-5 text-label-md text-outline tabular shrink-0">
                  {{ idx + 1 }}.
                </span>
                <div class="w-9 shrink-0">
                  <BookCover :src="item.coverUrl" :alt="item.title" />
                </div>
                <div class="min-w-0">
                  <RouterLink
                    :to="`/admin/books/${item.bookId}`"
                    class="text-title-md text-on-surface hover:text-primary block truncate"
                  >
                    {{ item.title }}
                  </RouterLink>
                  <p class="text-body-sm text-on-surface-variant truncate">{{ item.author }}</p>
                </div>
              </div>
              <span
                class="px-2.5 py-0.5 rounded-sm bg-surface-container-high text-on-surface text-label-md tabular shrink-0"
              >
                {{ item.borrowCount }}×
              </span>
            </li>
          </ol>
        </div>

        <!-- Pinjaman Terlambat -->
        <div
          class="lg:col-span-7 bg-surface-container-lowest p-6 rounded border border-outline-variant/50 flex flex-col gap-4"
        >
          <div class="flex items-center justify-between gap-2">
            <div>
              <h3 class="text-title-lg text-on-surface">Pinjaman Terlambat</h3>
              <p class="text-body-sm text-on-surface-variant">
                Diurutkan dari jatuh tempo paling lama (maks. 20 teratas)
              </p>
            </div>
            <RouterLink
              to="/admin/loans?tab=overdue"
              class="inline-flex items-center gap-1 text-label-md text-primary hover:underline shrink-0"
            >
              <span>Lihat semua</span>
              <ArrowRight class="w-3.5 h-3.5" aria-hidden="true" />
            </RouterLink>
          </div>

          <EmptyState
            v-if="data.overdueLoans.length === 0"
            title="Tidak ada pinjaman terlambat"
            description="Seluruh buku yang sedang dipinjam masih dalam batas waktu jatuh tempo."
          />

          <div v-else class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-body-sm">
              <thead>
                <tr class="bg-surface-container-low border-b border-outline-variant">
                  <th class="py-2.5 px-3 text-label-md text-on-surface-variant">Member</th>
                  <th class="py-2.5 px-3 text-label-md text-on-surface-variant">Buku &amp; QR</th>
                  <th class="py-2.5 px-3 text-label-md text-on-surface-variant">Jatuh Tempo</th>
                  <th class="py-2.5 px-3 text-right text-label-md text-on-surface-variant">
                    Est. Denda
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-outline-variant/50">
                <tr
                  v-for="ov in data.overdueLoans"
                  :key="ov.loanId"
                  class="hover:bg-surface-container-low/60 transition-colors"
                >
                  <td class="py-3 px-3">
                    <span class="text-title-md text-on-surface block">{{ ov.memberName }}</span>
                    <span class="text-body-sm text-on-surface-variant block">
                      {{ ov.memberPhone ?? ov.memberEmail }}
                    </span>
                  </td>
                  <td class="py-3 px-3">
                    <RouterLink
                      :to="`/admin/loans/${ov.loanId}`"
                      class="text-body-md text-on-surface hover:text-primary block"
                    >
                      {{ ov.bookTitle }}
                    </RouterLink>
                    <QrCodeText :code="ov.copyQrCode" size="sm" />
                  </td>
                  <td class="py-3 px-3">
                    <DateText :value="ov.dueDate" class="text-error font-medium block" />
                    <span class="text-label-sm text-error tabular">
                      Terlambat {{ ov.overdueDays }} hari
                    </span>
                  </td>
                  <td class="py-3 px-3 text-right font-semibold text-on-surface">
                    <MoneyText :amount="ov.estimatedFine" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
