'use client';
import { Suspense, useState } from 'react';
import { SiteSelect } from '@/components/ui/site-select';
import { MiniPodcastPage, RemixesPage } from '@/components/music-pages';
import { AboutPage } from '@/components/about-page';
import {
  PaymentCheckout as CheckoutPage,
  PaymentResult as CheckoutSuccess,
} from '@/components/payments';
import { AuthPage } from '@/components/auth-page';
import { ProfilePage } from '@/components/profile-pages';
import { money, persianDigits } from '@/lib/api';
import { NotFoundGlitch } from '@/components/ui/be-ui-404-not-found';
function Missing() {
  return <NotFoundGlitch />;
}
const cities = ['اسلامشهر', 'شهر ری', 'صدر', 'مفتح', 'تهران پارس', 'منطقه ۱۳ پستی'];
const provinces = [
  'تهران',
  'قم',
  'اصفهان',
  'یزد',
  'فارس',
  'هرمزگان',
  'بوشهر',
  'خراسان جنوبی',
  'خراسان رضوی',
];
function ParcelPage() {
  const [step, setStep] = useState(0),
    [values, setValues] = useState<Record<string, string>>({});
  const titles = ['اطلاعات مرسوله', 'انتخاب سرویس', 'اطلاعات فرستنده', 'اطلاعات گیرنده'];
  const select = (title: string, list: string[]) => (
    <label className="migration-parcel-field" key={title}>
      <span>{title}</span>
      <SiteSelect
        aria-label={title}
        value={values[title] || list[0]}
        onValueChange={(value) => setValues((a) => ({ ...a, [title]: value }))}
        options={list.map((value) => ({ value, label: value }))}
      />
    </label>
  );
  const input = (title: string) => (
    <label className="migration-parcel-field" key={title}>
      <span>{title}</span>
      <input
        type="text"
        className="form-control"
        value={values[title] || ''}
        onChange={(e) => setValues((a) => ({ ...a, [title]: e.target.value }))}
        placeholder={title}
      />
    </label>
  );
  return (
    <div className="migrated-parcel">
      <main className="site-container site-section">
        <nav className="migration-steps" aria-label="مراحل ثبت مرسوله">
          {titles.map((title, i) => (
            <button
              key={title}
              onClick={() => setStep(i)}
              aria-current={step === i ? 'step' : undefined}
            >
              {persianDigits(i + 1)}. {title}
            </button>
          ))}
        </nav>
        <section className="glass-panel migration-parcel">
          <h1>{titles[step]}</h1>
          {step === 0 ? (
            <div className="migration-parcel-grid">
              {select('استان(مبدا)', provinces)}
              {select('شهر(مبدا)', cities)}
              {select('استان(مقصد)', provinces)}
              {select('شهر(مقصد)', cities)}
              {select('سایز بسته', [
                'جعبه سایز ۱ (۱۰*۱۰*۱۵)',
                'جعبه سایز ۲ (۱۰*۱۵*۲۰)',
                'جعبه سایز ۳ (۱۵*۲۰*۲۰)',
                'پاکت نامه A۴ (۳۱×۲۲)',
              ])}
              {select('روش پرداخت', ['درگاه بانکی', 'نقدی در محل', 'کرایه در مقصد'])}
              {input('وزن(گرم)')}
              {input('ارزش کالا(تومان)')}
            </div>
          ) : step === 1 ? (
            <div className="table-responsive">
              <table className="table table-hover table-bordered text-center">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>نوع پست</th>
                    <th>زمان ارسال (روز)</th>
                    <th>قیمت (تومان)</th>
                    <th>توضیحات</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['پیشتاز', '۲ تا ۸ روز', money(70000)],
                    ['سفارشی', '۴ تا ۸ روز', money(70000)],
                    ['ویژه', '۱ تا ۳ روز', money(80000)],
                    ['اکسپرس', '۱ تا ۲ روز', money(90000)],
                  ].map(([name, days, price]) => (
                    <tr key={name}>
                      <td>
                        <input
                          type="radio"
                          name="service"
                          aria-label={name}
                          onChange={() => setValues((v) => ({ ...v, service: name }))}
                        />
                      </td>
                      <td>{name}</td>
                      <td>{days}</td>
                      <td>{price}</td>
                      <td>پست {name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="migration-parcel-grid">
              {['شماره همراه', 'نام', 'نام خانوادگی', 'استان', 'شهر', 'کد پستی', 'آدرس کامل'].map(
                (n) => input((step === 2 ? 'فرستنده: ' : 'گیرنده: ') + n),
              )}
            </div>
          )}
          <div className="migration-parcel-actions">
            <button
              disabled={step === 0}
              className="theme-button theme-button--ghost"
              onClick={() => setStep((v) => v - 1)}
            >
              قبلی
            </button>
            {step < 3 ? (
              <button
                className="theme-button theme-button--primary"
                onClick={() => setStep((v) => v + 1)}
              >
                مرحله بعد
              </button>
            ) : (
              <p className="migration-notice" role="status">
                منبع Angular هیچ سرویس ثبت نهایی فعال برای این فرم ندارد. هیچ مرسوله‌ای ارسال نشده
                است.
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
function View({ path }: { path: string }) {
  const segments = path.split('/').filter(Boolean);
  if (!segments.length) return null;
  const [first, second] = segments;
  if (first === 'remixes' && segments.length === 1) return <RemixesPage />;
  if (first === 'special-remixes' && segments.length === 1) return <RemixesPage special />;
  if (first === 'mini-podcast' && segments.length === 1) return <MiniPodcastPage />;
  if (first === 'aboutUs' && segments.length === 1) return <AboutPage />;
  if (first === 'favorites' && segments.length === 1) return <RemixesPage onlyFavorites />;
  if (first === 'account' && (segments.length === 1 || second === 'login') && segments.length <= 2)
    return <AuthPage />;
  if (first === 'account' && second === 'register' && segments.length === 2) return <AuthPage />;
  if (first === 'account' && second === 'forgot-password' && segments.length === 2)
    return <AuthPage mode="forgot" />;
  if (first === 'checkout' && segments.length === 1) return <CheckoutPage />;
  if (first === 'checkout' && second === 'success' && segments.length === 2)
    return <CheckoutSuccess />;
  if (first === 'payments' && second === 'callback' && segments.length === 2)
    return <CheckoutSuccess />;
  if (
    first === 'profile' &&
    segments.length <= 2 &&
    (!second || ['information', 'orders', 'wallet', 'favorites', 'changePassword'].includes(second))
  )
    return <ProfilePage section={second || 'information'} />;
  if (first === 'parcel' && segments.length === 1) return <ParcelPage />;
  // Angular tracking has no child routes; legal pages are linked but not implemented in the original repo.
  return <Missing />;
}
export function RouteView({ path }: { path: string }) {
  return (
    <Suspense
      fallback={
        <div className="site-container site-section" role="status">
          در حال بارگذاری...
        </div>
      }
    >
      <View path={path} />
    </Suspense>
  );
}
