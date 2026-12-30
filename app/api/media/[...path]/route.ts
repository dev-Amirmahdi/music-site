import { NextRequest, NextResponse } from 'next/server';
export const runtime = 'nodejs';

// Public uploads only. Protected music must use /api/media/music and backend entitlement checks.
const mediaTypes: Record<string, readonly string[]> = {
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  png: ['image/png'],
  webp: ['image/webp'],
  gif: ['image/gif'],
  avif: ['image/avif'],
  mp3: ['audio/mpeg'],
  wav: ['audio/wav', 'audio/x-wav', 'audio/wave'],
  ogg: ['audio/ogg'],
  m4a: ['audio/mp4', 'audio/x-m4a'],
  flac: ['audio/flac', 'audio/x-flac'],
  mp4: ['video/mp4'],
  webm: ['video/webm'],
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const backend = process.env.BACKEND_URL;
  if (!backend) return NextResponse.json({ message: 'Backend unavailable' }, { status: 503 });
  const { path } = await params;
  if (
    path.length < 2 ||
    path[0] !== 'uploads' ||
    path.some((p) => !p || p.startsWith('.') || /[\\/%\u0000-\u001f\u007f]/.test(p))
  )
    return NextResponse.json({ message: 'Invalid path' }, { status: 400 });
  const extension = path.at(-1)?.split('.').at(-1)?.toLowerCase() || '';
  const allowedTypes = Object.hasOwn(mediaTypes, extension) ? mediaTypes[extension] : undefined;
  if (!allowedTypes)
    return NextResponse.json({ message: 'Unsupported media type' }, { status: 415 });
  const range = request.headers.get('range');
  const upstreamHeaders = new Headers();
  if (range) upstreamHeaders.set('range', range);
  try {
    // Do not forward caller query parameters to public file handlers.
    const url = new URL('/' + path.map(encodeURIComponent).join('/'), new URL(backend).origin);
    const r = await fetch(url, {
      cache: 'no-store',
      headers: upstreamHeaders,
      redirect: 'manual',
      signal: request.signal,
    });
    if (r.status >= 300 && r.status < 400) {
      await r.body?.cancel();
      return NextResponse.json({ message: 'Unexpected media redirect' }, { status: 502 });
    }
    if (!r.ok) {
      await r.body?.cancel();
      const headers = new Headers({ 'Cache-Control': 'no-store' });
      if (r.status === 416 && r.headers.has('content-range'))
        headers.set('Content-Range', r.headers.get('content-range')!);
      return new NextResponse(null, { status: r.status, headers });
    }
    const type = r.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (!type || !allowedTypes.includes(type)) {
      await r.body?.cancel();
      return NextResponse.json({ message: 'Unsupported media type' }, { status: 415 });
    }
    const headers = new Headers({
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'no-store',
    });
    for (const k of ['accept-ranges', 'content-range']) {
      const v = r.headers.get(k);
      if (v) headers.set(k, v);
    }
    return new NextResponse(r.body, { status: r.status, headers });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
