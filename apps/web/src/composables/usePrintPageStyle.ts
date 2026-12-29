import { onBeforeUnmount, toValue, watch, type MaybeRefOrGetter } from 'vue';

/**
 * Menyuntikkan aturan `@page` dinamis ke akhir `<head>` hanya selama permukaan cetak aktif,
 * lalu membersihkannya otomatis saat ditutup atau komponen di-unmount agar tidak bentrok
 * dengan halaman cetak lain (mis. struk termal 58mm vs label QR A4).
 */
export function usePrintPageStyle(
  id: string,
  cssText: MaybeRefOrGetter<string>,
  active: MaybeRefOrGetter<boolean> = true,
): void {
  let styleEl: HTMLStyleElement | null = null;

  function cleanup(): void {
    if (styleEl) {
      styleEl.remove();
      styleEl = null;
    }
  }

  function sync(isActive: boolean, nextCss: string): void {
    if (typeof document === 'undefined') {
      return;
    }
    if (!isActive || !nextCss.trim()) {
      cleanup();
      return;
    }
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.setAttribute('data-perpus-print-page', id);
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = nextCss;
  }

  watch(
    () => [toValue(active), toValue(cssText)] as const,
    ([isActive, nextCss]) => {
      sync(isActive, nextCss);
    },
    { immediate: true },
  );

  onBeforeUnmount(() => {
    cleanup();
  });
}
