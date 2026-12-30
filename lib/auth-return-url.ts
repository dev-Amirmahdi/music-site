// A fixed parsing origin avoids trusting Host headers or browser state during SSR.
const RETURN_ORIGIN = 'https://auth-return.invalid';
const FALLBACK = '/profile';

export function safeAuthReturnUrl(value: string | null | undefined): string {
  if (
    !value ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    /[\\\u0000-\u001f\u007f]/.test(value)
  )
    return FALLBACK;

  const path = value.split(/[?#]/, 1)[0];
  // Do not accept encoded separators, controls or nested escapes in the path.
  // Queries may legitimately contain encoded URLs and are preserved as data.
  if (/%(?:25|2f|5c|0[0-9a-f]|1[0-9a-f]|7f)/i.test(path)) return FALLBACK;
  try {
    decodeURIComponent(path); // Reject malformed percent encodings.
    const url = new URL(value, RETURN_ORIGIN);
    if (url.origin !== RETURN_ORIGIN || url.pathname.startsWith('//')) return FALLBACK;
    return url.pathname + url.search + url.hash;
  } catch {
    return FALLBACK;
  }
}
