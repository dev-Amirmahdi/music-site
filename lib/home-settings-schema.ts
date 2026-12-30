export const defaultHome = {
  "latestTitle": "جدیدترین ریمیکس‌ها",
  "latestDesc": "جدیدترین صداها، مستقیم از استودیوی Dj Puni",
  "popularTitle": "ریمیکس‌های محبوب",
  "popularDesc": "انتخاب‌های محبوب شنونده‌های Dj Puni برای پخش سریع.",
  "premiumTitle": "ریمیکس‌های ویژه",
  "premiumDesc": "آثار ویژه را بشنوید؛ برای آثار خریداری‌نشده، فایل پیش‌نمایش پخش می‌شود.",
  "introTitle": "DJ Puni",
  "introRole": "دی‌جی و تهیه‌کننده موسیقی",
  "introText": "پانی با ترکیب ریتم‌های عمیق، انرژی کلاب و ملودی‌های مدرن، امضای صوتی Dj Puni را شکل می‌دهد. هر ست با هدف ساختن یک تجربه پیوسته و به‌یادماندنی برای شنونده طراحی می‌شود.",
  "showLatest": true,
  "showPopular": true,
  "revision": 0
};
export type HomeSettings = typeof defaultHome;
const limits = {
  "introTitle": 50,
  "introRole": 80,
  "introText": 600,
  "latestTitle": 50,
  "latestDesc": 140,
  "popularTitle": 50,
  "popularDesc": 140,
  "premiumTitle": 50,
  "premiumDesc": 140
};

export function validHome(value: unknown): value is HomeSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const data = value as Record<string, unknown>;
  return Object.keys(data).length === Object.keys(defaultHome).length &&
    typeof data.showLatest === 'boolean' && typeof data.showPopular === 'boolean' &&
    Number.isSafeInteger(data.revision) && Number(data.revision) >= 0 &&
    Object.entries(limits).every(([key, limit]) => {
      const field = data[key];
      return typeof field === 'string' && field.trim().length > 0 && field.length <= limit;
    });
}
