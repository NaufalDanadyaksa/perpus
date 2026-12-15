<script setup lang="ts">
import { formatRupiah, updateSettingsSchema } from '@perpus/shared';
import { Lock, Save } from 'lucide-vue-next';
import { computed, onMounted, ref } from 'vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import FormField from '@/components/ui/FormField.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import { settingsApi } from '@/services/settings.api';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';
import { useToastStore } from '@/stores/toast';
import { extractApiError, zodIssuesToFieldErrors } from '@/utils/api-error';

const auth = useAuthStore();
const settingsStore = useSettingsStore();
const toast = useToastStore();

const isReadOnly = computed(() => !auth.isAdmin);

const loading = ref(true);
const loadError = ref<string | null>(null);
const saving = ref(false);
const fieldErrors = ref<Record<string, string>>({});

const libraryName = ref('');
const libraryAddress = ref('');
const maxBooksPerMember = ref('3');
const loanDurationDays = ref('7');
const maxRenewals = ref('1');
const renewalDurationDays = ref('7');
const lateFinePerDay = ref('2000');
const damagedFineDefault = ref('25000');
const lostFineDefault = ref('75000');

function safeRupiahHint(raw: string): string {
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? formatRupiah(Math.floor(num)) : 'Rp 0';
}

async function loadSettings(): Promise<void> {
  loading.value = true;
  loadError.value = null;
  try {
    const data = await settingsApi.getAll();
    libraryName.value = data.libraryName;
    libraryAddress.value = data.libraryAddress;
    maxBooksPerMember.value = String(data.maxBooksPerMember);
    loanDurationDays.value = String(data.loanDurationDays);
    maxRenewals.value = String(data.maxRenewals);
    renewalDurationDays.value = String(data.renewalDurationDays);
    lateFinePerDay.value = String(data.lateFinePerDay);
    damagedFineDefault.value = String(data.damagedFineDefault);
    lostFineDefault.value = String(data.lostFineDefault);
  } catch (err) {
    loadError.value = extractApiError(err).message;
  } finally {
    loading.value = false;
  }
}

async function handleSave(): Promise<void> {
  if (isReadOnly.value) {
    return;
  }
  fieldErrors.value = {};
  const parsed = updateSettingsSchema.safeParse({
    libraryName: libraryName.value,
    libraryAddress: libraryAddress.value,
    maxBooksPerMember: Number(maxBooksPerMember.value),
    loanDurationDays: Number(loanDurationDays.value),
    maxRenewals: Number(maxRenewals.value),
    renewalDurationDays: Number(renewalDurationDays.value),
    lateFinePerDay: Number(lateFinePerDay.value),
    damagedFineDefault: Number(damagedFineDefault.value),
    lostFineDefault: Number(lostFineDefault.value),
  });

  if (!parsed.success) {
    fieldErrors.value = zodIssuesToFieldErrors(parsed.error);
    return;
  }

  saving.value = true;
  try {
    const updated = await settingsApi.update(parsed.data);
    settingsStore.applySystemSettings(updated);
    toast.success('Pengaturan diperbarui', 'Konfigurasi sistem perpustakaan telah disimpan.');
  } catch (err) {
    const apiErr = extractApiError(err);
    fieldErrors.value = apiErr.fieldErrors;
    toast.error('Gagal menyimpan pengaturan', apiErr.message);
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  void loadSettings();
});
</script>

