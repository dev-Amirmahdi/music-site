'use client';
import { PlaybackIcon } from '@/components/ui/playback-icon';
import Link from 'next/link';
import Image from 'next/image';
import { Around } from '@theme-toggles/react';
import '@theme-toggles/react/styles/around.css';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useApp } from '@/components/providers';
import { useDisplaySettings } from '@/components/display-settings-provider';
import { formatTime, persianDigits } from '@/lib/api';
import { musicKey } from '@/lib/music';
import { adminPanelMenuUrl } from '@/lib/admin';
import '@/styles/player-modes.scss';
import '@/styles/bottom-player-waveform.scss';
import '@/styles/theme-transition.scss';
const menu = [
  ['/', 'صفحه اصلی'],
  ['/remixes', 'ریمیکس‌ها'],
  ['/mini-podcast', 'مینی پادکست'],
  ['/special-remixes', 'ریمیکس‌های ویژه'],
  ['/aboutUs', 'درباره ما'],
] as const;
const I = ({ name, regular = false }: { name: string; regular?: boolean }) => (
  <i className={`${regular ? 'fa-regular' : 'fa-solid'} fa-${name}`} aria-hidden="true" />
);
const PLAYER_WAVEFORM_BAR_COUNT = 56;
function createPlayerWaveform(seed: string) {
  const seedValue = Array.from(seed).reduce(
    (value, character) => (Math.imul(value, 31) + character.charCodeAt(0)) >>> 0,
    7,
  );
  const phaseOffset = (seedValue % 100) / 100;
  return Array.from({ length: PLAYER_WAVEFORM_BAR_COUNT }, (_, index) => {
    const position = (index + 1) / (PLAYER_WAVEFORM_BAR_COUNT + 1);
    const envelope = 0.35 + 0.65 * Math.sin(position * Math.PI);
    const phase = index * 0.52 + phaseOffset * Math.PI * 2;
    const detail = Math.abs(Math.sin(phase) * 0.62 + Math.sin(phase * 2.17) * 0.38);
    return Math.round(12 + envelope * detail * 84);
  });
}
type SiteBrand = { siteName: string; tagline: string; description: string; logoUrl: string };
export function Header({ settings }: { settings: SiteBrand }) {
  const { showMiniPodcastMenu } = useDisplaySettings();
  const visibleMenu = menu.filter(([path]) => showMiniPodcastMenu || path !== '/mini-podcast');
  const pathname = usePathname(),
    { user, theme, toggleTheme, logout, logoutAll, notify, basket, basketReady, ready, profile } =
      useApp();
  const [profileOpen, setProfileOpen] = useState(false),
    [mobileOpen, setMobileOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const themeTransitionRef = useRef<ViewTransition | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const basketCount = basketReady
    ? basket?.items.reduce((count, item) => count + item.quantity, 0) || 0
    : null;
  const adminMenuUrl = ready && user ? adminPanelMenuUrl(user, profile?.roles) : null;
  const authRoute = pathname.startsWith('/account');
  const active = (path: string) => (pathname === path ? 'is-active' : '');
  const changeTheme = () => {
    themeTransitionRef.current?.skipTransition();
    if (
      !document.startViewTransition ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      toggleTheme();
      return;
    }
    document.documentElement.dataset.themeTransition = 'active';
    const transition = document.startViewTransition(() => flushSync(toggleTheme));
    themeTransitionRef.current = transition;
    void transition.ready.catch(() => {});
    void transition.finished
      .finally(() => {
        if (themeTransitionRef.current !== transition) return;
        themeTransitionRef.current = null;
        delete document.documentElement.dataset.themeTransition;
      })
      .catch(() => {});
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Close navigation overlays after router changes, including browser back/forward.
    setMobileOpen(false);
    setProfileOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!profileOpen && !mobileOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (profileOpen && !profileMenuRef.current?.contains(event.target)) setProfileOpen(false);
      if (mobileOpen && !mobileMenuRef.current?.contains(event.target)) setMobileOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [profileOpen, mobileOpen]);
  useEffect(() => {
    if (!mobileOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        mobileMenuButtonRef.current?.focus();
      }
    };
    const closeOnDesktopResize = () => {
      if (window.matchMedia('(min-width: 62rem)').matches) setMobileOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('resize', closeOnDesktopResize);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', closeOnDesktopResize);
    };
  }, [mobileOpen]);
  return (
    <div className="migrated-navbar">
      <header className="site-header">
        <nav className="navbar-shell site-container glass-panel" aria-label="ناوبری اصلی">
          <Link className="navbar-brand" href="/" aria-label="Dj Puni - صفحه اصلی">
            <span className="navbar-brand__mark">
              {settings.logoUrl ? <img src={settings.logoUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <I name="compact-disc" />}
            </span>
            <span className="navbar-brand__copy">
              <strong>{settings.siteName}</strong>
              <small>{settings.tagline}</small>
            </span>
          </Link>
          <ul className="navbar-links" aria-label="لینک‌های اصلی">
            {visibleMenu.map(([path, label]) => (
              <li key={path}>
                <Link href={path} className={active(path)}>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="navbar-actions">
            <Link
              className="theme-icon-button navbar-utility-action"
              href="/remixes"
              aria-label="جستجو"
              title="جستجو"
            >
              <I name="magnifying-glass" />
            </Link>
            {ready && user && (
              <Link
                href="/favorites"
                className="theme-icon-button navbar-utility-action navbar-favorites"
                title="علاقه‌مندی‌ها"
                aria-label="علاقه‌مندی‌ها"
              >
                <I name="heart" regular />
              </Link>
            )}
            <Around
              id="theme-toggle"
              className="theme-icon-button navbar-theme-toggle"
              toggled={theme === 'dark'}
              onClick={changeTheme}
              aria-label={theme === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت تیره'}
              title={theme === 'dark' ? 'حالت روشن' : 'حالت تیره'}
            />
            {ready && user && basketReady && basketCount !== null && basketCount > 0 && (
              <Link
                href={
                  '/checkout?musicIds=' +
                  encodeURIComponent((basket?.items || []).map((item) => item.id).join(','))
                }
                className="theme-icon-button navbar-cart"
                aria-label={`ادامه خرید ${basketCount} ریمیکس`}
                title={`ادامه خرید ${basketCount} ریمیکس`}
              >
                <I name="cart-shopping" />
                <span className="navbar-cart__badge">{basketCount}</span>
              </Link>
            )}
            <div className="navbar-auth navbar-auth--desktop">
              {ready && user ? (
                <div ref={profileMenuRef} className="navbar-profile-menu">
                  <button
                    className="theme-button theme-button--primary navbar-profile-menu__trigger"
                    aria-expanded={profileOpen}
                    aria-haspopup="menu"
                    onClick={() => setProfileOpen((x) => !x)}
                  >
                    <I name="user" regular />
                    <span>پروفایل</span>
                    <I name="chevron-down" />
                  </button>
                  {profileOpen && (
                    <div className="navbar-profile-menu__dropdown" role="menu">
                      <Link
                        className="navbar-profile-menu__item"
                        href="/profile"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                      >
                        <I name="user" />
                        پروفایل
                      </Link>
                      {adminMenuUrl && (
                        <a
                          href={adminMenuUrl}
                          className="navbar-profile-menu__item"
                          role="menuitem"
                          onClick={() => setProfileOpen(false)}
                        >
                          <I name="gears" /> پنل ادمین
                        </a>
                      )}
                      <button
                        className="navbar-profile-menu__item"
                        role="menuitem"
                        onClick={() =>
                          void logoutAll().catch((e) =>
                            notify(
                              e instanceof Error ? e.message : 'خروج از همه دستگاه‌ها انجام نشد.',
                              { variant: 'error' },
                            ),
                          )
                        }
                      >
                        <I name="shield-halved" /> خروج از همه دستگاه‌ها
                      </button>
                      <button
                        className="navbar-profile-menu__item"
                        role="menuitem"
                        onClick={logout}
                      >
                        <I name="right-from-bracket" /> خروج از حساب
                      </button>
                    </div>
                  )}
                </div>
              ) : authRoute ? null : (
                <Link href="/account/login" className="theme-button theme-button--primary">
                  <I name="right-to-bracket" /> ورود / ثبت‌نام
                </Link>
              )}
            </div>
            <div ref={mobileMenuRef} className="navbar-mobile-menu">
              <button
                ref={mobileMenuButtonRef}
                className="theme-icon-button"
                aria-label={mobileOpen ? 'بستن منو' : 'باز کردن منو'}
                aria-controls="mobile-navigation"
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen((v) => !v)}
              >
                <I name={mobileOpen ? 'xmark' : 'bars'} />
              </button>
              <div
                id="mobile-navigation"
                className="navbar-mobile-panel glass-panel"
                role="navigation"
                aria-label="ناوبری موبایل"
                hidden={!mobileOpen}
              >
                <ul className="navbar-mobile-links">
                  {visibleMenu.map(([p, l]) => (
                    <li key={p}>
                      <Link className={active(p)} href={p} onClick={() => setMobileOpen(false)}>
                        {l}
                      </Link>
                    </li>
                  ))}
                  {user && (
                    <li>
                      <Link href="/favorites" onClick={() => setMobileOpen(false)}>
                        علاقه‌مندی‌ها
                      </Link>
                    </li>
                  )}
                  {adminMenuUrl && (
                    <li>
                      <a href={adminMenuUrl} onClick={() => setMobileOpen(false)}>
                        پنل ادمین
                      </a>
                    </li>
                  )}
                </ul>
                <div className="navbar-mobile-actions">
                  {user ? (
                    <>
                      <Link
                        className="theme-button theme-button--primary"
                        href="/profile"
                        onClick={() => setMobileOpen(false)}
                      >
                        پروفایل
                      </Link>
                      <button
                        className="theme-button theme-button--ghost"
                        onClick={() => {
                          setMobileOpen(false);
                          void logoutAll().catch((e) =>
                            notify(
                              e instanceof Error ? e.message : 'خروج از همه دستگاه‌ها انجام نشد.',
                              { variant: 'error' },
                            ),
                          );
                        }}
                      >
                        خروج از همه دستگاه‌ها
                      </button>
                      <button
                        className="theme-button theme-button--ghost"
                        onClick={() => {
                          setMobileOpen(false);
                          logout();
                        }}
                      >
                        خروج
                      </button>
                    </>
                  ) : authRoute ? null : (
                    <Link
                      className="theme-button theme-button--primary"
                      href="/account/login"
                      onClick={() => setMobileOpen(false)}
                    >
                      ورود / ثبت‌نام
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        </nav>
      </header>
    </div>
  );
}
export function Footer({ settings }: { settings: SiteBrand }) {
  const { showMiniPodcastMenu } = useDisplaySettings();
  const navigation = [
    ['/', 'صفحه اصلی'],
    ['/remixes', 'آرشیو ریمیکس‌ها'],
    ['/special-remixes', 'ریمیکس‌های ویژه'],
    ['/mini-podcast', 'مینی پادکست'],
    ['/aboutUs', 'درباره دی‌جی'],
  ] as const;
  return (
    <div className="migrated-footer">
      <footer className="site-footer" id="footer-contact">
        <div className="site-container">
          <div className="site-footer__main">
            <div className="site-footer__brand">
              <Link href="/" className="footer-brand">
                <span className="footer-brand__mark">
                  {settings.logoUrl ? <img src={settings.logoUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <I name="compact-disc" />}
                </span>
                <span className="footer-brand__copy">
                  <strong>{settings.siteName}</strong>
                  <small>{settings.tagline}</small>
                </span>
              </Link>
              <p>{settings.description}</p>
            </div>
            <nav className="site-footer__navigation">
              <h2>دسترسی سریع</h2>
              <ul>
                {navigation.filter(([url]) => showMiniPodcastMenu || url !== '/mini-podcast').map(([url, label]) => (
                  <li key={url}>
                    <Link href={url}>{label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
            <section className="site-footer__socials">
              <h2>همراه ریتم بمانید</h2>
              <p>جدیدترین اجراها و ریمیکس‌ها را دنبال کنید.</p>
              <Link href="/aboutUs#contact" className="site-footer__contact-link">
                مشاهده راه‌های ارتباطی <I name="arrow-left-long" />
              </Link>
            </section>
          </div>
          <div className="site-footer__bottom">
            <p>© {persianDigits(new Date().getFullYear())} دیجی پانی. همه حقوق محفوظ است.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
export function Player() {
  const {
    player,
    togglePlay,
    playerPrevious,
    playerNext,
    toggleShuffle,
    cycleRepeat,
    closePlayer,
    seek,
    volume,
    toggleFavorite,
    favorites,
    favoriteOverrides,
    favoritePending,
    loadingFavorites,
    favoritesError,
  } = useApp();
  const [minimized, setMinimized] = useState(false);
  const t = player.track;
  const waveform = useMemo(() => createPlayerWaveform(t ? musicKey(t) : ''), [t]);
  if (!t) return null;
  const duration = Number.isFinite(player.duration) ? Math.max(0, player.duration) : 0;
  const currentTime = Number.isFinite(player.currentTime) ? Math.max(0, player.currentTime) : 0;
  const progress = duration ? Math.min(100, (currentTime / duration) * 100) : 0;
  const favoriteActive =
    favoriteOverrides[t.id] ??
    (loadingFavorites || favoritesError ? Boolean(t.isFavorite) : favorites.includes(t.id));
  const index = player.playlist.findIndex((x) => musicKey(x) === musicKey(t));
  return (
    <div className="migrated-remix-player">
      <aside
        className={`bottom-player glass-panel${player.isPlaying ? ' is-playing' : ''}${minimized ? ' is-minimized' : ''}`}
        aria-label="پخش‌کننده آهنگ"
      >
        <span className="visually-hidden" aria-live="polite">
          اکنون {persianDigits(t.title)}
        </span>
        <div className="bottom-player__utility">
          <button
            className="bottom-player__utility-button"
            aria-label="بستن پخش‌کننده"
            onClick={closePlayer}
          >
            <I name="xmark" />
          </button>
          <button
            className="bottom-player__utility-button"
            onClick={() => setMinimized((v) => !v)}
            aria-expanded={!minimized}
            aria-label={minimized ? 'باز کردن پخش‌کننده' : 'کوچک کردن پخش‌کننده'}
          >
            <I name={minimized ? 'chevron-up' : 'chevron-down'} />
          </button>
        </div>
        <div className="bottom-player__track">
          <div className="bottom-player__cover">
            <Image
              src={t.coverUrl}
              alt={'کاور ' + persianDigits(t.title)}
              width={72}
              height={72}
              unoptimized={/^https?:\/\//i.test(t.coverUrl)}
              style={{ objectPosition: t.coverPosition }}
            />
          </div>
          <div className="bottom-player__identity">
            <strong title={persianDigits(t.title)}>{persianDigits(t.title)}</strong>
          </div>
        </div>
        <div className="bottom-player__controls">
          <button
            type="button"
            className="bottom-player__button bottom-player__mode"
            onClick={toggleShuffle}
            disabled={player.playlist.length < 2}
            aria-pressed={!!player.shuffle}
            aria-label="پخش تصادفی"
            title={player.shuffle ? 'پخش تصادفی روشن' : 'پخش تصادفی خاموش'}
          >
            <I name="shuffle" />
          </button>
          <button
            className="bottom-player__button bottom-player__secondary-control"
            disabled={
              index < 1 &&
              !(player.shuffle && player.playlist.length > 1) &&
              player.repeatMode !== 'all'
            }
            onClick={playerPrevious}
            aria-label="آهنگ قبلی"
          >
            <I name="backward-step" />
          </button>
          <button
            type="button"
            className="bottom-player__button bottom-player__seek-control"
            onClick={() => seek(Math.max(0, player.currentTime - 10))}
            disabled={!duration}
            aria-label="۱۰ ثانیه عقب"
            title="۱۰ ثانیه عقب"
          >
            <I name="rotate-left" />
          </button>
          <button
            className="bottom-player__button bottom-player__play"
            onClick={() => togglePlay(t, player.playlist)}
            aria-label={player.isPlaying ? 'توقف آهنگ' : 'پخش آهنگ'}
            aria-pressed={player.isPlaying}
          >
            <PlaybackIcon track={t}>
              <I name={player.isPlaying ? 'pause' : 'play'} />
            </PlaybackIcon>
          </button>
          <button
            type="button"
            className="bottom-player__button bottom-player__seek-control"
            onClick={() => seek(Math.min(duration, player.currentTime + 10))}
            disabled={!duration}
            aria-label="۱۰ ثانیه جلو"
            title="۱۰ ثانیه جلو"
          >
            <I name="rotate-right" />
          </button>
          <button
            className="bottom-player__button bottom-player__secondary-control"
            disabled={
              index >= player.playlist.length - 1 &&
              !(player.shuffle && player.playlist.length > 1) &&
              player.repeatMode !== 'all'
            }
            onClick={playerNext}
            aria-label="آهنگ بعدی"
          >
            <I name="forward-step" />
          </button>
          <button
            type="button"
            className="bottom-player__button bottom-player__mode"
            onClick={cycleRepeat}
            aria-pressed={player.repeatMode === 'all' || player.repeatMode === 'one'}
            aria-label={`تکرار: ${player.repeatMode === 'one' ? 'همین آهنگ' : player.repeatMode === 'all' ? 'همه آهنگ‌ها' : 'خاموش'}`}
            title={
              player.repeatMode === 'one'
                ? 'تکرار همین آهنگ؛ کلیک برای خاموش کردن'
                : player.repeatMode === 'all'
                  ? 'تکرار همه؛ کلیک برای تکرار همین آهنگ'
                  : 'تکرار خاموش؛ کلیک برای تکرار همه'
            }
          >
            <I name="repeat" />
            {player.repeatMode === 'one' && (
              <span className="bottom-player__repeat-one" aria-hidden="true">
                ۱
              </span>
            )}
          </button>
        </div>
        <div className="bottom-player__timeline">
          <time>{formatTime(player.currentTime)}</time>
          <div className="bottom-player__waveform">
            <div className="bottom-player__waveform-bars" aria-hidden="true">
              {waveform.map((height, barIndex) => (
                <span
                  className={`bottom-player__waveform-bar${((barIndex + 1) / waveform.length) * 100 <= progress ? ' is-played' : ''}`}
                  key={barIndex}
                  style={{ '--waveform-height': `${height}%` } as React.CSSProperties}
                />
              ))}
            </div>
            <label className="visually-hidden" htmlFor="bottom-player-progress">
              موقعیت پخش
            </label>
            <input
              id="bottom-player-progress"
              className="bottom-player__range bottom-player__progress"
              type="range"
              min={0}
              max={player.duration || 0}
              step={0.1}
              value={Math.min(player.currentTime, player.duration || 0)}
              aria-valuetext={
                player.duration
                  ? `${formatTime(player.currentTime)} از ${formatTime(player.duration)}`
                  : 'آهنگی در حال پخش نیست'
              }
              onChange={(e) => seek(+e.target.value)}
              disabled={!player.duration}
              style={
                {
                  '--player-progress': `${player.duration ? (100 * player.currentTime) / player.duration : 0}%`,
                } as React.CSSProperties
              }
            />
          </div>
          <time>{formatTime(player.duration)}</time>
        </div>
        <div className="bottom-player__actions">
          <button
            className="bottom-player__favorite"
            disabled={
              (t.source !== 'music-v1' && !(t.source === 'premium-v1' && t.isPay)) ||
              t.id <= 0 ||
              favoritePending.includes(t.id)
            }
            aria-busy={favoritePending.includes(t.id)}
            aria-label={`${favoriteActive ? 'حذف' : 'افزودن'} ${persianDigits(t.title)} ${favoriteActive ? 'از' : 'به'} علاقه‌مندی‌ها`}
            aria-pressed={favoriteActive}
            onClick={() => toggleFavorite(t)}
          >
            <I name="heart" regular={!favoriteActive} />
          </button>
          <div className="bottom-player__volume">
            <button
              className="bottom-player__volume-toggle"
              onClick={() => volume(player.volume === 0 ? 0.8 : 0)}
              aria-label={player.volume === 0 ? 'وصل کردن صدا' : 'قطع کردن صدا'}
            >
              <I name={player.volume === 0 ? 'volume-xmark' : 'volume-high'} />
            </button>
            <label className="visually-hidden" htmlFor="bottom-player-volume">
              تنظیم صدا
            </label>
            <input
              id="bottom-player-volume"
              className="bottom-player__range bottom-player__volume-range"
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={player.volume}
              aria-valuetext={persianDigits(`${Math.round(player.volume * 100)}٪`)}
              onChange={(e) => volume(+e.target.value)}
              style={{ '--player-volume': `${player.volume * 100}%` } as React.CSSProperties}
            />
          </div>
        </div>
      </aside>
    </div>
  );
}
