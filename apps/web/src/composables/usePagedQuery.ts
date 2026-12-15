import type { Paginated, PaginatedMeta } from '@perpus/shared';
import { useDebounceFn } from '@vueuse/core';
import { reactive, ref } from 'vue';
import { extractApiError } from '@/utils/api-error';

export function usePagedQuery<TItem, TFilters extends { page: number; limit: number }>(
  fetcher: (filters: TFilters) => Promise<Paginated<TItem>>,
  initialFilters: TFilters,
) {
  const items = ref<TItem[]>([]);
  const meta = ref<PaginatedMeta>({
    page: initialFilters.page,
    limit: initialFilters.limit,
    total: 0,
    totalPages: 1,
  });
  const loading = ref(false);
  const error = ref<string | null>(null);
  const filters = reactive({ ...initialFilters }) as TFilters;

  let activeRequestId = 0;

  async function reload(): Promise<void> {
    const requestId = ++activeRequestId;
    loading.value = true;
    error.value = null;
    try {
      const response = await fetcher({ ...filters });
      if (requestId !== activeRequestId) {
        return;
      }
      items.value = response.items;
      meta.value = response.meta;
    } catch (err) {
      if (requestId !== activeRequestId) {
        return;
      }
      error.value = extractApiError(err).message;
    } finally {
      if (requestId === activeRequestId) {
        loading.value = false;
      }
    }
  }

  const debouncedReload = useDebounceFn(() => {
    filters.page = 1;
    void reload();
  }, 300);

  function setPage(nextPage: number): void {
    filters.page = nextPage;
    void reload();
  }

  function setLimit(nextLimit: number): void {
    filters.limit = nextLimit;
    filters.page = 1;
    void reload();
  }

  return {
    items,
    meta,
    loading,
    error,
    filters,
    reload,
    debouncedReload,
    setPage,
    setLimit,
  };
}
