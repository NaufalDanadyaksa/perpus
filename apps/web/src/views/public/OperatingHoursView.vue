<script setup lang="ts">
import { DAY_OF_WEEK_LABEL } from '@perpus/shared';
import { CalendarOff, Clock } from 'lucide-vue-next';
import { onMounted } from 'vue';
import DateText from '@/components/ui/DateText.vue';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import { useOperatingStore } from '@/stores/operating';
import { useSettingsStore } from '@/stores/settings';

const operating = useOperatingStore();
const settings = useSettingsStore();

onMounted(() => {
  void operating.load();
});
</script>

<template>
  <div class="flex flex-col gap-8 max-w-4xl mx-auto">
    <header class="flex flex-col gap-1.5">
      <h1 class="text-display-md text-on-surface">Jam operasional &amp; hari libur</h1>
      <p class="text-body-md text-on-surface-variant">
        Jadwal layanan {{ settings.libraryName }}. Jatuh tempo dan perhitungan denda otomatis
        mengecualikan hari tutup serta hari libur resmi.
      </p>
    </header>

    <ErrorState v-if="operating.error" :message="operating.error" @retry="operating.load()" />

    <SkeletonBlock v-else-if="operating.loading && !operating.status" class-name="h-32 w-full" />

    <template v-else-if="operating.status">
      <!-- Status Sekarang -->
      <section
        :class="[
          'p-6 rounded-md border flex flex-col sm:flex-row sm:items-center justify-between gap-4',
          operating.status.isOpenNow
            ? 'bg-success-container/65 border-success/35 text-on-success-container'
            : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface',
        ]"
      >
        <div class="flex items-start gap-3.5">
          <Clock
            :class="[
              'w-6 h-6 shrink-0 mt-0.5',
              operating.status.isOpenNow ? 'text-success' : 'text-primary',
            ]"
            aria-hidden="true"
          />
          <div>
            <p class="text-headline-sm">
              {{
                operating.status.isOpenNow
                  ? 'Perpustakaan sedang buka'
                  : 'Perpustakaan sedang tutup'
              }}
            </p>
            <p v-if="operating.status.today.holidayName" class="text-body-md mt-1 opacity-90">
              Hari ini libur: <strong>{{ operating.status.today.holidayName }}</strong>
            </p>
            <p
              v-else-if="
                operating.status.today.isOpen &&
                operating.status.today.openTime &&
                operating.status.today.closeTime
              "
              class="text-body-md mt-1 tabular opacity-90"
            >
              Jadwal hari ini ({{ DAY_OF_WEEK_LABEL[operating.status.today.dayOfWeek] }}):
              {{ operating.status.today.openTime }} – {{ operating.status.today.closeTime }} WIB
            </p>
            <p
              v-if="!operating.status.isOpenNow && operating.status.nextOpenDate"
              class="text-body-sm mt-1"
            >
              Buka kembali pada
              <DateText :value="operating.status.nextOpenDate" class="font-semibold" />
            </p>
          </div>
        </div>
      </section>

      <!-- Tabel Senin - Minggu -->
      <section class="flex flex-col gap-3">
        <h2 class="text-headline-sm text-on-surface">Jadwal mingguan</h2>
        <div
          class="bg-surface-container-lowest rounded border border-outline-variant/50 overflow-hidden"
        >
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-surface-container-low border-b border-outline-variant">
                <th scope="col" class="py-3 px-4 text-label-md text-on-surface-variant">Hari</th>
                <th scope="col" class="py-3 px-4 text-label-md text-on-surface-variant">Status</th>
                <th scope="col" class="py-3 px-4 text-label-md text-on-surface-variant text-right">
                  Jam Layanan
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline-variant/50">
              <tr
                v-for="row in operating.hours"
                :key="row.id"
                :class="[
                  'transition-colors',
                  row.dayOfWeek === operating.status.today.dayOfWeek
                    ? 'bg-surface-variant/35 font-medium'
                    : 'hover:bg-surface-container-low/60',
                ]"
              >
                <td class="py-3.5 px-4 text-body-md text-on-surface">
                  <span>{{ DAY_OF_WEEK_LABEL[row.dayOfWeek] }}</span>
                  <span
                    v-if="row.dayOfWeek === operating.status.today.dayOfWeek"
                    class="ml-2 px-2 py-0.5 rounded-sm bg-primary text-on-primary text-label-sm"
                  >
                    Hari ini
                  </span>
                </td>
                <td class="py-3.5 px-4">
                  <span
                    :class="[
                      'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm text-label-md',
                      row.isOpen
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-surface-container-high text-on-surface-variant',
                    ]"
                  >
                    {{ row.isOpen ? 'Buka' : 'Tutup' }}
                  </span>
                </td>
                <td class="py-3.5 px-4 text-right text-body-md text-on-surface tabular">
                  {{ row.isOpen ? `${row.openTime} – ${row.closeTime} WIB` : '—' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Hari Libur Mendatang -->
      <section class="flex flex-col gap-3">
        <h2 class="text-headline-sm text-on-surface">Hari libur mendatang</h2>
        <EmptyState
          v-if="operating.upcomingHolidays.length === 0"
          :icon="CalendarOff"
          title="Tidak ada hari libur terjadwal"
          description="Belum ada tanggal libur khusus yang terdaftar dalam waktu dekat."
        />
        <div
          v-else
          class="bg-surface-container-lowest rounded border border-outline-variant/50 divide-y divide-outline-variant/50"
        >
          <div
            v-for="hol in operating.upcomingHolidays"
            :key="hol.id"
            class="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
          >
            <div>
              <p class="text-title-md text-on-surface">{{ hol.name }}</p>
              <p v-if="hol.description" class="text-body-sm text-on-surface-variant">
                {{ hol.description }}
              </p>
            </div>
            <DateText :value="hol.date" class="text-label-lg text-primary" />
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
