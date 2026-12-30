import { BodyError, failure, readForm } from '@/lib/settings-http';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { prepareBrandImage } from '@/lib/brand-image';
import { dataDir, isAdmin } from '@/lib/site-settings';

export const runtime = 'nodejs';
export async function POST(request: Request) {
  if (!await isAdmin(request)) return Response.json({ message: 'دسترسی مدیر تأیید نشد.' }, { status: 403 });
  try {
    const file = (await readForm(request, 2_100_000, ['file'])).get('file');
    if (!(file instanceof File) || file.size === 0 || file.size > 2_000_000) return Response.json({ message: 'حجم تصویر باید کمتر از ۲ مگابایت باشد.' }, { status: 400 });
    const input = Buffer.from(await file.arrayBuffer());
    const output = await prepareBrandImage(input);
    const name = `${randomUUID()}.png`;
    const dir = path.join(dataDir, 'assets');
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, name), output, { flag: 'wx' });
    return Response.json({ url: `/api/site-assets/${name}` });
  } catch (error) {
    if (error instanceof BodyError) return failure(error.message, error.status);
    return failure('خواندن یا ذخیره تصویر ناموفق بود.', 400);
  }
}
