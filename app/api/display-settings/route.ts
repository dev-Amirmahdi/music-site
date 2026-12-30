import { readDisplay, saveDisplay } from '@/lib/display-settings';
import { validDisplay } from '@/lib/display-settings-schema';
import { settingsHandlers } from '@/lib/settings-http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const { GET, PUT } = settingsHandlers(
  readDisplay, saveDisplay, validDisplay, 1024, 'تنظیمات نمایش معتبر نیست.',
);
