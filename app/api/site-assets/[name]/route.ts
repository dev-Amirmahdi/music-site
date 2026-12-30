import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { dataDir } from '@/lib/site-settings';

export const runtime = 'nodejs';
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!/^[a-f0-9-]+\.png$/.test(name)) return new Response(null, { status: 404 });
  try { return new Response(await readFile(path.join(dataDir, 'assets', name)), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } }); }
  catch { return new Response(null, { status: 404 }); }
}
