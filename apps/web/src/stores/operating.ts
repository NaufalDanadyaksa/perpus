import type { HolidayDto, OperatingHourDto, OperatingStatusDto } from '@perpus/shared';
import { useIntervalFn } from '@vueuse/core';
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { operatingApi } from '@/services/operating.api';
import { extractApiError } from '@/utils/api-error';

const REFRESH_INTERVAL_MS = 5 * 60 * 1000;

export const useOperatingStore = defineStore('operating', () => {
  const status = ref<OperatingStatusDto | null>(null);
  const hours = ref<OperatingHourDto[]>([]);
  const upcomingHolidays = ref<HolidayDto[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  async function load(silent = false): Promise<void> {
    if (!silent) {
      loading.value = true;
    }
    error.value = null;
    try {
      const summary = await operatingApi.getSummary();
      status.value = summary.status;
      hours.value = summary.hours;
      upcomingHolidays.value = summary.upcomingHolidays;
    } catch (err) {
      error.value = extractApiError(err).message;
    } finally {
      loading.value = false;
    }
  }

  const { pause, resume, isActive } = useIntervalFn(
    () => {
      void load(true);
    },
    REFRESH_INTERVAL_MS,
    { immediate: false },
  );

  function startAutoRefresh(): void {
    if (!status.value && !loading.value) {
      void load();
    }
    if (!isActive.value) {
      resume();
    }
  }

  function stopAutoRefresh(): void {
    pause();
  }

  return {
    status,
    hours,
    upcomingHolidays,
    loading,
    error,
    load,
    startAutoRefresh,
    stopAutoRefresh,
  };
});
