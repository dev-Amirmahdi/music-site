import { NextRequest, NextResponse } from 'next/server';
import { mediaCookieName } from '@/lib/media-session';

export const runtime = 'nodejs';

function sessionResponse(request: NextRequest, token: string) {
  const name = mediaCookieName(request.headers.get('x-media-session') || '');
  if (!name) return NextResponse.json({ message: 'Invalid media session' }, { status: 400 });
  const response = new NextResponse(null, {
    status: 204,
    headers: { 'Cache-Control': 'private, no-store' },
  });
  response.cookies.set(name, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: request.nextUrl.protocol === 'https:',
    path: '/api/media/music',
    ...(token ? {} : { maxAge: 0 }),
  });
  return response;
}

export async function POST(request: NextRequest) {
  const token = /^Bearer ([A-Za-z0-9._~-]+)$/i.exec(
    request.headers.get('authorization') || '',
  )?.[1];
  if (!token || token.length > 3800)
    return NextResponse.json({ message: 'Invalid media session' }, { status: 401 });
  return sessionResponse(request, token);
}

export async function DELETE(request: NextRequest) {
  return sessionResponse(request, '');
}
