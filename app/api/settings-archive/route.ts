import { BodyError, failure, readBounded } from '@/lib/settings-http';
import { isAdmin } from '@/lib/site-settings';
import { archiveLimit, ArchiveError, exportSettings, importSettings, RevisionConflict } from '@/lib/settings-archive';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const denied = () => failure('برای مدیریت پشتیبان از سایت اصلی با حساب مدیر وارد شوید.', 403);

export async function GET(request: Request) {
  if (!await isAdmin(request)) return denied();
  try {
    const { bytes, version } = await exportSettings();
    return new Response(new Uint8Array(bytes), { headers: {
      ...headers, 'Content-Type': 'application/zip', 'Content-Length': String(bytes.length),
      'Content-Disposition': 'attachment; filename="puni-settings.zip"', 'X-Settings-Version': version,
    } });
  } catch { return failure('تهیه نسخه پشتیبان ممکن نشد. فایل‌ها و تصاویر سایت را بررسی کنید.', 500); }
}

// Admit only one archive upload per process before allocating its body.
let restoring = false;
export async function PUT(request: Request) {
  if (!await isAdmin(request)) return denied();
  const version = request.headers.get('x-settings-version') ?? '';
  if (!/^[a-f0-9]{64}$/.test(version)) return failure('ابتدا از وضعیت فعلی پشتیبان بگیرید.', 428);
  if (request.headers.get('content-type') !== 'application/zip') return failure('فایل ZIP لازم است.', 415);
  if (restoring) return failure('درخواست بازیابی دیگری در حال اجراست. کمی بعد دوباره تلاش کنید.', 409);
  restoring = true;
  try {
    const bytes = await readBounded(request, archiveLimit, true);
    await importSettings(bytes, version);
    return Response.json({ restored: true }, { headers });
  } catch (error) {
    if (error instanceof BodyError) return failure(error.message, error.status);
    if (error instanceof ArchiveError) return failure(error.message, 400);
    if (error instanceof RevisionConflict) return failure('تنظیمات تغییر کرده است. دوباره نسخه فعلی را دانلود کنید.', 409);
    return failure('بازیابی انجام نشد. فضای ذخیره‌سازی سرور را بررسی کنید.', 500);
  } finally {
    restoring = false;
  }
}
