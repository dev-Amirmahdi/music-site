import { NextRequest, NextResponse } from 'next/server';
export const runtime = 'nodejs';
async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const base = process.env.BACKEND_URL;
  if (!base)
    return NextResponse.json({ message: 'BACKEND_URL is not configured' }, { status: 503 });
  const { path } = await context.params;
  const url = new URL(
    base.replace(/\/+$/, '') +
      '/' +
      path.map(encodeURIComponent).join('/') +
      request.nextUrl.search,
  );
  const headers = new Headers();
  const token = request.headers.get('authorization');
  if (token) headers.set('authorization', token);
  const type = request.headers.get('content-type');
  if (type) headers.set('content-type', type);
  const range = request.headers.get('range');
  if (range) headers.set('range', range);
  try {
    const response = await fetch(url, {
      method: request.method,
      headers,
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer(),
      cache: 'no-store',
      redirect: 'manual',
    });
    const outHeaders = new Headers();
    for (const name of [
      'content-type',
      'content-disposition',
      'location',
      'content-range',
      'content-length',
      'accept-ranges',
      'cache-control',
    ]) {
      const v = response.headers.get(name);
      if (v) outHeaders.set(name, v);
    }
    return new NextResponse(response.body, { status: response.status, headers: outHeaders });
  } catch {
    return NextResponse.json({ message: 'Backend unreachable' }, { status: 502 });
  }
}
export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE };
