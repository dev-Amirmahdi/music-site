import 'server-only';
import sharp from 'sharp';

export async function prepareBrandImage(input: Buffer, pngOnly = false) {
  const image = sharp(input, { limitInputPixels: 16_000_000, failOn: 'warning' });
  const meta = await image.metadata();
  if (!(pngOnly ? ['png'] : ['png', 'jpeg', 'webp']).includes(meta.format || '') || (meta.pages || 1) !== 1)
    throw new Error('Invalid brand image');
  return image.rotate().resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
}
