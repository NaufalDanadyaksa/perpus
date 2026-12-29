import { defineStore } from 'pinia';
import { ref } from 'vue';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: number;
  type: ToastVariant;
  title: string;
  message?: string;
}

export interface PushToastInput {
  type: ToastVariant;
  title: string;
  message?: string;
  timeout?: number;
}

let nextToastId = 1;

export const useToastStore = defineStore('toast', () => {
  const items = ref<ToastItem[]>([]);
  const timers = new Map<number, number>();

  function dismiss(id: number): void {
    const timer = timers.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.delete(id);
    }
    items.value = items.value.filter((item) => item.id !== id);
  }

  function push(input: PushToastInput): number {
    const id = nextToastId++;
    const item: ToastItem = {
      id,
      type: input.type,
      title: input.title,
      ...(input.message ? { message: input.message } : {}),
    };
    items.value = [...items.value.slice(-4), item];
    const timeout = input.timeout ?? 4200;
    if (timeout > 0 && typeof window !== 'undefined') {
      const timerId = window.setTimeout(() => {
        dismiss(id);
      }, timeout);
      timers.set(id, timerId);
    }
    return id;
  }

  function success(title: string, message?: string): number {
    return push({ type: 'success', title, ...(message ? { message } : {}) });
  }

  function error(title: string, message?: string): number {
    return push({ type: 'error', title, ...(message ? { message } : {}), timeout: 5500 });
  }

  function warning(title: string, message?: string): number {
    return push({ type: 'warning', title, ...(message ? { message } : {}) });
  }

  function info(title: string, message?: string): number {
    return push({ type: 'info', title, ...(message ? { message } : {}) });
  }

  return {
    items,
    push,
    dismiss,
    success,
    error,
    warning,
    info,
  };
});
