export type ToastVariant = 'success' | 'error' | 'warning' | 'info';
export type ToastOptions = { variant?: ToastVariant; title?: string };
export type ToastEntry = { id: number; variant: ToastVariant; title: string; message: string };
export type Notify = (message: string, options?: ToastOptions) => number;
export const TOAST_DURATION = 5000;
export const EMPTY_TOASTS: readonly ToastEntry[] = [];
const headings: Record<ToastVariant, string> = {
  success: 'عملیات با موفقیت انجام شد',
  error: 'انجام عملیات ناموفق بود',
  warning: 'اطلاع‌رسانی',
  info: 'اطلاع‌رسانی',
};

/** Each provider owns its own store; no notification state is shared between SSR requests. */
export function createToastStore(
  schedule: (callback: () => void, delay: number) => ReturnType<typeof setTimeout> = setTimeout,
  cancel: (timer: ReturnType<typeof setTimeout>) => void = clearTimeout,
) {
  let entries: readonly ToastEntry[] = EMPTY_TOASTS;
  let nextId = 0;
  const listeners = new Set<() => void>();
  const timers = new Map<number, ReturnType<typeof setTimeout>>();
  const emit = () => listeners.forEach((listener) => listener());
  const dismiss = (id: number) => {
    const timer = timers.get(id);
    if (timer !== undefined) cancel(timer);
    timers.delete(id);
    entries = entries.filter((entry) => entry.id !== id);
    emit();
  };
  const notify: Notify = (message, options = {}) => {
    const variant = options.variant || 'info';
    const title = options.title?.trim() || headings[variant];
    const duplicate = entries.find(
      (entry) => entry.variant === variant && entry.title === title && entry.message === message,
    );
    if (duplicate) return duplicate.id;
    const id = ++nextId;
    entries = [...entries, { id, variant, title, message }];
    timers.set(
      id,
      schedule(() => dismiss(id), TOAST_DURATION),
    );
    emit();
    return id;
  };
  return {
    notify,
    dismiss,
    getSnapshot: () => entries,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      timers.forEach(cancel);
      timers.clear();
      entries = EMPTY_TOASTS;
      emit();
    },
  };
}
