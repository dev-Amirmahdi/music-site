import 'server-only';
import { signManifest, verifyManifest } from './archive-signature';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { activate, dataDir, serialize } from './settings-store';
import { readSettings, validSettings } from './site-settings';
import { readContact, validContact } from './contact-settings';
import { readAbout } from './about-settings';
import { validAbout } from './about-settings-schema';
import { readHome } from './home-settings';
import { validHome } from './home-settings-schema';
import { readDisplay } from './display-settings';
import { validDisplay } from './display-settings-schema';
import { preparePageImage, readPageImages } from './page-images';
import { validPageImages } from './page-images-schema';
import { prepareBrandImage } from './brand-image';

export const archiveLimit = 96 * 1024 * 1024;
export class ArchiveError extends Error {}
export class RevisionConflict extends Error {}
const sections = {
  'settings.json': validSettings, 'contact.json': validContact, 'about.json': validAbout,
  'display.json': validDisplay, 'home.json': validHome, 'page-images.json': validPageImages,
};
type Key = keyof typeof sections;
const keys = Object.keys(sections) as Key[];
const assets = ['logo', 'favicon', 'home', 'about'] as const;
const allowed = new Set(['manifest.json', 'signature.bin', ...keys, ...assets.map(kind => kind + '.png')]);
type Entries = Record<string, Uint8Array>;

async function snapshot() {
  const [settings, contact, about, display, home, images] = await Promise.all([
    readSettings(), readContact(), readAbout(), readDisplay(), readHome(), readPageImages(),
  ]);
  return { 'settings.json': settings, 'contact.json': contact, 'about.json': about,
    'display.json': display, 'home.json': home, 'page-images.json': images };
}
type Snapshot = Awaited<ReturnType<typeof snapshot>>;
function refs(data: Snapshot) {
  return { logo: data['settings.json'].logoUrl, favicon: data['settings.json'].faviconUrl,
    home: data['page-images.json'].home, about: data['page-images.json'].about };
}
function sha(data: Uint8Array | string) {
  return createHash('sha256').update(data).digest('hex');
}
function version(data: Snapshot) { return sha(JSON.stringify(data)); }
function manifest(files: Entries) {
  return JSON.stringify({ format: 'puni-settings-v2', files: Object.keys(files).sort()
    .filter(name => name !== 'manifest.json' && name !== 'signature.bin').map(name => [name, sha(files[name])]) });
}

export function exportSettings() {
  return serialize(async () => {
    const data = await snapshot();
    const files: Entries = {};
    for (const key of keys) files[key] = Buffer.from(JSON.stringify(data[key], null, 2));
    for (const [kind, url] of Object.entries(refs(data))) {
      if (!url.startsWith('/api/site-assets/')) continue;
      const name = path.basename(url);
      if (!/^[a-f0-9-]+\.png$/.test(name)) throw new Error('Invalid asset');
      files[kind + '.png'] = await readFile(path.join(dataDir, 'assets', name));
    }
    files['manifest.json'] = Buffer.from(manifest(files));
    files['signature.bin'] = await signManifest(files['manifest.json']);
    const bytes = zipSync(files, { level: 0 });
    if (bytes.length > archiveLimit) throw new Error('Archive too large');
    return { bytes, version: version(data) };
  });
}

async function unpack(bytes: Uint8Array) {
  try {
    const seen = new Set<string>();
    let total = 0;
    const files = unzipSync(bytes, { filter(entry) {
      const { name, size, originalSize, compression } = entry;
      total += size;
      if (!allowed.has(name) || seen.has(name) || compression !== 0 ||
          !Number.isSafeInteger(size) || size < 1 || size !== originalSize || total > archiveLimit ||
          (name === 'signature.bin' && size !== 32) || size > (name.endsWith('.json') ? 65536 : 36 * 1024 * 1024)) throw new ArchiveError();
      seen.add(name);
      return true;
    } });
    const text = (name: string) => new TextDecoder('utf-8', { fatal: true }).decode(files[name]);
    if (!seen.has('signature.bin') || !seen.has('manifest.json') ||
        !await verifyManifest(files['manifest.json'], files['signature.bin']))
      throw new ArchiveError('امضای فایل معتبر نیست. نسخه امضاشده همین سایت و کلید متناظر لازم است.');
    if (text('manifest.json') !== manifest(files)) throw new ArchiveError();
    const data = Object.fromEntries(keys.map(key => {
      const value: unknown = JSON.parse(text(key));
      if (!sections[key](value)) throw new ArchiveError();
      return [key, value];
    })) as Snapshot;
    for (const [kind, url] of Object.entries(refs(data))) {
      if (url.startsWith('/api/site-assets/') !== seen.has(kind + '.png')) throw new ArchiveError();
    }
    return { files, data };
  } catch (error) {
    if (error instanceof ArchiveError && error.message) throw error;
    throw new ArchiveError('فایل ناقص یا نامعتبر است. فقط ZIP اصلی خروجی پنل را انتخاب کنید.');
  }
}

export function importSettings(bytes: Uint8Array, expected: string) {
  return serialize(async () => {
    const current = await snapshot();
    if (version(current) !== expected) throw new RevisionConflict();
    if (!bytes.length || bytes.length > archiveLimit) throw new ArchiveError('حجم فایل معتبر نیست.');
    const { files, data } = await unpack(bytes);
    const created: string[] = [];
    try {
      for (const kind of assets) {
        const input = files[kind + '.png'];
        if (!input) continue;
        let output: Buffer;
        try {
          output = kind === 'home' || kind === 'about'
            ? await preparePageImage(Buffer.from(input), kind, 'image/png')
            : await prepareBrandImage(Buffer.from(input), true);
        } catch { throw new ArchiveError('تصویر داخل پشتیبان معتبر نیست یا ابعاد مجاز را ندارد.'); }
        const name = randomUUID() + '.png';
        const dir = path.join(dataDir, 'assets');
        await mkdir(dir, { recursive: true });
        const target = path.join(dir, name);
        await writeFile(target, output, { flag: 'wx' });
        created.push(target);
        const url = '/api/site-assets/' + name;
        if (kind === 'home' || kind === 'about') data['page-images.json'][kind] = url;
        else data['settings.json'][kind === 'logo' ? 'logoUrl' : 'faviconUrl'] = url;
      }
      for (const key of keys) data[key].revision = current[key].revision + 1;
      await activate(data);
    } catch (error) {
      await Promise.allSettled(created.map(file => unlink(file)));
      throw error;
    }
  });
}
