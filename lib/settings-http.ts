import 'server-only';
import { isAdmin } from './site-settings';

export class BodyError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export function failure(message: string, status: number) {
  return Response.json({ message }, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function readBounded(request: Request, limit: number, requireLength = false) {
  const raw = request.headers.get('content-length');
  if (raw === null && requireLength) throw new BodyError('حجم درخواست مشخص نیست.', 411);
  const declared = raw === null ? null : Number(raw);
  if (raw !== null && (!/^\d+$/.test(raw) || !Number.isSafeInteger(declared)))
    throw new BodyError('حجم درخواست معتبر نیست.', 400);
  const tooLarge = () => new BodyError('حجم درخواست بیش از حد مجاز است.', 413);
  if (declared !== null && declared > limit) throw tooLarge();
  if (!request.body) throw new BodyError('بدنه درخواست خالی است.', 400);
  const reader = request.body.getReader();
  const bytes = Buffer.alloc(declared ?? limit);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit || (declared !== null && size > declared)) {
        await reader.cancel().catch(() => undefined);
        throw tooLarge();
      }
      bytes.set(value, size - value.byteLength);
    }
  } finally { reader.releaseLock(); }
  if (!size || (declared !== null && size !== declared)) throw new BodyError('درخواست ناقص است.', 400);
  return bytes.subarray(0, size);
}

export async function readForm(request: Request, limit: number, fields: string[]) {
  const type = request.headers.get('content-type') ?? '';
  if (!/^multipart\/form-data\s*;/i.test(type)) throw new BodyError('نوع درخواست معتبر نیست.', 415);
  const bytes = await readBounded(request, limit);
  try {
    const form = await new Response(bytes, { headers: { 'Content-Type': type } }).formData();
    if (Array.from(form.keys()).length !== fields.length || fields.some(key => form.getAll(key).length !== 1))
      throw new Error();
    return form;
  } catch { throw new BodyError('فرم بارگذاری تصویر معتبر نیست.', 400); }
}

export function settingsHandlers<T>(read: () => Promise<T>, save: (value: T) => Promise<T | null>,
  validate: (value: unknown) => value is T, limit: number, invalid: string) {
  async function GET() {
    try { return Response.json(await read(), { headers: { 'Cache-Control': 'no-store' } }); }
    catch { return failure('خواندن تنظیمات ناموفق بود.', 500); }
  }
  async function PUT(request: Request) {
    if (!await isAdmin(request)) return failure('برای ذخیره از سایت اصلی با حساب مدیر وارد شوید.', 403);
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
      return failure('درخواست باید JSON باشد.', 415);
    try {
      const bytes = await readBounded(request, limit);
      let value: unknown;
      try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
      catch { return failure('اطلاعات ارسالی معتبر نیست.', 400); }
      if (!validate(value)) return failure(invalid, 400);
      const saved = await save(value);
      return saved ? Response.json(saved) : failure('تنظیمات تغییر کرده است. صفحه را تازه کنید.', 409);
    } catch (error) {
      if (error instanceof BodyError) return failure(error.message, error.status);
      return failure('ذخیره تنظیمات ناموفق بود.', 500);
    }
  }
  return { GET, PUT };
}
