'use client';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { Header, Footer, Player } from './shell';
const labels: Record<string, string> = {
  remixes: 'ریمیکس‌ها',
  'special-remixes': 'ریمیکس‌های ویژه',
  'mini-podcast': 'مینی پادکست',
  aboutUs: 'درباره ما',
  favorites: 'علاقه‌مندی‌ها',
  checkout: 'پرداخت',
  payments: 'پرداخت',
  callback: 'نتیجه پرداخت',
  profile: 'پروفایل',
  orders: 'سفارش‌های من',
  wallet: 'کیف پول',
  information: 'اطلاعات شخصی',
  changePassword: 'تغییر رمز عبور',
  parcel: 'ثبت مرسوله',
};
function Breadcrumbs({ path }: { path: string }) {
  if (path === '/payments/callback' || path === '/checkout/success')
    return (
      <div className="migrated-breadcrumbs">
        <nav className="breadcrumbs" aria-label="مسیر فعلی صفحه">
          <Link href="/">خانه</Link> / <span aria-current="page">نتیجه پرداخت</span>
        </nav>
      </div>
    );
  const chunks = path.split('/').filter(Boolean);
  if (!chunks.length) return null;
  return (
    <div className="migrated-breadcrumbs">
      <section className="breadcrumbs" aria-label="مسیر فعلی صفحه">
        <div className="breadcrumbs__surface glass-panel">
          <nav className="breadcrumbs__navigation">
            <Link href="/" className="breadcrumbs__item breadcrumbs__item--first">
              <i className="fas fa-house breadcrumbs__icon" aria-hidden="true" />
              خانه
            </Link>
            {chunks.map((v, i) => (
              <span key={i} className="breadcrumbs__item">
                <i className="fas fa-chevron-left breadcrumbs__separator" aria-hidden="true" />
                {i < chunks.length - 1 ? (
                  <Link href={'/' + chunks.slice(0, i + 1).join('/')}>{labels[v] || v}</Link>
                ) : (
                  <span className="breadcrumbs__item--current" aria-current="page">
                    <i className="fas fa-location-dot breadcrumbs__icon" aria-hidden="true" />
                    {labels[v] || v}
                  </span>
                )}
              </span>
            ))}
          </nav>
        </div>
      </section>
    </div>
  );
}
export function Chrome({ children, settings }: { children: React.ReactNode; settings: { siteName: string; tagline: string; description: string; logoUrl: string } }) {
  const path = usePathname();
  const auth =
    path === '/account/login' ||
    path === '/account/register' ||
    path === '/account/forgot-password' ||
    path === '/account';
  const home = path === '/';
  const loginPage = path === '/account/login';
  return (
    <div className={`migrated-app${path === '/remixes' ? ' migrated-app--remixes' : ''}`}>
      <div
        className={
          home ? 'app-navbar--hero' : loginPage ? 'app-navbar--auth-overlay' : 'app-navbar--sticky'
        }
      >
        <Header settings={settings} />
      </div>
      <div
        className={`app-main${auth ? ' app-main--login' : ''}${loginPage ? ' app-main--login-page' : ''}`}
      >
        <div
          className={`app-page site-container${auth ? ' app-page--login' : ''}${loginPage ? ' app-page--login-page' : ''}`}
        >
          {!auth && !home && <Breadcrumbs path={path} />} {children}
        </div>
      </div>
      {!auth && <Footer settings={settings} />}
      <Player />
    </div>
  );
}
