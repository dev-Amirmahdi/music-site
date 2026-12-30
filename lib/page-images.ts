import 'server-only';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import sharp from 'sharp';
import type { Metadata } from 'sharp';
import { dataDir, settingsStore } from './settings-store';
import { defaultPageImages, validPageImages, type PageImages } from './page-images-schema';

const images = settingsStore('page-images.json', defaultPageImages, validPageImages);
export const readPageImages = images.read;
export class ImageValidationError extends Error {}

export async function preparePageImage(input: Buffer, kind: 'home' | 'about', mime: string): Promise<Buffer> {
  let metadata: Metadata;
  try { metadata = await sharp(input, { limitInputPixels: 8_000_000, failOn: 'warning' }).metadata(); }
  catch { throw new ImageValidationError('فایل تصویر خراب است یا ابعاد آن بیش از حد مجاز است.'); }
  const types: Record<string, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
  if (!metadata.format || !types[metadata.format] || types[metadata.format] !== mime || (metadata.pages || 1) !== 1)
    throw new ImageValidationError('فقط تصویر ثابت با فرمت JPEG، PNG یا WebP مجاز است.');
  const rotated = (metadata.orientation || 1) >= 5 && (metadata.orientation || 1) <= 8;
  const width = rotated ? metadata.height : metadata.width;
  const height = rotated ? metadata.width : metadata.height;
  if (!width || !height) throw new ImageValidationError('ابعاد تصویر قابل تشخیص نیست.');
  if (kind === 'home' && (width !== 1254 || height !== 1254))
    throw new ImageValidationError(`ابعاد تصویر صفحه اصلی باید دقیقاً ۱۲۵۴ × ۱۲۵۴ پیکسل باشد؛ ابعاد تصویر انتخاب‌شده ${width} × ${height} است.`);
  if (kind === 'about' && (width < 1200 || height < 540))
    throw new ImageValidationError('برای کیفیت مناسب، تصویر درباره ما باید حداقل ۱۲۰۰ × ۵۴۰ پیکسل باشد.');
  try { return await sharp(input, { limitInputPixels: 8_000_000, failOn: 'warning' }).rotate().png().toBuffer(); }
  catch { throw new ImageValidationError('تصویر کامل یا معتبر نیست؛ فایل دیگری انتخاب کنید.'); }
}
export async function savePageImage(kind: 'home' | 'about', revision: number, image: Buffer): Promise<PageImages | null> {
  let target: string | undefined;
  try {
    return await images.update(revision, async current => {
      const name = randomUUID() + '.png';
      const dir = path.join(dataDir, 'assets');
      await mkdir(dir, { recursive: true });
      const file = path.join(dir, name);
      await writeFile(file, image, { flag: 'wx' });
      target = file;
      return { ...current, [kind]: '/api/site-assets/' + name };
    });
  } catch (error) {
    if (target) await unlink(target).catch(() => undefined);
    throw error;
  }
}
