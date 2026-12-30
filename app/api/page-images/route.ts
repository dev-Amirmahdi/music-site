import { BodyError, failure, readForm } from '@/lib/settings-http';
import { ImageValidationError, preparePageImage, readPageImages, savePageImage } from '@/lib/page-images';
import { isAdmin } from '@/lib/site-settings';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
  try { return Response.json(await readPageImages(), { headers: { 'Cache-Control': 'no-store' } }); }
  catch { return Response.json({ message: 'دریافت تصاویر ناموفق بود.' }, { status: 500 }); }
}
export async function POST(request: Request) {
  if (!await isAdmin(request)) return Response.json({ message: 'دسترسی مدیر تأیید نشد. از سایت اصلی وارد پنل شوید.' }, { status: 403 });
  try {
    const body = await readForm(request, 10_100_000, ['file', 'revision', 'kind']);
    const kind = body.get('kind');
    const version = body.get('revision');
    const input = body.get('file');
    if ((kind !== 'home' && kind !== 'about') || typeof version !== 'string' || !/^\d+$/.test(version) || !Number.isSafeInteger(Number(version)))
      return Response.json({ message: 'درخواست معتبر نیست.' }, { status: 400 });
    if (!(input instanceof File) || input.size === 0 || input.size > 10_000_000)
      return Response.json({ message: 'حجم تصویر باید بیشتر از صفر و حداکثر ۱۰ مگابایت باشد.' }, { status: 400 });
    const image = await preparePageImage(Buffer.from(await input.arrayBuffer()), kind, input.type);
    const saved = await savePageImage(kind, Number(version), image);
    return saved ? Response.json(saved) : Response.json({ message: 'تصاویر تغییر کرده‌اند؛ صفحه را تازه کنید.' }, { status: 409 });
  } catch (error) {
    if (error instanceof BodyError) return failure(error.message, error.status);
    if (error instanceof ImageValidationError) return Response.json({ message: error.message }, { status: 400 });
    return Response.json({ message: 'ذخیره تصویر ناموفق بود؛ دوباره تلاش کنید.' }, { status: 500 });
  }
}
