import { readHome, saveHome } from '@/lib/home-settings';
import { validHome } from '@/lib/home-settings-schema';
import { settingsHandlers } from '@/lib/settings-http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const { GET, PUT } = settingsHandlers(
  readHome, saveHome, validHome, 8192, 'محتوای صفحه اصلی معتبر نیست.',
);
