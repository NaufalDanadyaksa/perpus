<script setup lang="ts">
import {
  CHAT_ASSISTANT_NAME,
  formatRupiah,
  updateSettingsSchema,
  type AiChatAdminStatusDto,
  type AiChatHealthCheckDto,
} from '@perpus/shared';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  MessageCircle,
  PlugZap,
  RefreshCw,
  Save,
} from 'lucide-vue-next';
import { computed, onMounted, ref } from 'vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import FormField from '@/components/ui/FormField.vue';
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue';
import { chatApi } from '@/services/chat.api';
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
const aiChatEnabled = ref(false);

const aiStatusLoading = ref(false);
const aiStatusError = ref<string | null>(null);
const aiAdminStatus = ref<AiChatAdminStatusDto | null>(null);
const aiToggling = ref(false);
const aiToggleError = ref<string | null>(null);
const healthChecking = ref(false);
const healthCheckResult = ref<AiChatHealthCheckDto | null>(null);
const healthCheckError = ref<string | null>(null);

const isAiSwitchDisabled = computed(() => {
  if (isReadOnly.value || aiToggling.value || aiStatusLoading.value) {
    return true;
  }
  if (!aiChatEnabled.value && aiAdminStatus.value !== null && !aiAdminStatus.value.configured) {
    return true;
  }
  return false;
});

function safeRupiahHint(raw: string): string {
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? formatRupiah(Math.floor(num)) : 'Rp 0';
}

async function loadAiAdminStatus(): Promise<void> {
  if (!auth.isAdmin) {
    return;
  }
  aiStatusLoading.value = true;
  aiStatusError.value = null;
  try {
    const status = await chatApi.getAiAdminStatus();
    aiAdminStatus.value = status;
    aiChatEnabled.value = status.enabled;
  } catch (err) {
    aiStatusError.value = extractApiError(err).message;
  } finally {
    aiStatusLoading.value = false;
  }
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
    aiChatEnabled.value = data.aiChatEnabled;
    if (auth.isAdmin) {
      await loadAiAdminStatus();
    }
  } catch (err) {
    loadError.value = extractApiError(err).message;
  } finally {
    loading.value = false;
  }
}

async function handleToggleAiChat(): Promise<void> {
  if (isAiSwitchDisabled.value) {
    return;
  }

  const previousValue = aiChatEnabled.value;
  const nextValue = !previousValue;
  aiToggleError.value = null;
  aiChatEnabled.value = nextValue;
  aiToggling.value = true;

  try {
    const updated = await settingsApi.update({ aiChatEnabled: nextValue });
    aiChatEnabled.value = updated.aiChatEnabled;
    settingsStore.applySystemSettings(updated);
    if (aiAdminStatus.value) {
      aiAdminStatus.value = {
        ...aiAdminStatus.value,
        enabled: updated.aiChatEnabled,
        available: aiAdminStatus.value.configured && updated.aiChatEnabled,
      };
    }

    if (updated.aiChatEnabled) {
      toast.success(
        `${CHAT_ASSISTANT_NAME} berhasil diaktifkan`,
        `${CHAT_ASSISTANT_NAME} kini siap menjawab pertanyaan pengunjung dan anggota.`,
      );
    } else {
      toast.info(
        `${CHAT_ASSISTANT_NAME} dinonaktifkan`,
        `${CHAT_ASSISTANT_NAME} dinonaktifkan. Pelanggan akan menerima pesan pustakawan sedang sibuk.`,
      );
    }
  } catch (err) {
    aiChatEnabled.value = previousValue;
    const apiErr = extractApiError(err);
    aiToggleError.value = apiErr.message;
    toast.error(`Gagal mengubah status ${CHAT_ASSISTANT_NAME}`, apiErr.message);
  } finally {
    aiToggling.value = false;
  }
}

