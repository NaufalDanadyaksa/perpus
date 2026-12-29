import { ref } from 'vue';
import { useToastStore } from '@/stores/toast';
import { extractApiError, type ParsedApiError } from '@/utils/api-error';

export interface RunActionOptions {
  silentErrorToast?: boolean;
  errorTitle?: string;
}

export function useAsyncAction() {
  const pending = ref(false);
  const lastError = ref<ParsedApiError | null>(null);
  const toast = useToastStore();

  async function run<T>(
    action: () => Promise<T>,
    options: RunActionOptions = {},
  ): Promise<T | undefined> {
    pending.value = true;
    lastError.value = null;
    try {
      return await action();
    } catch (err) {
      const parsed = extractApiError(err);
      lastError.value = parsed;
      if (!options.silentErrorToast) {
        toast.error(options.errorTitle ?? 'Gagal memproses', parsed.message);
      }
      return undefined;
    } finally {
      pending.value = false;
    }
  }

  return {
    pending,
    lastError,
    run,
  };
}
