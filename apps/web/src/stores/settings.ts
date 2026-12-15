import {
  DEFAULT_SETTINGS,
  type PublicSettingsDto,
  type SystemSettingsDto,
} from '@perpus/shared';
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { settingsApi } from '@/services/settings.api';

export const useSettingsStore = defineStore('settings', () => {
  const publicSettings = ref<PublicSettingsDto>({
    libraryName: DEFAULT_SETTINGS.libraryName,
    libraryAddress: DEFAULT_SETTINGS.libraryAddress,
    maxBooksPerMember: DEFAULT_SETTINGS.maxBooksPerMember,
    loanDurationDays: DEFAULT_SETTINGS.loanDurationDays,
    maxRenewals: DEFAULT_SETTINGS.maxRenewals,
    renewalDurationDays: DEFAULT_SETTINGS.renewalDurationDays,
    lateFinePerDay: DEFAULT_SETTINGS.lateFinePerDay,
  });

  const loaded = ref(false);
  let loadPromise: Promise<void> | null = null;

  const libraryName = computed(() => publicSettings.value.libraryName || 'Pustaka Aksara');
  const libraryAddress = computed(() => publicSettings.value.libraryAddress);

  async function loadPublic(force = false): Promise<void> {
    if (loaded.value && !force) {
      return;
    }
    loadPromise ??= settingsApi
      .getPublic()
      .then((data) => {
        publicSettings.value = {
          libraryName: data.libraryName,
          libraryAddress: data.libraryAddress,
          maxBooksPerMember: data.maxBooksPerMember,
          loanDurationDays: data.loanDurationDays,
          maxRenewals: data.maxRenewals,
          renewalDurationDays: data.renewalDurationDays,
          lateFinePerDay: data.lateFinePerDay,
        };
        loaded.value = true;
      })
      .catch(() => {
        // Pertahankan DEFAULT_SETTINGS bila server belum terjangkau
      })
      .finally(() => {
        loadPromise = null;
      });
    return loadPromise;
  }

  function applySystemSettings(next: SystemSettingsDto): void {
    publicSettings.value = {
      libraryName: next.libraryName,
      libraryAddress: next.libraryAddress,
      maxBooksPerMember: next.maxBooksPerMember,
      loanDurationDays: next.loanDurationDays,
      maxRenewals: next.maxRenewals,
      renewalDurationDays: next.renewalDurationDays,
      lateFinePerDay: next.lateFinePerDay,
    };
    loaded.value = true;
  }

  return {
    publicSettings,
    loaded,
    libraryName,
    libraryAddress,
    loadPublic,
    applySystemSettings,
  };
});
