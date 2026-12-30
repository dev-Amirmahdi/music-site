import type { Remix } from './types';
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function assetUrl(value: string): string {
  if (!value) return '';
  if (/^(https?:|blob:|data:)/i.test(value)) return value;
  if (value.startsWith('/assets/')) return value;
  if (value.startsWith('assets/')) return '/' + value;
  // API covers use the original backend's origin (not the /api path).
  const safe = value.replace(/^\/+/, '');
  return '/api/media/' + safe.split('/').map(encodeURIComponent).join('/');
}
export function normalizeRemix(input: Remix): Remix {
  return {
    ...input,
    coverUrl: assetUrl(input.coverUrl),
    previewUrl: assetUrl(input.previewUrl),
    download128Url: input.download128Url ? assetUrl(input.download128Url) : undefined,
    download320Url: input.download320Url ? assetUrl(input.download320Url) : undefined,
  };
}
const persianDigitMap = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

/** Convert displayable ASCII digits to Persian digits without changing input values. */
export function persianDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (digit) => persianDigitMap[Number(digit)]);
}

export function money(n: number) {
  const value = Number.isFinite(n) ? n : 0;
  return persianDigits(new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(value));
}
export function formatTime(sec: number) {
  const n = Math.max(0, Math.floor(sec || 0));
  return persianDigits(
    `${Math.floor(n / 60)
      .toString()
      .padStart(2, '0')}:${(n % 60).toString().padStart(2, '0')}`,
  );
}
