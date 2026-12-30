import 'server-only';
import { settingsStore } from './settings-store';
export type ContactSettings = { email: string; phone: string; instagram: string; telegram: string; whatsapp: string; revision: number };
export const defaultContact: ContactSettings = { email: '', phone: '', instagram: '', telegram: '', whatsapp: '', revision: 0 };
function validUrl(value: unknown, hosts: string[]): boolean {
  if (value === '') return true;
  if (typeof value !== 'string' || value.length > 300) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && hosts.includes(url.hostname.toLowerCase());
  } catch { return false; }
}
export function validContact(value: unknown): value is ContactSettings {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return Object.keys(v).sort().join(',') === 'email,instagram,phone,revision,telegram,whatsapp' &&
    typeof v.email === 'string' && v.email.length <= 254 && (v.email === '' || /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(v.email)) &&
    typeof v.phone === 'string' && (v.phone === '' || /^\+?[0-9 ()-]{5,25}$/.test(v.phone)) &&
    validUrl(v.instagram, ['instagram.com', 'www.instagram.com']) &&
    validUrl(v.telegram, ['t.me', 'telegram.me', 'www.telegram.me']) &&
    validUrl(v.whatsapp, ['wa.me', 'api.whatsapp.com']) &&
    Number.isSafeInteger(v.revision) && (v.revision as number) >= 0;
}

export const { read: readContact, save: saveContact } = settingsStore(
  'contact.json', defaultContact, validContact,
);
