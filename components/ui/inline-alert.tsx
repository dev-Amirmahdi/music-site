import type { ReactNode } from 'react';
type Variant = 'error' | 'warning' | 'info' | 'success';
export function InlineAlert({
  children,
  variant = 'error',
}: {
  children: ReactNode;
  variant?: Variant;
}) {
  return (
    <div
      className={'inline-alert inline-alert--' + variant}
      role={variant === 'error' || variant === 'warning' ? 'alert' : 'status'}
    >
      <svg
        className="inline-alert__icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        aria-hidden="true"
      >
        <path
          d="M12 8h.01M11 12h1v4h1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className="inline-alert__content">{children}</div>
    </div>
  );
}
