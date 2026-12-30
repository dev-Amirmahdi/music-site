import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { dataDir } from './settings-store';

async function signingKey(create: boolean) {
  const configured = process.env.SITE_ARCHIVE_KEY;
  if (configured !== undefined) {
    if (!/^[a-f0-9]{64}$/i.test(configured)) throw new Error('Invalid archive key configuration');
    return Buffer.from(configured, 'hex');
  }
  const file = path.join(dataDir, '.archive-key');
  try {
    const key = await readFile(file);
    if (key.length !== 32) throw new Error('Invalid archive key file');
    return key;
  } catch (error) {
    if (!create || (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    await mkdir(dataDir, { recursive: true, mode: 0o700 });
    const key = randomBytes(32);
    await writeFile(file, key, { flag: 'wx', mode: 0o600 });
    return key;
  }
}

function signature(key: Buffer, manifest: Uint8Array) {
  return createHmac('sha256', key).update('puni-settings-v2\0').update(manifest).digest();
}

export async function signManifest(manifest: Uint8Array) {
  return signature(await signingKey(true), manifest);
}

export async function verifyManifest(manifest: Uint8Array, mac: Uint8Array) {
  if (!mac || mac.byteLength !== 32) return false;
  return timingSafeEqual(signature(await signingKey(false), manifest), mac);
}