<template>
  <div class="max-w-3xl mx-auto flex flex-col gap-6">
    <header>
      <h2 class="text-headline-lg text-on-surface">Pengaturan sistem perpustakaan</h2>
      <p class="text-body-md text-on-surface-variant">
        Identitas perpustakaan, kebijakan sirkulasi peminjaman, dan tarif denda standar.
      </p>
    </header>

    <div
      v-if="isReadOnly"
      class="bg-surface-container-low px-4 py-3 rounded border border-outline-variant/60 flex items-center gap-2.5 text-body-sm text-on-surface-variant"
    >
      <Lock class="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
      <span>Mode baca saja. Hanya Admin yang dapat mengubah pengaturan sistem.</span>
    </div>

    <ErrorState v-if="loadError" :message="loadError" @retry="loadSettings" />
    <SkeletonBlock v-else-if="loading" class-name="h-96 w-full" />

    <form v-else class="flex flex-col gap-6" @submit.prevent="handleSave">
      <!-- Identitas -->
      <section class="bg-surface-container-lowest p-6 rounded border border-outline-variant/60 flex flex-col gap-4">
        <h3 class="text-title-lg text-on-surface">Identitas Perpustakaan</h3>

        <FormField label="Nama Perpustakaan" :error="fieldErrors['libraryName']" required>
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="libraryName"
              :disabled="isReadOnly"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>

        <FormField label="Alamat Perpustakaan" :error="fieldErrors['libraryAddress']" required>
          <template #default="{ id, invalid, describedBy }">
            <BaseTextarea
              :id="id"
              v-model="libraryAddress"
              :rows="2"
              :disabled="isReadOnly"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>
      </section>

      <!-- Aturan Peminjaman -->
      <section class="bg-surface-container-lowest p-6 rounded border border-outline-variant/60 flex flex-col gap-4">
        <h3 class="text-title-lg text-on-surface">Aturan Peminjaman</h3>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            label="Maksimal Buku per Member"
            :error="fieldErrors['maxBooksPerMember']"
            required
          >
            <template #default="{ id, invalid, describedBy }">
              <BaseInput
                :id="id"
                v-model="maxBooksPerMember"
                type="number"
                :min="1"
                :disabled="isReadOnly"
                :invalid="invalid"
                :described-by="describedBy"
              />
            </template>
          </FormField>

          <FormField
            label="Durasi Pinjam (Hari)"
            :error="fieldErrors['loanDurationDays']"
            required
          >
            <template #default="{ id, invalid, describedBy }">
              <BaseInput
                :id="id"
                v-model="loanDurationDays"
                type="number"
                :min="1"
                :disabled="isReadOnly"
                :invalid="invalid"
                :described-by="describedBy"
              />
            </template>
          </FormField>

          <FormField
            label="Maksimal Perpanjangan"
            :error="fieldErrors['maxRenewals']"
            required
          >
            <template #default="{ id, invalid, describedBy }">
              <BaseInput
                :id="id"
                v-model="maxRenewals"
                type="number"
                :min="0"
                :disabled="isReadOnly"
                :invalid="invalid"
                :described-by="describedBy"
              />
            </template>
          </FormField>

          <FormField
            label="Durasi Perpanjangan (Hari)"
            :error="fieldErrors['renewalDurationDays']"
            required
          >
            <template #default="{ id, invalid, describedBy }">
              <BaseInput
                :id="id"
                v-model="renewalDurationDays"
                type="number"
                :min="1"
                :disabled="isReadOnly"
                :invalid="invalid"
                :described-by="describedBy"
              />
            </template>
          </FormField>
        </div>
      </section>

      <!-- Tarif Denda -->
      <section class="bg-surface-container-lowest p-6 rounded border border-outline-variant/60 flex flex-col gap-4">
        <h3 class="text-title-lg text-on-surface">Tarif Denda Standar</h3>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FormField
            label="Denda Telat / Hari (Rp)"
            :hint="safeRupiahHint(lateFinePerDay)"
            :error="fieldErrors['lateFinePerDay']"
            required
          >
            <template #default="{ id, invalid, describedBy }">
              <BaseInput
                :id="id"
                v-model="lateFinePerDay"
                type="number"
                :min="0"
                :step="500"
                :disabled="isReadOnly"
                :invalid="invalid"
                :described-by="describedBy"
              />
            </template>
          </FormField>

          <FormField
            label="Default Buku Rusak (Rp)"
            :hint="safeRupiahHint(damagedFineDefault)"
            :error="fieldErrors['damagedFineDefault']"
            required
          >
            <template #default="{ id, invalid, describedBy }">
              <BaseInput
                :id="id"
                v-model="damagedFineDefault"
                type="number"
                :min="0"
                :step="1000"
                :disabled="isReadOnly"
                :invalid="invalid"
                :described-by="describedBy"
              />
            </template>
          </FormField>

          <FormField
            label="Default Buku Hilang (Rp)"
            :hint="safeRupiahHint(lostFineDefault)"
            :error="fieldErrors['lostFineDefault']"
            required
          >
            <template #default="{ id, invalid, describedBy }">
              <BaseInput
                :id="id"
                v-model="lostFineDefault"
                type="number"
                :min="0"
                :step="1000"
                :disabled="isReadOnly"
                :invalid="invalid"
                :described-by="describedBy"
              />
            </template>
          </FormField>
        </div>
      </section>

      <div v-if="!isReadOnly" class="flex justify-end">
        <BaseButton type="submit" variant="primary" :loading="saving">
          <template #icon>
            <Save class="w-4 h-4" aria-hidden="true" />
          </template>
          Simpan pengaturan
        </BaseButton>
      </div>
    </form>
  </div>
</template>