async function handleHealthCheck(): Promise<void> {
  if (!auth.isAdmin || healthChecking.value) {
    return;
  }
  healthChecking.value = true;
  healthCheckError.value = null;
  healthCheckResult.value = null;

  try {
    healthCheckResult.value = await chatApi.runAiHealthCheck();
  } catch (err) {
    healthCheckError.value = extractApiError(err).message;
  } finally {
    healthChecking.value = false;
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

    <div v-else class="flex flex-col gap-6">
      <form class="flex flex-col gap-6" @submit.prevent="handleSave">
        <!-- Identitas -->
        <section
          class="bg-surface-container-lowest p-6 rounded border border-outline-variant/60 flex flex-col gap-4"
        >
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
        <section
          class="bg-surface-container-lowest p-6 rounded border border-outline-variant/60 flex flex-col gap-4"
        >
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

            <FormField label="Maksimal Perpanjangan" :error="fieldErrors['maxRenewals']" required>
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
        <section
          class="bg-surface-container-lowest p-6 rounded border border-outline-variant/60 flex flex-col gap-4"
        >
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

      <!-- Asisten CS AI — Sastra -->
      <section
        aria-labelledby="ai-chat-section-heading"
        class="bg-surface-container-lowest p-6 rounded border border-outline-variant/60 flex flex-col gap-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <span
              class="w-9 h-9 rounded bg-surface-container-low border border-outline-variant/60 text-primary inline-flex items-center justify-center shrink-0"
            >
              <MessageCircle class="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h3 id="ai-chat-section-heading" class="text-title-lg text-on-surface">
                Asisten CS AI — {{ CHAT_ASSISTANT_NAME }}
              </h3>
              <p class="text-body-sm text-on-surface-variant">
                Kontrol ketersediaan asisten pustakawan virtual untuk pengunjung dan anggota.
              </p>
            </div>
          </div>

          <template v-if="auth.isAdmin && aiAdminStatus">
            <span
              v-if="aiAdminStatus.configured"
              class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-label-md bg-success-container text-on-success-container"
            >
              <CheckCircle2 class="w-3.5 h-3.5" aria-hidden="true" />
              <span>Siap</span>
            </span>
            <span
              v-else
              class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-label-md bg-warning-container text-on-warning-container"
            >
              <AlertTriangle class="w-3.5 h-3.5" aria-hidden="true" />
              <span>Belum dikonfigurasi</span>
            </span>
          </template>
        </div>

        <div
          class="flex items-start justify-between gap-4 p-4 rounded bg-surface-container-low border border-outline-variant/50"
        >
          <div class="flex flex-col gap-1 min-w-0">
            <span id="ai-chat-switch-label" class="text-title-md text-on-surface">
              Aktifkan {{ CHAT_ASSISTANT_NAME }}
            </span>
            <p id="ai-chat-switch-desc" class="text-body-sm text-on-surface-variant">
              {{ CHAT_ASSISTANT_NAME }} akan menjawab pertanyaan pengunjung dan anggota di halaman
              publik dan portal member.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            :aria-checked="aiChatEnabled"
            aria-labelledby="ai-chat-switch-label"
            aria-describedby="ai-chat-switch-desc"
            :disabled="isAiSwitchDisabled"
            :class="[
              'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
              aiChatEnabled
                ? 'bg-primary border-primary'
                : 'bg-surface-container-high border-outline-variant',
              isAiSwitchDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
            ]"
            @click="handleToggleAiChat"
          >
            <span
              :class="[
                'pointer-events-none inline-block h-4.5 w-4.5 rounded-full bg-surface-container-lowest shadow-xs transition-transform',
                aiChatEnabled ? 'translate-x-5.5' : 'translate-x-0.5',
              ]"
            />
          </button>
        </div>

        <div
          v-if="aiToggleError"
          role="alert"
          class="px-3.5 py-2.5 rounded bg-error-container/60 text-on-error-container text-body-sm border border-error/25"
        >
          {{ aiToggleError }}
        </div>

        <template v-if="auth.isAdmin">
          <SkeletonBlock v-if="aiStatusLoading" class-name="h-16 w-full" />

          <div
            v-else-if="aiStatusError"
            class="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded bg-surface-container-low border border-outline-variant/60 text-body-sm text-on-surface-variant"
          >
            <span>{{ aiStatusError }}</span>
            <BaseButton type="button" variant="secondary" size="sm" @click="loadAiAdminStatus">
              <template #icon>
                <RefreshCw class="w-3.5 h-3.5" aria-hidden="true" />
              </template>
              Muat ulang status
            </BaseButton>
          </div>

          <template v-else-if="aiAdminStatus">
            <div
              v-if="!aiAdminStatus.configured"
              class="flex items-start gap-2.5 p-3.5 rounded bg-warning-container/45 border border-warning/30 text-body-sm text-on-surface"
            >
              <AlertTriangle class="w-4 h-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                Lengkapi <code class="font-mono text-label-md">AI_BASE_URL</code>,
                <code class="font-mono text-label-md">AI_API_KEY</code>, dan
                <code class="font-mono text-label-md">AI_MODEL</code> di file
                <code class="font-mono text-label-md">.env</code> server, lalu restart server.
              </p>
            </div>

            <div
              class="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded bg-surface-container-low border border-outline-variant/50"
            >
              <div class="flex flex-col gap-0.5 min-w-0">
                <span class="text-label-sm text-on-surface-variant">Model AI</span>
                <span class="font-mono text-body-sm text-on-surface break-all">
                  {{ aiAdminStatus.model ?? 'Belum diatur' }}
                </span>
              </div>
              <div class="flex flex-col gap-0.5 min-w-0">
                <span class="text-label-sm text-on-surface-variant">Host Provider</span>
                <span class="font-mono text-body-sm text-on-surface break-all">
                  {{ aiAdminStatus.providerHost ?? 'Belum diatur' }}
                </span>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p class="text-body-sm text-on-surface-variant">
                Pastikan koneksi ke layanan AI aktif sebelum menyalakan {{ CHAT_ASSISTANT_NAME }}.
              </p>
              <BaseButton
                type="button"
                variant="secondary"
                size="sm"
                :loading="healthChecking"
                :disabled="!aiAdminStatus.configured"
                @click="handleHealthCheck"
              >
                <template #icon>
                  <PlugZap class="w-4 h-4" aria-hidden="true" />
                </template>
                {{ healthChecking ? 'Menguji koneksi...' : 'Uji Koneksi' }}
              </BaseButton>
            </div>

            <div
              v-if="healthCheckResult"
              role="status"
              :class="[
                'flex items-start gap-2.5 p-3.5 rounded border text-body-sm',
                healthCheckResult.ok
                  ? 'bg-success-container/60 text-on-success-container border-success/30'
                  : 'bg-warning-container/50 text-on-warning-container border-warning/30',
              ]"
            >
              <CheckCircle2
                v-if="healthCheckResult.ok"
                class="w-4 h-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <AlertTriangle v-else class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>{{ healthCheckResult.message }}</span>
                <span
                  v-if="healthCheckResult.latencyMs !== null"
                  class="font-mono text-label-md tabular"
                >
                  ({{ healthCheckResult.latencyMs }} ms)
                </span>
              </div>
            </div>

            <div
              v-if="healthCheckError"
              role="alert"
              class="px-3.5 py-2.5 rounded bg-error-container/60 text-on-error-container text-body-sm border border-error/25"
            >
              {{ healthCheckError }}
            </div>
          </template>
        </template>
      </section>
    </div>
  </div>
</template>
