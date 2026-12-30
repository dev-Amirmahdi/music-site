'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createToastStore, EMPTY_TOASTS, TOAST_DURATION, type ToastEntry } from '@/lib/toast';
import { persianDigits } from '@/lib/api';

const ToastContext = createContext<ReturnType<typeof createToastStore> | null>(null);
const closePath =
  'M11.7816 4.03157C12.0062 3.80702 12.0062 3.44295 11.7816 3.2184C11.5571 2.99385 11.193 2.99385 10.9685 3.2184L7.50005 6.68682L4.03164 3.2184C3.80708 2.99385 3.44301 2.99385 3.21846 3.2184C2.99391 3.44295 2.99391 3.80702 3.21846 4.03157L6.68688 7.49999L3.21846 10.9684C2.99391 11.193 2.99391 11.557 3.21846 11.7816C3.44301 12.0061 3.80708 12.0061 4.03164 11.7816L7.50005 8.31316L10.9685 11.7816C11.193 12.0061 11.5571 12.0061 11.7816 11.7816C12.0062 11.557 12.0062 11.193 11.7816 10.9684L8.31322 7.49999L11.7816 4.03157Z';

function ToastIcon({ variant }: Pick<ToastEntry, 'variant'>) {
  if (variant === 'success')
    return (
      <svg viewBox="0 0 512 512" aria-hidden="true">
        <path d="M256 48a208 208 0 1 1 0 416 208 208 0 1 1 0-416zm0 464A256 256 0 1 0 256 0a256 256 0 1 0 0 512zM369 209c9.4-9.4 9.4-24.6 0-33.9s-24.6-9.4-33.9 0l-111 111-47-47c-9.4-9.4-24.6-9.4-33.9 0s-9.4 24.6 0 33.9l64 64c9.4 9.4 24.6 9.4 33.9 0L369 209z" />
      </svg>
    );
  if (variant === 'error')
    return (
      <svg viewBox="0 0 15 15" aria-hidden="true">
        <path d={closePath} />
      </svg>
    );
  if (variant === 'warning')
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3 1.7 20.5h20.6L12 3Zm0 5.2c.5 0 .9.4.9.9v5.6a.9.9 0 1 1-1.8 0V9.1c0-.5.4-.9.9-.9Zm0 9.6a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Z" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16Zm-1 6h2v7h-2v-7Zm0-3h2v2h-2V7Z"
      />
    </svg>
  );
}

export function ToastCard({
  entry,
  onDismiss,
}: {
  entry: ToastEntry;
  onDismiss: (id: number) => void;
}) {
  return (
    <div className="migrated-platform-toast toast-platform">
      <article
        className={`platform-toast platform-toast--${entry.variant}`}
        dir="ltr"
        role={entry.variant === 'error' ? 'alert' : 'status'}
        aria-live={entry.variant === 'error' ? 'assertive' : 'polite'}
        aria-atomic="true"
      >
        <svg
          className="platform-toast__wave"
          viewBox="0 0 48 80"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0 0H31C22 8 39 16 31 24C22 32 39 40 31 48C22 56 39 64 31 72C28 75 28 78 31 80H0Z" />
        </svg>
        <span className="platform-toast__icon" aria-hidden="true">
          <ToastIcon variant={entry.variant} />
        </span>
        <div className="platform-toast__copy" dir="rtl">
          <p className="platform-toast__title" title={persianDigits(entry.title)}>
            <bdi dir="auto">{persianDigits(entry.title)}</bdi>
          </p>
          {entry.message && (
            <p className="platform-toast__message" title={persianDigits(entry.message)}>
              <bdi dir="auto">{persianDigits(entry.message)}</bdi>
            </p>
          )}
        </div>
        <button
          className="platform-toast__close"
          type="button"
          aria-label="بستن اعلان"
          onClick={() => onDismiss(entry.id)}
        >
          <svg viewBox="0 0 15 15" aria-hidden="true">
            <path d={closePath} />
          </svg>
        </button>
        <div
          className="platform-toast__progress"
          aria-hidden="true"
          style={{ '--toast-duration': `${TOAST_DURATION}ms` } as CSSProperties}
        />
      </article>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => createToastStore());
  const entries = useSyncExternalStore(store.subscribe, store.getSnapshot, () => EMPTY_TOASTS);
  useEffect(() => () => store.dispose(), [store]);
  return (
    <ToastContext.Provider value={store}>
      {children}
      <section className="platform-toasts" aria-label="اعلان‌ها">
        {entries.map((entry) => (
          <ToastCard key={entry.id} entry={entry} onDismiss={store.dismiss} />
        ))}
      </section>
    </ToastContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('ToastProvider is missing');
  return context;
}
