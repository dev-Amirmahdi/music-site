import { ApiError } from './api';
import { mediaCookieName } from './media-session';

export function musicMediaUrl(id: number, kind: 'file' | 'original' = 'file', session?: string) {
  if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError(400, 'شناسهٔ آهنگ معتبر نیست.');
  return (
    `/api/media/music/${id}/${kind}` + (session ? '?session=' + encodeURIComponent(session) : '')
  );
}

// Audio elements cannot send a Bearer header. A scoped HttpOnly cookie lets the
// server attach it while retaining native streaming and Range requests.
let sessionQueue: Promise<void> = Promise.resolve();
export function syncMediaSession(token?: string, session?: string): Promise<void> {
  if (!token && !session) return sessionQueue.catch(() => {});
  if (!session || !mediaCookieName(session))
    return Promise.reject(new ApiError(401, 'نشست پخش معتبر نیست. دوباره وارد حساب شوید.'));
  const request = sessionQueue
    .catch(() => {})
    .then(async () => {
      const response = await fetch('/api/media/session', {
        method: token ? 'POST' : 'DELETE',
        headers: {
          'X-Media-Session': session,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'same-origin',
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok)
        throw new ApiError(response.status, 'آماده‌سازی دسترسی به فایل آهنگ انجام نشد.');
    });
  sessionQueue = request;
  return request;
}

export async function checkMediaAccess(url: string, signal?: AbortSignal) {
  const response = await fetch(url, {
    headers: { Range: 'bytes=0-0' },
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
  });
  if (response.ok) {
    await response.body?.cancel();
    return;
  }
  const payload = await response.json().catch(() => null);
  throw new ApiError(
    response.status,
    response.status === 401
      ? 'برای دریافت فایل اصلی دوباره وارد حساب خود شوید.'
      : response.status === 403
        ? 'دسترسی به فایل اصلی این آهنگ برای حساب شما تأیید نشد. ابتدا آهنگ را خریداری کنید.'
        : payload?.message || payload?.title || 'فایل آهنگ در دسترس نیست.',
  );
}
