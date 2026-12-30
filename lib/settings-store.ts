import 'server-only';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

export const dataDir = process.env.SITE_SETTINGS_DIR || path.join(process.cwd(), '.site-data');
const pointer = path.join(dataDir, 'active-version');
const state = globalThis as typeof globalThis & { puniSettingsQueue?: Promise<unknown> };

export function serialize<T>(task: () => Promise<T>): Promise<T> {
  const operation = (state.puniSettingsQueue ?? Promise.resolve()).then(task);
  state.puniSettingsQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

export async function activeDirectory() {
  let version: string;
  try { version = await readFile(pointer, 'utf8'); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return dataDir;
    throw error;
  }
  if (!/^[a-f0-9-]{36}$/.test(version)) throw new Error('Invalid settings version');
  return path.join(dataDir, 'versions', version);
}

async function replace(target: string, text: string) {
  const temp = path.join(dataDir, randomUUID() + '.tmp');
  await mkdir(dataDir, { recursive: true });
  await writeFile(temp, text, { flag: 'wx' });
  try { await rename(temp, target); }
  catch (error) { await unlink(temp).catch(() => undefined); throw error; }
}

export async function activate(files: Record<string, unknown>) {
  const version = randomUUID();
  const dir = path.join(dataDir, 'versions', version);
  await mkdir(dir, { recursive: true });
  for (const [name, value] of Object.entries(files)) {
    await writeFile(path.join(dir, name), JSON.stringify(value, null, 2), { flag: 'wx' });
  }
  await replace(pointer, version);
}

export function settingsStore<T extends { revision: number }>(
  name: string, defaults: T, valid: (value: unknown) => value is T,
) {
  async function read(): Promise<T> {
    const dir = await activeDirectory();
    try {
      const value: unknown = JSON.parse(await readFile(path.join(dir, name), 'utf8'));
      if (!valid(value)) throw new Error('Invalid ' + name);
      return value;
    } catch (error) {
      if (dir === dataDir && (error as NodeJS.ErrnoException).code === 'ENOENT') return defaults;
      throw error;
    }
  }
  function update(revision: number, change: (current: T) => Promise<T>) {
    return serialize(async () => {
      const current = await read();
      if (current.revision !== revision) return null;
      const next = { ...await change(current), revision: revision + 1 };
      if (!valid(next)) throw new Error('Invalid ' + name);
      await replace(path.join(await activeDirectory(), name), JSON.stringify(next, null, 2));
      return next;
    });
  }
  return { read, update, save: (value: T) => update(value.revision, async () => value) };
}
