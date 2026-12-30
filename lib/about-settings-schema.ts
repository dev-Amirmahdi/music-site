export type AboutSettings = { description: string; focus: string; identity: string; genres: string[]; revision: number };

export const defaultAbout: AboutSettings = {
  description: 'Dj Puni فضای انتشار ریمیکس‌ها و ست‌های اختصاصی DJ Puni است؛ جایی برای تجربه‌ای پیوسته، مدرن و موسیقی‌محور.\n\nاطلاعات رسمی سابقه فعالیت و جزئیات کامل پروفایل پس از تکمیل پروفایل هنرمند در همین بخش منتشر می‌شود.',
  focus: 'ریمیکس و ست‌های اختصاصی',
  identity: 'مدرن، موسیقی‌محور و کلاب',
  genres: ['دیپ هاوس', 'تک هاوس', 'ملودیک تکنو'],
  revision: 0,
};

export function validAbout(value: unknown): value is AboutSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return Object.keys(v).sort().join(',') === 'description,focus,genres,identity,revision' &&
    typeof v.description === 'string' && v.description.length <= 4000 &&
    typeof v.focus === 'string' && v.focus.length <= 200 &&
    typeof v.identity === 'string' && v.identity.length <= 200 &&
    Array.isArray(v.genres) && v.genres.length <= 20 &&
    v.genres.every((genre: unknown) => typeof genre === 'string' && genre.trim().length > 0 && genre.length <= 60) &&
    Number.isSafeInteger(v.revision) && (v.revision as number) >= 0;
}
