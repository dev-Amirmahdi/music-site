import { trustedAdminUrl } from '@/lib/admin';

export function GET() {
  const configured = trustedAdminUrl(process.env.NEXT_PUBLIC_ADMIN_PANEL_URL);
  if (!configured)
    return new Response('A valid admin panel URL is not configured', {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  const origin = configured.origin;
  const attribute = origin.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return new Response(
    `<!doctype html><html data-admin-origin="${attribute}"><head><meta name="referrer" content="no-referrer"></head><body><script src="/admin-session-bridge.js"></script></body></html>`,
    {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': `default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; frame-ancestors ${origin}`,
      },
    },
  );
}
