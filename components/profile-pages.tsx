'use client';
import '@/styles/profile-light.scss';
import { InlineAlert } from '@/components/ui/inline-alert';
import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import { useApp } from '@/components/providers';
import { Wallet } from './wallet';
import { Orders } from './orders';
import { ProfileFavorites } from './music-pages';
import { adminHandoffUrl } from '@/lib/admin';
import { clearStoredSession } from '@/lib/auth';
import { persianDigits } from '@/lib/api';
import { ChangePassword, Information, ProfileAvatar } from './profile-v1';
const items = [
  ['information', 'اطلاعات شخصی', 'circle-info'],
  ['orders', 'سفارش‌های من', 'table-list'],
  ['wallet', 'کیف پول', 'wallet'],
  ['favorites', 'علاقه‌مندی‌ها', 'heart'],
  ['changePassword', 'تغییر کلمه عبور', 'lock'],
] as const;
const Ic = ({ name }: { name: string }) => (
  <i className={'fa-solid fa-' + name} aria-hidden="true" />
);
export function ProfilePage({ section = 'information' }: { section?: string }) {
  const reduceMotion = useReducedMotion();
  const {
    user,
    ready,
    logout,
    profile,
    profileLoading,
    profileError,
    profileUnauthorized,
    reloadProfile,
  } = useApp();
  if (!ready)
    return (
      <main className="site-container site-section" role="status">
        در حال آماده‌سازی حساب...
      </main>
    );
  if (!user)
    return (
      <main className="site-container site-section migration-feedback">
        <h1>ورود به حساب کاربری</h1>
        <p>برای دسترسی به پنل شخصی وارد شوید.</p>
        <Link
          className="theme-button theme-button--primary"
          href={'/account/login?returnUrl=' + encodeURIComponent('/profile/' + section)}
        >
          ورود
        </Link>
      </main>
    );
  const adminUrl = adminHandoffUrl(user);
  const profileName =
    profile?.fullName?.trim() ||
    [profile?.firstName, profile?.lastName].filter(Boolean).join(' ').trim() ||
    (profileLoading ? 'در حال بارگذاری…' : 'کاربر');
  return (
    <div className="migrated-profile">
      <main className="profile-dashboard" aria-label="داشبورد کاربری">
        <aside className="profile-dashboard__sidebar">
          <section className="profile-sidebar__identity">
            <ProfileAvatar url={profile?.avatar || null} name={profileName} />
            <div>
              <strong>{profileName}</strong>
              <span>
                {profile?.mobile ? persianDigits(profile.mobile) : 'شماره موبایل ثبت نشده'}
              </span>
            </div>
          </section>
          <nav className="profile-navigation" aria-label="بخش‌های حساب کاربری">
            {items.map(([href, label, icon]) => {
              const url = href.startsWith('/') ? href : '/profile/' + href;
              const current = section === href;
              return (
                <Link
                  key={href}
                  href={url}
                  className={
                    'profile-navigation__link ' +
                    (current ? 'profile-navigation__link--active' : '')
                  }
                  aria-current={current ? 'page' : undefined}
                >
                  <Ic name={icon} />
                  <span>{label}</span>
                  <Ic name="chevron-left" />
                  {current && (
                    <motion.span
                      layoutId="profile-navigation-highlight"
                      className="profile-navigation__active-indicator"
                      aria-hidden="true"
                      transition={
                        reduceMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 320, damping: 32, mass: 0.8 }
                      }
                    />
                  )}
                </Link>
              );
            })}
            {adminUrl && (
              <a
                href={adminUrl}
                className="profile-navigation__link"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Ic name="shield-halved" /> پنل مدیریت <Ic name="arrow-up-right-from-square" />
              </a>
            )}
          </nav>
          <button type="button" className="profile-sidebar__logout" onClick={logout}>
            <Ic name="right-from-bracket" /> خروج از حساب
          </button>
        </aside>
        <section
          className={`profile-dashboard__main${section === 'information' ? ' profile-dashboard__main--information' : section === 'changePassword' ? ' profile-dashboard__main--password' : section === 'orders' ? ' profile-dashboard__main--orders' : section === 'wallet' ? ' profile-dashboard__main--wallet' : section === 'favorites' ? ' profile-dashboard__main--favorites' : ''}`}
        >
          {profileError && (
            <InlineAlert>
              {profileError}{' '}
              {profileUnauthorized ? (
                <button
                  type="button"
                  className="theme-button theme-button--ghost"
                  onClick={() => {
                    clearStoredSession();
                    window.location.assign(
                      '/account/login?returnUrl=' + encodeURIComponent('/profile/' + section),
                    );
                  }}
                >
                  ورود دوباره
                </button>
              ) : (
                <button
                  type="button"
                  className="theme-button theme-button--ghost"
                  onClick={() => void reloadProfile().catch(() => {})}
                >
                  تلاش دوباره
                </button>
              )}
            </InlineAlert>
          )}
          <section
            className="profile-dashboard__content glass-panel"
            aria-label="محتوای بخش انتخاب‌شده"
          >
            {section === 'information' ? (
              <Information profile={profile} loading={profileLoading} onReload={reloadProfile} />
            ) : section === 'changePassword' ? (
              <ChangePassword />
            ) : section === 'wallet' ? (
              <Wallet />
            ) : section === 'favorites' ? (
              <ProfileFavorites />
            ) : (
              <Orders />
            )}
          </section>
        </section>
      </main>
    </div>
  );
}
