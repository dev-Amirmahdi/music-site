import { readAbout, saveAbout } from '@/lib/about-settings';
import { validAbout } from '@/lib/about-settings-schema';
import { settingsHandlers } from '@/lib/settings-http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const { GET, PUT } = settingsHandlers(
  readAbout, saveAbout, validAbout, 20000, 'اطلاعات درباره DJ معتبر نیست.',
);
