<script setup lang="ts">
import {
  DAY_OF_WEEK_LABEL,
  createHolidaySchema,
  updateOperatingHoursSchema,
  type DayOfWeek,
  type HolidayDto,
} from '@perpus/shared';
import { CalendarPlus, Info, Save, Trash2 } from 'lucide-vue-next';
import { onMounted, ref } from 'vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import DateText from '@/components/ui/DateText.vue';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import FormField from '@/components/ui/FormField.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import { holidaysApi } from '@/services/holidays.api';
import { operatingApi } from '@/services/operating.api';
import { useOperatingStore } from '@/stores/operating';
import { useToastStore } from '@/stores/toast';
import { extractApiError, zodIssuesToFieldErrors } from '@/utils/api-error';
import { todayJakarta } from '@/utils/date-display';

interface EditableHourRow {
  dayOfWeek: DayOfWeek;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
}

const operatingStore = useOperatingStore();
const toast = useToastStore();

const hourRows = ref<EditableHourRow[]>([]);
const loadingHours = ref(true);
const hoursError = ref<string | null>(null);
const savingHours = ref(false);

const currentYear = Number(todayJakarta().slice(0, 4));
const selectedYear = ref(String(currentYear));
const holidays = ref<HolidayDto[]>([]);
const loadingHolidays = ref(true);

const newDate = ref('');
const newName = ref('');
const newDesc = ref('');
const holidayErrors = ref<Record<string, string>>({});
const addingHoliday = ref(false);

const deleteTarget = ref<HolidayDto | null>(null);
const deletingHoliday = ref(false);

const yearOptions = [currentYear - 1, currentYear, currentYear + 1, currentYear + 2].map((y) => ({
  value: String(y),
  label: String(y),
}));

async function loadHours(): Promise<void> {
  loadingHours.value = true;
  hoursError.value = null;
  try {
    const summary = await operatingApi.getSummary();
    hourRows.value = summary.hours.map((h) => ({
      dayOfWeek: h.dayOfWeek,
      isOpen: h.isOpen,
      openTime: h.openTime,
      closeTime: h.closeTime,
    }));
  } catch (err) {
    hoursError.value = extractApiError(err).message;
  } finally {
    loadingHours.value = false;
  }
}

async function loadHolidays(): Promise<void> {
  loadingHolidays.value = true;
  try {
    holidays.value = await holidaysApi.list({ year: Number(selectedYear.value) });
  } catch (err) {
    toast.error('Gagal memuat hari libur', extractApiError(err).message);
  } finally {
    loadingHolidays.value = false;
  }
}

async function handleSaveHours(): Promise<void> {
  const parsed = updateOperatingHoursSchema.safeParse({
    hours: hourRows.value,
  });
  if (!parsed.success) {
    toast.error(
      'Jadwal tidak valid',
      parsed.error.issues[0]?.message ?? 'Pastikan minimal 1 hari buka dan jam buka < jam tutup.',
    );
    return;
  }

  savingHours.value = true;
  try {
    await operatingApi.updateHours(parsed.data);
    await operatingStore.load(true);
    toast.success('Jadwal disimpan', 'Jam operasional perpustakaan telah diperbarui.');
  } catch (err) {
    toast.error('Gagal menyimpan jadwal', extractApiError(err).message);
  } finally {
    savingHours.value = false;
  }
}

async function handleAddHoliday(): Promise<void> {
  holidayErrors.value = {};
  const parsed = createHolidaySchema.safeParse({
    date: newDate.value,
    name: newName.value,
    description: newDesc.value.trim() ? newDesc.value.trim() : null,
  });
  if (!parsed.success) {
    holidayErrors.value = zodIssuesToFieldErrors(parsed.error);
    return;
  }

  addingHoliday.value = true;
  try {
    await holidaysApi.create(parsed.data);
    newDate.value = '';
    newName.value = '';
    newDesc.value = '';
    toast.success('Hari libur ditambahkan', 'Tanggal libur baru berhasil dicatat.');
    await Promise.all([loadHolidays(), operatingStore.load(true)]);
  } catch (err) {
    const apiErr = extractApiError(err);
    holidayErrors.value = apiErr.fieldErrors;
    toast.error('Gagal menambah hari libur', apiErr.message);
  } finally {
    addingHoliday.value = false;
  }
}

async function handleDeleteHoliday(): Promise<void> {
  if (!deleteTarget.value) {
    return;
  }
  deletingHoliday.value = true;
  try {
    await holidaysApi.remove(deleteTarget.value.id);
    deleteTarget.value = null;
    toast.success('Hari libur dihapus', 'Tanggal libur telah dihapus.');
    await Promise.all([loadHolidays(), operatingStore.load(true)]);
  } catch (err) {
    toast.error('Gagal menghapus hari libur', extractApiError(err).message);
  } finally {
    deletingHoliday.value = false;
  }
}

onMounted(() => {
  void loadHours();
  void loadHolidays();
});
</script>

