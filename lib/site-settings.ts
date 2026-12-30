import 'server-only';
import { settingsStore } from './settings-store';
export { dataDir } from './settings-store';
export type GeneralSettings = { siteName: string; tagline: string; description: string; logoUrl: string; faviconUrl: string; revision: number };
export const defaults: GeneralSettings = { siteName: 'DJ PUNI', tagline: 'پلتفرم ریمیکس دی‌جی', description: 'پلتفرم ریمیکس دیجی پانی', logoUrl: '', faviconUrl: '/assets/dj-puni-favicon.svg', revision: 0 };
export function validSettings(value: unknown): value is GeneralSettings {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return Object.keys(v).sort().join(',') === 'description,faviconUrl,logoUrl,revision,siteName,tagline' &&
    typeof v.siteName === 'string' && v.siteName.trim().length > 0 && v.siteName.length <= 100 &&
    typeof v.tagline === 'string' && v.tagline.length <= 150 &&
    typeof v.description === 'string' && v.description.length <= 300 &&
    typeof v.logoUrl === 'string' && (v.logoUrl === '' || /^\/api\/site-assets\/[a-f0-9-]+\.(png|jpg|webp)$/.test(v.logoUrl)) &&
    typeof v.faviconUrl === 'string' && (v.faviconUrl === '/assets/dj-puni-favicon.svg' || /^\/api\/site-assets\/[a-f0-9-]+\.(png|jpg|webp)$/.test(v.faviconUrl)) &&
    Number.isSafeInteger(v.revision) && (v.revision as number) >= 0;
}

const general = settingsStore('settings.json', defaults, validSettings);
export const readSettings = general.read;
export function saveSettings(value: GeneralSettings) {
  return general.save({ ...value, siteName: value.siteName.trim() });
}
export async function isAdmin(request: Request): Promise<boolean> {
  const token = request.headers.get('authorization');
  const base = process.env.BACKEND_URL;
  if (!token || !/^Bearer [^\s,]+$/.test(token) || !base) return false;
  try {
    const response = await fetch(`${base.replace(/\/+$/, '')}/Profile?includePermissions=true`, { headers: { authorization: token }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000) });
    const body = await response.json();
    return response.ok && body?.isSuccess === true && Array.isArray(body.value?.roles) && body.value.roles.some((role: { id?: number }) => role.id === 1);
  } catch { return false; }
}
