import { readSettings, saveSettings, validSettings } from '@/lib/site-settings';
import { settingsHandlers } from '@/lib/settings-http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const { GET, PUT } = settingsHandlers(
  readSettings, saveSettings, validSettings, 4096, 'اطلاعات واردشده معتبر نیست.',
);
