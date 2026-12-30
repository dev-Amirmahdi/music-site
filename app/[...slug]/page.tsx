import { RouteView } from '@/components/routes';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
const titles: Record<string, string> = {
  remixes: 'ریمیکس‌ها',
  'special-remixes': 'ریمیکس‌های ویژه',
  'mini-podcast': 'مینی پادکست',
  aboutUs: 'درباره ما',
  favorites: 'علاقه‌مندی‌ها',
  checkout: 'پرداخت',
  'checkout/success': 'وضعیت سفارش',
  'payments/callback': 'نتیجه پرداخت',
  account: 'ورود / ثبت‌نام',
  'account/login': 'ورود / ثبت‌نام',
  'account/register': 'ورود / ثبت‌نام',
  'account/forgot-password': 'بازیابی رمز عبور',
  'profile/orders': 'سفارش‌های من',
  'profile/wallet': 'کیف پول',
  'profile/favorites': 'علاقه‌مندی‌ها',
  'profile/information': 'اطلاعات فردی',
  'profile/changePassword': 'تغییر رمز عبور',
  parcel: 'ثبت مرسوله',
};
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}): Promise<Metadata> {
  const { slug = [] } = await params;
  return { title: titles[slug.join('/')] || 'دیجی پانی' };
}
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug = [] } = await params;
  if (slug[0] === 'shop' || slug[0] === 'basket') notFound();
  if (slug.join('/') === 'profile/notifications') redirect('/profile');
  if (slug.join('/') === 'account/register') {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(await searchParams)) {
      if (Array.isArray(value)) value.forEach((item) => query.append(key, item));
      else if (value !== undefined) query.set(key, value);
    }
    redirect('/account/login' + (query.size ? '?' + query.toString() : ''));
  }
  return <RouteView path={'/' + slug.join('/')} />;
}
