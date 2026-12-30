import { readContact, saveContact, validContact } from '@/lib/contact-settings';
import { settingsHandlers } from '@/lib/settings-http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const { GET, PUT } = settingsHandlers(
  readContact, saveContact, validContact, 4096, 'شماره، ایمیل یا نشانی شبکه‌های اجتماعی معتبر نیست.',
);
