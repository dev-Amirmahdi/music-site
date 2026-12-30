import { NextRequest, NextResponse } from 'next/server';
import { mediaCookieName } from '@/lib/media-session';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; kind: string }> },
) {
  const { id, kind } = await params;
  if (
    !/^[1-9]\d*$/.test(id) ||
    !Number.isSafeInteger(Number(id)) ||
    !['file', 'original'].includes(kind)
  )
    return NextResponse.json({ message: 'Invalid media path' }, { status: 400 });
  const base = process.env.BACKEND_URL;
  if (!base) return NextResponse.json({ message: 'Backend unavailable' }, { status: 503 });
  const headers = new Headers();
  // The non-secret marker selects only this account's HttpOnly credential.
  // Anonymous URLs ignore signed-in cookies belonging to other tabs.
  const session = request.nextUrl.searchParams.get('session');
  const cookie = session ? mediaCookieName(session) : null;
  if (session && !cookie)
    return NextResponse.json({ message: 'Invalid media session' }, { status: 400 });
  const token = cookie ? request.cookies.get(cookie)?.value : undefined;
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const range = request.headers.get('range');
  if (range) headers.set('Range', range);
  try {
    const upstream = await fetch(`${base.replace(/\/+$/, '')}/Media/${id}/${kind}`, {
      headers,
      cache: 'no-store',
      redirect: 'manual',
      signal: request.signal,
    });
    if (upstream.status >= 300 && upstream.status < 400) {
      await upstream.body?.cancel();
      return NextResponse.json({ message: 'Unexpected media redirect' }, { status: 502 });
    }
    const outgoing = new Headers({
      'Cache-Control': 'private, no-store',
      Vary: 'Cookie',
      'X-Content-Type-Options': 'nosniff',
    });
    for (const name of [
      'content-type',
      'content-length',
      'accept-ranges',
      'content-range',
      'content-disposition',
    ]) {
      const value = upstream.headers.get(name);
      if (value) outgoing.set(name, value);
    }
    if (upstream.ok && request.nextUrl.searchParams.get('download') === '1') {
      const disposition = outgoing.get('content-disposition');
      const extension = upstream.headers.get('content-type')?.includes('audio/mpeg') ? '.mp3' : '';
      outgoing.set(
        'content-disposition',
        disposition
          ? disposition.replace(/^(?:inline|attachment)/i, 'attachment')
          : `attachment; filename="music-${id}${extension}"`,
      );
    }
    return new NextResponse(upstream.body, { status: upstream.status, headers: outgoing });
  } catch {
    return NextResponse.json({ message: 'Backend unreachable' }, { status: 502 });
  }
}