<template>
  <div class="flex flex-col gap-8">
    <header>
      <h2 class="text-headline-lg text-on-surface">Jam operasional &amp; hari libur</h2>
      <p class="text-body-md text-on-surface-variant">
        Konfigurasi hari buka mingguan dan tanggal libur khusus yang digunakan untuk kalender
        operasional jatuh tempo &amp; denda.
      </p>
    </header>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <!-- Editor 7 Hari -->
      <section
        class="lg:col-span-6 bg-surface-container-lowest p-6 rounded border border-outline-variant/60 flex flex-col gap-5"
      >
        <h3 class="text-title-lg text-on-surface">Jadwal Mingguan (Senin – Minggu)</h3>

        <ErrorState v-if="hoursError" :message="hoursError" @retry="loadHours" />
        <SkeletonBlock v-else-if="loadingHours" class-name="h-72 w-full" />

        <form v-else class="flex flex-col gap-3" @submit.prevent="handleSaveHours">
          <div
            v-for="row in hourRows"
            :key="row.dayOfWeek"
            class="grid grid-cols-12 gap-2.5 items-center py-2 border-b border-outline-variant/40 last:border-0"
          >
            <div class="col-span-4">
              <BaseCheckbox
                v-model="row.isOpen"
                :label="DAY_OF_WEEK_LABEL[row.dayOfWeek]"
              />
            </div>
            <div class="col-span-4">
              <input
                v-model="row.openTime"
                type="time"
                step="300"
                :disabled="!row.isOpen"
                :aria-label="`Jam buka ${DAY_OF_WEEK_LABEL[row.dayOfWeek] ?? ''}`"
                class="w-full px-2.5 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-body-md tabular disabled:bg-surface-container disabled:text-on-surface-variant"
              />
            </div>
            <div class="col-span-4">
              <input
                v-model="row.closeTime"
                type="time"
                step="300"
                :disabled="!row.isOpen"
                :aria-label="`Jam tutup ${DAY_OF_WEEK_LABEL[row.dayOfWeek] ?? ''}`"
                class="w-full px-2.5 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-body-md tabular disabled:bg-surface-container disabled:text-on-surface-variant"
              />
            </div>
          </div>

          <div class="pt-3 flex justify-end">
            <BaseButton type="submit" variant="primary" :loading="savingHours">
              <template #icon>
                <Save class="w-4 h-4" aria-hidden="true" />
              </template>
              Simpan jadwal mingguan
            </BaseButton>
          </div>
        </form>
      </section>

      <!-- Panel Hari Libur -->
      <section
        class="lg:col-span-6 bg-surface-container-lowest p-6 rounded border border-outline-variant/60 flex flex-col gap-5"
      >
        <div class="flex items-center justify-between gap-3">
          <h3 class="text-title-lg text-on-surface">Daftar Hari Libur</h3>
          <div class="w-28">
            <BaseSelect
              v-model="selectedYear"
              :options="yearOptions"
              aria-label="Pilih tahun hari libur"
              @update:model-value="loadHolidays"
            />
          </div>
        </div>

        <div
          class="bg-surface-container-low p-3.5 rounded border border-outline-variant/50 flex items-start gap-2.5 text-body-sm text-on-surface-variant"
        >
          <Info class="w-4 h-4 text-secondary shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Perubahan hari libur tidak mengubah jatuh tempo pinjaman yang sudah terbit, namun
            memengaruhi perhitungan denda.
          </span>
        </div>

        <!-- Form Tambah Libur -->
        <form
          class="bg-surface-container-low p-4 rounded border border-outline-variant/50 flex flex-col gap-3"
          @submit.prevent="handleAddHoliday"
        >
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Tanggal" :error="holidayErrors['date']" required>
              <template #default="{ id, invalid, describedBy }">
                <BaseInput
                  :id="id"
                  v-model="newDate"
                  type="date"
                  :invalid="invalid"
                  :described-by="describedBy"
                />
              </template>
            </FormField>
            <FormField label="Nama Hari Libur" :error="holidayErrors['name']" required>
              <template #default="{ id, invalid, describedBy }">
                <BaseInput
                  :id="id"
                  v-model="newName"
                  placeholder="Contoh: Hari Kemerdekaan"
                  :invalid="invalid"
                  :described-by="describedBy"
                />
              </template>
            </FormField>
          </div>

          <FormField label="Keterangan (opsional)" :error="holidayErrors['description']">
            <template #default="{ id }">
              <BaseInput :id="id" v-model="newDesc" placeholder="Catatan singkat..." />
            </template>
          </FormField>

          <div class="flex justify-end">
            <BaseButton type="submit" variant="secondary" size="sm" :loading="addingHoliday">
              <template #icon>
                <CalendarPlus class="w-4 h-4" aria-hidden="true" />
              </template>
              Tambah hari libur
            </BaseButton>
          </div>
        </form>

        <!-- Daftar Libur -->
        <SkeletonBlock v-if="loadingHolidays" class-name="h-32 w-full" />

        <EmptyState
          v-else-if="holidays.length === 0"
          title="Belum ada hari libur"
          :description="`Belum ada hari libur terdaftar untuk tahun ${selectedYear}.`"
        />

        <ul v-else class="divide-y divide-outline-variant/50 border border-outline-variant/40 rounded">
          <li
            v-for="hol in holidays"
            :key="hol.id"
            class="px-4 py-3 flex items-center justify-between gap-3"
          >
            <div>
              <p class="text-title-md text-on-surface">{{ hol.name }}</p>
              <p class="text-body-sm text-on-surface-variant">
                <DateText :value="hol.date" class="text-primary font-medium" />
                <template v-if="hol.description"> · {{ hol.description }}</template>
              </p>
            </div>
            <BaseButton variant="ghost" size="sm" @click="deleteTarget = hol">
              <Trash2 class="w-4 h-4" aria-hidden="true" />
            </BaseButton>
          </li>
        </ul>
      </section>
    </div>

    <ConfirmDialog
      :open="Boolean(deleteTarget)"
      title="Hapus hari libur?"
      :message="`Hari libur &quot;${deleteTarget?.name ?? ''}&quot; akan dihapus dari kalender operasional.`"
      confirm-label="Hapus"
      danger
      :loading="deletingHoliday"
      @close="deleteTarget = null"
      @confirm="handleDeleteHoliday"
    />
  </div>
</template>
