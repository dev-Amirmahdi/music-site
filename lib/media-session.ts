export function mediaCookieName(session: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(session))
    return null;
  return 'dj-puni-media-' + session.toLowerCase();
}
