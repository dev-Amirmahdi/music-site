'use client';
import { PlaybackIcon } from '@/components/ui/playback-icon';
import { motion, useReducedMotion } from 'motion/react';
import '@/styles/remixes-archive.scss';
import '@/styles/latest-remixes.scss';
import '@/styles/popular-remixes.scss';
import '@/styles/premium-remixes.scss';
import '@/styles/track-waveform.scss';
import '@/styles/profile-favorites.scss';
import { BorderBeam } from '@/components/ui/border-beam';
import { PageLoading } from '@/components/ui/page-loading';
import { usePaginationScroll } from '@/lib/use-pagination-scroll';
import { InlineAlert } from '@/components/ui/inline-alert';
import Link from 'next/link';
import Image from 'next/image';
import { BuyMusic } from './payments';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useApp } from './providers';
import type { HomeSettings } from '@/lib/home-settings-schema';
import { useDisplaySettings } from './display-settings-provider';
import { usePageImages } from './page-images-provider';
import { MusicBackground } from './music-background';
import { PlatformStats } from './platform-stats';
import { formatTime, money, persianDigits } from '@/lib/api';
import {
  getArchiveMusic,
  getMusicSection,
  getPremiumHighlights,
  parseArchiveFilter,
  getPremium,
  musicKey,
  type MusicPage,
  type ArchiveFilter,
} from '@/lib/music';
import type { Remix } from '@/lib/types';
const Icon = ({ name, regular = false }: { name: string; regular?: boolean }) => (
  <i className={`${regular ? 'fa-regular' : 'fa-solid'} fa-${name}`} aria-hidden="true" />
);
const Cover = ({
  remix,
  ...props
}: { remix: Remix } & Omit<ComponentProps<typeof Image>, 'src' | 'alt'>) => (
  <Image
    src={remix.coverUrl}
    alt={'کاور ریمیکس ' + persianDigits(remix.title)}
    style={{ objectPosition: remix.coverPosition }}
    width={6000}
    height={4000}
    unoptimized={/^https?:\/\//i.test(remix.coverUrl)}
    loading="lazy"
    decoding="async"
    {...props}
  />
);
function FavoriteCover({ remix }: { remix: Remix }) {
  const thumbnailUrl = remix.coverUrl;
  const fullSizeUrl = thumbnailUrl.replace(/_thumb(?=\.[^./?#]+(?:[?#]|$))/i, '');
  const [failedFullSizeUrl, setFailedFullSizeUrl] = useState('');
  const imageUrl = failedFullSizeUrl === fullSizeUrl ? thumbnailUrl : fullSizeUrl;
  return (
    <Cover
      remix={{ ...remix, coverUrl: imageUrl }}
      onError={() => {
        if (fullSizeUrl !== thumbnailUrl) setFailedFullSizeUrl(fullSizeUrl);
      }}
    />
  );
}
const Heart = () => (
  <span className="music-like__visual" aria-hidden="true">
    <svg className="music-like__heart music-like__heart--outline" viewBox="0 0 24 24">
      <path d="M17.5 1.917a6.4 6.4 0 0 0-5.5 3.3 6.4 6.4 0 0 0-5.5-3.3A6.8 6.8 0 0 0 0 8.967c0 4.547 4.786 9.513 8.8 12.88a4.974 4.974 0 0 0 6.4 0C19.214 18.48 24 13.514 24 8.967a6.8 6.8 0 0 0-6.5-7.05Zm-3.585 18.4a2.973 2.973 0 0 1-3.83 0C4.947 16.006 2 11.87 2 8.967a4.8 4.8 0 0 1 4.5-5.05A4.8 4.8 0 0 1 11 8.967a1 1 0 0 0 2 0 4.8 4.8 0 0 1 4.5-5.05A4.8 4.8 0 0 1 22 8.967c0 2.903-2.947 7.039-8.085 11.346Z" />
    </svg>
    <svg className="music-like__heart music-like__heart--filled" viewBox="0 0 24 24">
      <path d="M17.5 1.917a6.4 6.4 0 0 0-5.5 3.3 6.4 6.4 0 0 0-5.5-3.3A6.8 6.8 0 0 0 0 8.967c0 4.547 4.786 9.513 8.8 12.88a4.974 4.974 0 0 0 6.4 0C19.214 18.48 24 13.514 24 8.967a6.8 6.8 0 0 0-6.5-7.05Z" />
    </svg>
    <svg className="music-like__celebrate" viewBox="0 0 100 100">
      <polygon points="10,10 20,20" />
      <polygon points="10,50 20,50" />
      <polygon points="20,80 30,70" />
      <polygon points="90,10 80,20" />
      <polygon points="90,50 80,50" />
      <polygon points="80,80 70,70" />
    </svg>
  </span>
);
function DownloadMenu({ remix, compact = false }: { remix: Remix; compact?: boolean }) {
  const { download } = useApp();
  if (!remix.source || remix.id <= 0 || (remix.isPremium && !remix.isPay)) return null;
  return (
    <button
      type="button"
      className={compact ? 'track-card__action track-card__download' : 'theme-icon-button'}
      aria-label={'دریافت فایل ' + persianDigits(remix.title)}
      title="دریافت فایل آهنگ"
      onClick={() => void download(remix)}
    >
      <Icon name="download" />
    </button>
  );
}
function FavoriteButton({
  remix,
  className = 'theme-icon-button remix-card__favorite music-like',
}: {
  remix: Remix;
  className?: string;
}) {
  const {
    favorites,
    favoriteOverrides,
    toggleFavorite,
    favoritePending,
    loadingFavorites,
    favoritesError,
  } = useApp();
  if (
    remix.id <= 0 ||
    (remix.source !== 'music-v1' && !(remix.source === 'premium-v1' && remix.isPay))
  )
    return null;
  const active =
    favoriteOverrides[remix.id] ??
    (loadingFavorites || favoritesError ? Boolean(remix.isFavorite) : favorites.includes(remix.id));
  return (
    <button
      className={className}
      type="button"
      disabled={favoritePending.includes(remix.id)}
      aria-busy={favoritePending.includes(remix.id)}
      aria-pressed={active}
      title={active ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}
      aria-label={`${active ? 'حذف' : 'افزودن'} ${persianDigits(remix.title)} ${active ? 'از' : 'به'} علاقه‌مندی‌ها`}
      onClick={() => void toggleFavorite(remix)}
    >
      <Heart />
    </button>
  );
}
export function RemixCard({
  remix,
  playlist,
  index,
}: {
  remix: Remix;
  playlist: Remix[];
  index: number;
}) {
  const { player, togglePlay } = useApp();
  const active = !!player.track && musicKey(player.track) === musicKey(remix) && player.isPlaying;
  return (
    <div className="migrated-remix-card">
      <article className={'remix-card ' + (active ? 'is-playing' : '')}>
        <div className="remix-card__cover">
          <Cover remix={remix} />
          <span className="remix-card__number">
            #{persianDigits(String(index + 1).padStart(2, '0'))}
          </span>
          <FavoriteButton remix={remix} />
          <button
            className="remix-card__play"
            disabled={!remix.previewUrl}
            aria-pressed={active}
            aria-label={(active ? 'توقف ' : 'پخش ') + persianDigits(remix.title)}
            onClick={() => togglePlay(remix, playlist)}
          >
            <PlaybackIcon track={remix}>
              <Icon name={active ? 'pause' : 'play'} />
            </PlaybackIcon>
          </button>
          {active && (
            <span className="remix-card__equalizer" aria-label="در حال پخش">
              <i />
              <i />
              <i />
            </span>
          )}
        </div>
        <div className="remix-card__body">
          <div className="remix-card__identity">
            <div>
              <h3 className="font-body">{persianDigits(remix.title)}</h3>
              <p>
                {persianDigits(remix.artist)}
                {remix.isPremium && remix.isPay && (
                  <span className="music-purchase-status" role="status">
                    خریداری‌شده
                  </span>
                )}
              </p>
            </div>
            {!remix.isPremium ? (
              <DownloadMenu remix={remix} />
            ) : (
              <div className="remix-card__premium-actions">
                <span className="remix-card__premium">
                  <Icon name="crown" /> ویژه
                </span>
              </div>
            )}
          </div>
          {remix.isPremium &&
            remix.id > 0 &&
            (remix.isPay ? <DownloadMenu remix={remix} /> : <BuyMusic remix={remix} />)}
          <div className="remix-card__meta">
            {remix.genre && <span>{remix.genre}</span>}
            {remix.bpm && <span>{persianDigits(remix.bpm)} BPM</span>}
            {remix.duration && (
              <span>
                <Icon name="clock" regular /> {persianDigits(remix.duration)}
              </span>
            )}
            {remix.plays && (
              <span>
                <Icon name="headphones" /> {money(remix.plays)}
              </span>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}
function TrackWaveform({
  progress,
  playing,
  duration = 0,
  onSeek,
  title,
}: {
  progress: number;
  playing: boolean;
  duration?: number;
  onSeek?: (seconds: number) => void;
  title?: string;
}) {
  const seekable = Number.isFinite(duration) && duration > 0;
  // Decorative waveform; progress comes from the shared audio player, never a timer.
  const bars = Array.from({ length: 56 }, (_, index) => {
    const envelope = Math.sin((index / 55) * Math.PI);
    const height = 3 + envelope * (7 + ((index * 17 + 11) % 23));
    return (
      <rect
        key={index}
        x={index * 4}
        y={(40 - height) / 2}
        width="2"
        height={height}
        rx="1"
        style={{ animationDelay: `${-(index % 9) * 0.11}s` }}
      />
    );
  });
  return (
    <div
      className={`archive-waveform${playing ? ' is-playing' : ''}${onSeek ? ' archive-waveform--interactive' : ''}`}
      role={onSeek ? undefined : 'progressbar'}
      aria-label={onSeek ? undefined : 'پیشرفت پخش آهنگ'}
      aria-valuemin={onSeek ? undefined : 0}
      aria-valuemax={onSeek ? undefined : 100}
      aria-valuenow={onSeek ? undefined : Math.round(progress * 100)}
    >
      <svg viewBox="0 0 222 40" preserveAspectRatio="none" aria-hidden="true">
        {bars}
      </svg>
      <div
        className="archive-waveform__played"
        style={{ clipPath: `inset(0 ${(1 - progress) * 100}% 0 0)` }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 222 40" preserveAspectRatio="none">
          {bars}
        </svg>
      </div>
      {onSeek && (
        <input
          className="archive-waveform__seek"
          type="range"
          min={0}
          max={seekable ? duration : 0}
          step={0.1}
          value={seekable ? progress * duration : 0}
          disabled={!seekable}
          aria-label={`جابه‌جایی زمان پخش ${title || 'آهنگ'}`}
          aria-valuetext={
            seekable
              ? `${formatTime(progress * duration)} از ${formatTime(duration)}`
              : 'ابتدا آهنگ را پخش کنید'
          }
          title={seekable ? 'برای تغییر زمان پخش کلیک کنید یا بکشید' : 'ابتدا آهنگ را پخش کنید'}
          onChange={(event) => onSeek(Number(event.target.value))}
        />
      )}
    </div>
  );
}
export function RemixTrack({
  remix,
  playlist,
  showFavorite = false,
  archiveIndex,
  showPurchaseDetails = false,
}: {
  remix: Remix;
  playlist: Remix[];
  showFavorite?: boolean;
  archiveIndex?: number;
  showPurchaseDetails?: boolean;
}) {
  const { player, togglePlay, seek } = useApp();
  const active = !!player.track && musicKey(player.track) === musicKey(remix) && player.isPlaying;
  const current = !!player.track && musicKey(player.track) === musicKey(remix);
  const progress =
    current && Number.isFinite(player.duration) && player.duration > 0
      ? Math.max(0, Math.min(1, player.currentTime / player.duration))
      : 0;
  return (
    <div
      className={`migrated-remix-track is-mobile-compact${archiveIndex !== undefined ? ' archive-track' : ''}`}
    >
      <article className={'track-card ' + (active ? 'is-playing' : '')}>
        {archiveIndex !== undefined && (
          <span
            className="archive-track__number"
            aria-label={`شماره ${persianDigits(archiveIndex)}`}
          >
            {persianDigits(String(archiveIndex).padStart(2, '0'))}
          </span>
        )}
        <Cover
          remix={remix}
          className="track-card__cover"
          {...(showPurchaseDetails ? { alt: '' } : {})}
        />
        <div className="track-card__identity">
          <h3 className="font-body" title={persianDigits(remix.title)}>
            {persianDigits(remix.title)}
          </h3>
          <p>
            {persianDigits(remix.artist)}
            {remix.isPremium && remix.isPay && !showPurchaseDetails && (
              <span className="music-purchase-status" role="status">
                خریداری‌شده
              </span>
            )}
          </p>
        </div>
        <div className="track-card__details">
          <div className="track-card__meta">
            {remix.duration && (
              <span>
                <Icon name="clock" regular /> {persianDigits(remix.duration)}
              </span>
            )}
            {remix.plays && (
              <span>
                <Icon name="headphones" /> {money(remix.plays)}
              </span>
            )}
          </div>
          {remix.isPremium && archiveIndex === undefined && !showPurchaseDetails && (
            <span className="track-card__price">
              <small>مبلغ: </small>
              {money(remix.price || 0)}
            </span>
          )}
          {showPurchaseDetails &&
            remix.isPremium &&
            (remix.isPay ? (
              <span className="mini-podcast__owned">خریداری‌شده</span>
            ) : (
              <span className="mini-podcast__price">
                <bdi dir="ltr">{money((remix.price ?? 0) / 10)}</bdi>
                <small>تومان</small>
              </span>
            ))}
        </div>
        {archiveIndex !== undefined && (
          <TrackWaveform
            progress={progress}
            playing={active}
            duration={current ? player.duration : 0}
            onSeek={seek}
            title={persianDigits(remix.title)}
          />
        )}
        <div className="track-card__actions">
          {showFavorite && (
            <FavoriteButton
              remix={remix}
              className="track-card__action track-card__favorite music-like"
            />
          )}
          <button
            className="track-card__action track-card__play"
            disabled={!remix.previewUrl}
            aria-pressed={active}
            aria-label={(active ? 'توقف ' : 'پخش ') + persianDigits(remix.title)}
            onClick={() => togglePlay(remix, playlist)}
          >
            <PlaybackIcon track={remix}>
              <Icon name={active ? 'pause' : 'play'} />
            </PlaybackIcon>
          </button>
          <DownloadMenu remix={remix} compact />
          {remix.isPremium && remix.id > 0 && !remix.isPay && <BuyMusic remix={remix} compact />}
        </div>
      </article>
    </div>
  );
}
export function ProfileFavorites() {
  const { favoriteTracks, user, ready, favoritesError, loadingFavorites, refreshFavorites } =
    useApp();
  const loading = !ready || (!!user && loadingFavorites);

  return (
    <section className="profile-favorites" dir="rtl" aria-label="آهنگ‌های موردعلاقه">
      <header className="profile-favorites__heading">
        <div>
          <h2>
            <span className="profile-info__header-icon" aria-hidden="true">
              <Icon name="heart" />
            </span>
            <span className="profile-form__title">علاقه‌مندی‌ها</span>
          </h2>
        </div>
        {!!favoriteTracks.length && (
          <span className="profile-favorites__count" role="status" aria-live="polite">
            <Icon name="headphones" />
            {money(favoriteTracks.length)} آهنگ
          </span>
        )}
      </header>

      {favoritesError && (
        <InlineAlert>
          {favoritesError}{' '}
          <button
            type="button"
            className="theme-button theme-button--ghost"
            onClick={() => void refreshFavorites()}
          >
            تلاش دوباره
          </button>
        </InlineAlert>
      )}

      {loading && !favoriteTracks.length ? (
        <p className="profile-favorites__status" role="status">
          در حال دریافت آهنگ‌های موردعلاقه…
        </p>
      ) : favoriteTracks.length ? (
        <div className="profile-favorites__track-context">
          <div className="remixes-list profile-favorites__list">
            {favoriteTracks.map((remix, index) => (
              <RemixTrack
                key={musicKey(remix)}
                remix={remix}
                playlist={favoriteTracks}
                showFavorite
                archiveIndex={index + 1}
              />
            ))}
          </div>
        </div>
      ) : !loading && !favoritesError ? (
        <div className="profile-favorites__empty" role="status">
          <span aria-hidden="true">
            <Icon name="heart" />
          </span>
          <h3>هنوز آهنگی ذخیره نکرده‌اید</h3>
          <p>از میان ریمیکس‌ها آهنگ‌های دلخواهتان را با دکمهٔ قلب ذخیره کنید.</p>
          <Link className="theme-button theme-button--primary" href="/remixes">
            کشف ریمیکس‌ها <Icon name="arrow-left-long" />
          </Link>
        </div>
      ) : null}
    </section>
  );
}
function HomeViewAllLink({ href }: { href: string }) {
  return (
    <Link className="section-heading__action home-view-all" href={href}>
      <span>مشاهده همه</span>
      <span className="home-view-all__icon" aria-hidden="true">
        <Icon name="arrow-left-long" />
      </span>
    </Link>
  );
}

function Heading({
  title,
  desc,
  icon,
  action,
}: {
  title: string;
  desc: string;
  icon: string;
  action?: ReactNode;
}) {
  return (
    <header className={`section-heading${action ? ' section-heading--with-action' : ''}`}>
      <div className="section-heading__copy">
        <div className="section-heading__title-row">
          <span className="section-heading__title-icon" aria-hidden="true">
            <Icon name={icon} />
          </span>
          <h2 className="section-heading__title">{title}</h2>
        </div>
        <p className="section-heading__description">{desc}</p>
      </div>
      {action}
    </header>
  );
}
function Notice({ error }: { error: string | null }) {
  const { refreshTracks } = useApp();
  return error ? (
    <InlineAlert>
      {persianDigits(error)}{' '}
      <button className="theme-button theme-button--ghost" onClick={refreshTracks}>
        تلاش دوباره
      </button>
    </InlineAlert>
  ) : null;
}
function Hero() {
  const ref = useRef<HTMLVideoElement>(null);
  const [done, setDone] = useState(false);
  const doneRef = useRef(done);
  const [canStart, setCanStart] = useState(false);
  useEffect(() => {
    doneRef.current = done;
  }, [done]);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let cancelled = false;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const start = () => {
      if (cancelled) return;
      if (media.matches) {
        video.pause();
        setDone(true);
        return;
      }
      video.muted = true;
      const p = video.play();
      if (p)
        p.then(() => setCanStart(false)).catch(() => {
          setCanStart(true);
          setDone(true);
        });
    };
    const loaded = () => {
      if (cancelled) return;
      try {
        video.currentTime = video.duration > 31 ? 31 : 0;
      } catch {}
      start();
    };
    const ended = () => setDone(true);
    const failure = () => {
      setCanStart(true);
      setDone(true);
    };
    video.addEventListener('loadedmetadata', loaded);
    video.addEventListener('ended', ended);
    video.addEventListener('error', failure);
    const onMotion = () => {
      if (media.matches) {
        video.pause();
        setDone(true);
      } else if (!doneRef.current) start();
    };
    media.addEventListener('change', onMotion);
    if (video.readyState >= 1) loaded();
    else video.load();
    return () => {
      cancelled = true;
      video.pause();
      video.removeEventListener('loadedmetadata', loaded);
      video.removeEventListener('ended', ended);
      video.removeEventListener('error', failure);
      media.removeEventListener('change', onMotion);
    };
  }, []);
  return (
    <section
      className="site-section site-section--background home__section home__section--hero"
      aria-label="بخش اصلی ریمیکس‌های DJ PUNI"
    >
      <video
        ref={ref}
        className="hero__video"
        muted
        playsInline
        preload="auto"
        loop={false}
        aria-hidden="true"
        disablePictureInPicture
        controlsList="nodownload noplaybackrate noremoteplayback"
        onContextMenu={(e) => e.preventDefault()}
      >
        <source src="/assets/IMG_5198_cut.mp4" type="video/mp4" />
      </video>
      <p className="hero__wordmark" data-wordmark="PUNI" aria-hidden="true">
        PUNI
      </p>
      <div className="site-container hero">
        <div className="hero__content">
          {done && (
            <div className="hero__actions">
              <Link href="/remixes" className="theme-button theme-button--primary hero__cta">
                <Icon name="play" /> <span>کشف ریمیکس‌ها</span>
                <Icon name="arrow-left-long" />
              </Link>
              <Link
                href="/special-remixes"
                className="theme-button theme-button--ghost hero__cta hero__cta--secondary"
              >
                <span>آثار ویژه</span>
                <Icon name="arrow-left" />
              </Link>
            </div>
          )}
          {canStart && !done && (
            <button
              className="theme-button theme-button--primary hero__cta"
              onClick={() => ref.current?.play().catch(() => setDone(true))}
            >
              پخش ویدئو
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
// Temporarily disabled by request. Set to true to restore expanding latest-remix cards.
const LATEST_CARD_EXPANSION_ENABLED = false;
function Latest({ content }: { content: HomeSettings }) {
  const { tracks, tracksError, loadingTracks, player, togglePlay } = useApp();
  const list = tracks;
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  useEffect(() => {
    if (
      LATEST_CARD_EXPANSION_ENABLED &&
      player.isPlaying &&
      player.track &&
      list.some((track) => musicKey(track) === musicKey(player.track!))
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Optional expansion follows the shared audio player's track changes.
      setExpandedKey(musicKey(player.track));
    }
  }, [player.isPlaying, player.track, list]);
  const expanded = !LATEST_CARD_EXPANSION_ENABLED
    ? null
    : list.some((track) => musicKey(track) === expandedKey)
      ? expandedKey
      : list[0]
        ? musicKey(list[0])
        : null;
  return (
    <section id="latest-remixes" className="latest-remixes site-section">
      <div className="site-container">
        <Heading
          title={content.latestTitle}
          desc={content.latestDesc}
          icon="music"
          action={<HomeViewAllLink href="/remixes" />}
        />
        <Notice error={tracksError} />
        {!loadingTracks && !tracksError && !list.length && (
          <p className="migration-notice">هنوز آهنگی منتشر نشده است.</p>
        )}
        <div className="latest-showcase-rows" aria-label={content.latestTitle}>
          {Array.from({ length: Math.ceil(list.length / 4) }, (_, row) => (
            <div className="latest-showcase" key={row}>
              {list.slice(row * 4, row * 4 + 4).map((track) => {
                const current = !!player.track && musicKey(player.track) === musicKey(track);
                const playing = current && player.isPlaying;
                const progress =
                  current && player.duration > 0
                    ? Math.max(0, Math.min(1, player.currentTime / player.duration))
                    : 0;
                return (
                  <article
                    key={musicKey(track)}
                    className={`latest-showcase__card${expanded === musicKey(track) ? ' is-expanded' : ''}${playing ? ' is-playing' : ''}`}
                  >
                    <div className="latest-showcase__art">
                      <Image
                        className="latest-showcase__ambient"
                        src={track.coverUrl}
                        alt=""
                        aria-hidden="true"
                        fill
                        sizes="(max-width: 768px) 100vw, 50vw"
                        unoptimized={/^https?:\/\//i.test(track.coverUrl)}
                        loading="lazy"
                      />
                      <Cover remix={track} className="latest-showcase__cover" />
                    </div>
                    <span className="latest-showcase__badge">جدید</span>
                    <FavoriteButton
                      remix={track}
                      className="theme-icon-button latest-showcase__favorite music-like"
                    />
                    <div className="latest-showcase__body">
                      <h3 className="font-body" title={persianDigits(track.title)}>
                        {persianDigits(track.title)}
                      </h3>
                      <p>{persianDigits(track.artist)}</p>
                      <div className="latest-showcase__footer">
                        {track.duration && (
                          <span className="latest-showcase__duration">
                            {persianDigits(track.duration)}
                          </span>
                        )}
                        <div className="latest-showcase__wave">
                          <TrackWaveform progress={progress} playing={playing} />
                        </div>
                        <div className="latest-showcase__actions">
                          <button
                            type="button"
                            className="theme-icon-button latest-showcase__play"
                            disabled={!track.previewUrl}
                            aria-pressed={playing}
                            aria-label={(playing ? 'توقف ' : 'پخش ') + persianDigits(track.title)}
                            onClick={() => {
                              if (LATEST_CARD_EXPANSION_ENABLED) setExpandedKey(musicKey(track));
                              togglePlay(track, list);
                            }}
                          >
                            <PlaybackIcon track={track}>
                              <Icon name={playing ? 'pause' : 'play'} />
                            </PlaybackIcon>
                          </button>
                          {!track.isPremium || track.isPay ? (
                            <DownloadMenu remix={track} />
                          ) : (
                            track.id > 0 && <BuyMusic remix={track} />
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
function Popular({ content }: { content: HomeSettings }) {
  const { popularTracks, popularError, loadingTracks, player, togglePlay, seek } = useApp();
  const list = popularTracks.slice(0, 6);
  const first = list[0];
  const isPlaying = (track: Remix) =>
    !!player.track && musicKey(player.track) === musicKey(track) && player.isPlaying;
  const playButton = (track: Remix) => (
    <button
      type="button"
      className="popular-showcase__play"
      disabled={!track.previewUrl}
      aria-pressed={isPlaying(track)}
      aria-label={(isPlaying(track) ? 'توقف ' : 'پخش ') + persianDigits(track.title)}
      onClick={() => togglePlay(track, list)}
    >
      <PlaybackIcon track={track}>
        <Icon name={isPlaying(track) ? 'pause' : 'play'} />
      </PlaybackIcon>
    </button>
  );
  const trackAction = (track: Remix) =>
    !track.isPremium || track.isPay ? (
      <DownloadMenu remix={track} compact />
    ) : track.id > 0 ? (
      <BuyMusic remix={track} compact />
    ) : null;
  const trackWaveform = (track: Remix) => {
    const current = !!player.track && musicKey(player.track) === musicKey(track);
    const duration = current && Number.isFinite(player.duration) ? player.duration : 0;
    const progress = duration > 0 ? Math.max(0, Math.min(1, player.currentTime / duration)) : 0;
    return (
      <TrackWaveform
        progress={progress}
        playing={isPlaying(track)}
        duration={duration}
        onSeek={seek}
        title={persianDigits(track.title)}
      />
    );
  };
  return (
    <section className="popular-remixes site-section">
      <div className="site-container">
        <Heading
          title={content.popularTitle}
          desc={content.popularDesc}
          icon="heart"
          action={<HomeViewAllLink href="/remixes?filter=popular" />}
        />
        <Notice error={popularError} />
        {!loadingTracks && !popularError && !list.length && (
          <p className="migration-notice">هنوز آهنگی در این بخش منتشر نشده است.</p>
        )}
        {!loadingTracks && !popularError && first && (
          <div className="popular-showcase">
            <article
              className={`popular-showcase__featured${isPlaying(first) ? ' is-playing' : ''}`}
            >
              <BorderBeam />
              <Cover remix={first} className="popular-showcase__cover" />
              <span className="popular-showcase__badge">
                <Icon name="crown" /> شماره ۱ محبوب‌ها
              </span>
              <div className="popular-showcase__feature-body">
                <h3 className="font-body">{persianDigits(first.title)}</h3>
                <p>
                  {persianDigits(first.artist)}
                  {first.isPremium && first.isPay && (
                    <span className="music-purchase-status">خریداری‌شده</span>
                  )}
                  {first.duration && (
                    <>
                      {' '}
                      · <bdi>{persianDigits(first.duration)}</bdi>
                    </>
                  )}
                </p>
                <div className="popular-showcase__feature-actions">
                  {playButton(first)}
                  {trackAction(first)}
                  <FavoriteButton remix={first} className="track-card__action music-like" />
                  {trackWaveform(first)}
                </div>
              </div>
            </article>
            {list.length > 1 && (
              <ol
                className="popular-showcase__list"
                start={2}
                aria-label="رتبه‌های بعدی ریمیکس‌های محبوب"
              >
                {list.slice(1).map((track, index) => (
                  <li
                    className={`popular-showcase__row${isPlaying(track) ? ' is-playing' : ''}`}
                    key={musicKey(track)}
                  >
                    <span
                      className="popular-showcase__rank"
                      aria-label={`رتبه ${persianDigits(index + 2)}`}
                    >
                      {persianDigits(String(index + 2).padStart(2, '0'))}
                    </span>
                    <Cover remix={track} className="popular-showcase__thumbnail" />
                    <div className="popular-showcase__identity">
                      <h3 className="font-body" title={persianDigits(track.title)}>
                        {persianDigits(track.title)}
                      </h3>
                      <p>
                        <span className="popular-showcase__artist">
                          {persianDigits(track.artist)}
                        </span>
                        {track.isPremium && track.isPay && (
                          <span className="music-purchase-status">خریداری‌شده</span>
                        )}
                        {track.duration && (
                          <>
                            <span className="popular-showcase__meta-separator" aria-hidden="true">
                              ·
                            </span>
                            <bdi className="popular-showcase__duration">
                              {persianDigits(track.duration)}
                            </bdi>
                          </>
                        )}
                      </p>
                    </div>
                    {trackWaveform(track)}
                    <div className="popular-showcase__row-actions">
                      {playButton(track)}
                      {trackAction(track)}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
function PremiumCardContour({ playing }: { playing: boolean }) {
  const reduceMotion = useReducedMotion();
  const svgRef = useRef<SVGSVGElement>(null);
  const [{ width, height, buttonSize, baseline }, setGeometry] = useState({
    width: 400,
    height: 500,
    buttonSize: 64,
    baseline: 494,
  });
  useEffect(() => {
    const card = svgRef.current?.parentElement;
    if (!card) return;
    const observer = new ResizeObserver(() => {
      const bounds = card.getBoundingClientRect();
      const button = card.querySelector('.premium-showcase__play')?.getBoundingClientRect();
      if (!button) return;
      setGeometry({
        width: bounds.width,
        height: bounds.height,
        buttonSize: button.width,
        baseline: button.top + button.height / 2 - bounds.top,
      });
    });
    observer.observe(card);
    return () => observer.disconnect();
  }, []);
  const center = width / 2;
  const corner = width * 0.075;
  // Use pixel geometry so the circular notch keeps a 7px gap at every card width.
  const radius = buttonSize / 2 + 7;
  const shoulder = 16;
  const contactX = (Math.sqrt(3) * radius) / 2;
  // Cubic approximation of each 60-degree circular arc, with tangent shoulder joins.
  const arcControl = (4 / 3) * Math.tan(Math.PI / 12) * radius;
  const scaleX = 400 / Math.max(width, 1);
  const scaleY = 400 / Math.max(height, 1);
  const point = (x: number, rise = 0) =>
    `${x * scaleX} ${(baseline - (playing ? rise : 0)) * scaleY}`;
  const edge = [
    `M${0.5 * scaleX} ${28 * scaleY} V${(baseline - corner) * scaleY} Q${0.5 * scaleX} ${baseline * scaleY} 30 ${baseline * scaleY}`,
    `H${(center - radius - shoulder) * scaleX}`,
    `C${point(center - radius - shoulder / 2)} ${point(center - contactX - 5, radius / 2 - 5 * Math.sqrt(3))} ${point(center - contactX, radius / 2)}`,
    `C${point(center - contactX + arcControl / 2, radius / 2 + (arcControl * Math.sqrt(3)) / 2)} ${point(center - arcControl, radius)} ${point(center, radius)}`,
    `C${point(center + arcControl, radius)} ${point(center + contactX - arcControl / 2, radius / 2 + (arcControl * Math.sqrt(3)) / 2)} ${point(center + contactX, radius / 2)}`,
    `C${point(center + contactX + 5, radius / 2 - 5 * Math.sqrt(3))} ${point(center + radius + shoulder / 2)} ${point(center + radius + shoulder)}`,
    `H370 Q${(width - 0.5) * scaleX} ${baseline * scaleY} ${(width - 0.5) * scaleX} ${(baseline - corner) * scaleY} V${28 * scaleY}`,
    `Q${(width - 0.5) * scaleX} ${0.5 * scaleY} ${(width - 28) * scaleX} ${0.5 * scaleY} H${28 * scaleX} Q${0.5 * scaleX} ${0.5 * scaleY} ${0.5 * scaleX} ${28 * scaleY} Z`,
  ].join(' ');
  const transition = { duration: reduceMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] as const };
  return (
    <svg
      ref={svgRef}
      className="premium-showcase__curve"
      viewBox="0 0 400 400"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <motion.path
        className="premium-showcase__curve-fill"
        initial={false}
        animate={{ d: edge }}
        transition={transition}
      />
      <motion.path
        className="premium-showcase__curve-outer"
        initial={false}
        animate={{ d: edge }}
        transition={transition}
      />
    </svg>
  );
}
function PremiumCards({ tracks, compact = false }: { tracks: Remix[]; compact?: boolean }) {
  const { player, togglePlay } = useApp();
  const list = tracks;
  return (
    <div className={`premium-showcase${compact ? ' premium-showcase--compact' : ''}`}>
      {list.map((track) => {
        const playing =
          !!player.track && musicKey(player.track) === musicKey(track) && player.isPlaying;
        return (
          <article
            className={`premium-showcase__card${playing ? ' is-playing' : ''}`}
            key={musicKey(track)}
          >
            {playing && compact && <BorderBeam />}
            {!compact && <PremiumCardContour playing={playing} />}
            <Cover remix={track} className="premium-showcase__cover" />
            <div className="premium-showcase__body">
              <div className="premium-showcase__identity">
                <h3 className="font-body" title={persianDigits(track.title)}>
                  {persianDigits(track.title)}
                </h3>
                <p title={persianDigits(track.artist)}>
                  {persianDigits(track.artist || 'DJ Puni')}
                </p>
              </div>
            </div>
            <div className="premium-showcase__footer">
              <div
                className={`premium-showcase__price${track.isPay ? ' premium-showcase__price--owned' : ''}`}
              >
                {track.isPay ? (
                  <strong className="premium-showcase__owned">خریداری‌شده</strong>
                ) : track.price !== undefined ? (
                  <div className="premium-showcase__amount">
                    <strong>
                      <bdi className="price-value" dir="ltr">
                        {money(track.price)}
                      </bdi>
                    </strong>
                    <span>تومان</span>
                  </div>
                ) : (
                  <strong>اعلام نشده</strong>
                )}
              </div>
              <div className="premium-showcase__purchase">
                {track.id > 0 ? (
                  track.isPay ? (
                    <>
                      <DownloadMenu remix={track} />
                      <FavoriteButton
                        remix={track}
                        className="theme-icon-button premium-showcase__favorite music-like"
                      />
                    </>
                  ) : (
                    <BuyMusic remix={track} label="خرید" />
                  )
                ) : (
                  <span className="premium-showcase__unavailable">خرید در دسترس نیست</span>
                )}
              </div>
            </div>
            <button
              type="button"
              className="premium-showcase__play"
              disabled={!track.previewUrl}
              aria-pressed={playing}
              aria-label={`${playing ? 'توقف' : 'پخش'} ${persianDigits(track.title)}`}
              onClick={() => togglePlay(track, list)}
            >
              <PlaybackIcon track={track}>
                {!compact && !playing ? (
                  <svg
                    className="premium-showcase__play-icon"
                    viewBox="0 0 384 512"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="M73 39c-14.8-9.1-33.4-9.4-48.5-.9S0 62.6 0 80L0 432c0 17.4 9.4 33.4 24.5 41.9s33.7 8.1 48.5-.9L361 297c14.3-8.7 23-24.2 23-41s-8.7-32.2-23-41L73 39z" />
                  </svg>
                ) : (
                  <Icon name={playing ? 'pause' : 'play'} />
                )}
              </PlaybackIcon>
            </button>
          </article>
        );
      })}
    </div>
  );
}
function Premium({ content }: { content: HomeSettings }) {
  const { premiums, premiumError, loadingTracks } = useApp();
  const list = premiums.slice(0, 6);
  if (!loadingTracks && !premiumError && !list.length) return null;
  return (
    <section className="premium-remixes site-section">
      <div className="site-container">
        <Heading
          title={content.premiumTitle}
          desc={content.premiumDesc}
          icon="crown"
          action={<HomeViewAllLink href="/special-remixes" />}
        />
        <Notice error={premiumError} />
        {!loadingTracks && !premiumError && <PremiumCards tracks={list} />}
      </div>
    </section>
  );
}
export function DJIntro({ content }: { content: HomeSettings }) {
  const { home } = usePageImages();
  return (
    <section className="dj-intro site-section">
      <PlatformStats />
      <div className="dj-intro__layout site-container">
        <figure className="dj-intro__visual">
          <div className="dj-intro__image-frame">
            <Image
              src={home}
              alt="DJ Puni در حال اجرای موسیقی"
              width="1254"
              height="1254"
              sizes="(max-width: 768px) 100vw, 50vw"
              loading="lazy"
            />
            <figcaption className="dj-intro__signature glass-panel">
              <Icon name="wave-square" />
              <span>
                <small>دیجی پانی</small> DJ Puni
              </span>
            </figcaption>
          </div>
        </figure>
        <div className="dj-intro__content">
          <header className="dj-intro__header section-heading section-heading--compact">
            <div className="section-heading__title-row">
              <span className="section-heading__title-icon" aria-hidden="true">
                <Icon name="headphones-simple" />
              </span>
              <h2 className="section-heading__title">{content.introTitle}</h2>
            </div>
            <p className="dj-intro__role section-heading__description">{content.introRole}</p>
          </header>
          <p className="dj-intro__description">{content.introText}</p>
          <div className="dj-intro__genres">
            <span>دیپ هاوس</span>
            <span>تک هاوس</span>
            <span>ملودیک تکنو</span>
          </div>
          <Link className="theme-button theme-button--primary dj-intro__cta" href="/aboutUs">
            درباره دی‌جی <Icon name="arrow-left-long" />
          </Link>
        </div>
      </div>
    </section>
  );
}
export function HomePage({ content }: { content: HomeSettings }) {
  const { loadingTracks } = useApp();
  const { showPremiumHome } = useDisplaySettings();
  if (loadingTracks) return <PageLoading />;

  return (
    <div className="migrated-home">
      <main className="home" aria-label="صفحه اصلی پلتفرم ریمیکس">
        <Hero />
        {process.env.NEXT_PUBLIC_ENABLE_DEMO_DATA === 'true' && (
          <p className="site-container">پیش‌نمایش با داده‌های نمونه؛ صداها آزمایشی‌اند و خرید فعال نیست.</p>
        )}
        <div className="home__music-stage">
          <MusicBackground />
          {content.showLatest && <Latest content={content} />}
          {content.showPopular && <Popular content={content} />}
          {showPremiumHome && <Premium content={content} />}
          <DJIntro content={content} />
        </div>
      </main>
    </div>
  );
}
const MONTHLY_SPECIALS_ENABLED = false;
function MonthlySpecials() {
  const { user, ready, player, togglePlay } = useApp();
  const [items, setItems] = useState<Remix[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [slide, setSlide] = useState(0);
  const [stops, setStops] = useState<number[]>([0]);
  const rail = useRef<HTMLDivElement>(null);
  const token = user?.token;
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Clear stale account highlights before their replacement request.
    setLoading(true);
    setError(null);
    setItems([]);
    setSlide(0);
    getPremiumHighlights(token, controller.signal)
      .then((tracks) => {
        if (!controller.signal.aborted) setItems(tracks);
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'دریافت ویژه‌ها انجام نشد.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [ready, token, revision]);
  useEffect(() => {
    const container = rail.current;
    if (!container) return;
    const measure = () => {
      const max = container.scrollWidth - container.clientWidth;
      const edge = container.getBoundingClientRect().right;
      const offsets = Array.from(container.children).map((card) =>
        Math.min(
          max,
          Math.max(0, edge - card.getBoundingClientRect().right - container.scrollLeft),
        ),
      );
      setStops(
        offsets.filter((offset, index) => !index || Math.abs(offset - offsets[index - 1]) > 2),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [items, loading]);
  const go = (index: number) => {
    const container = rail.current;
    if (!container) return;
    container.scrollTo({
      left: -(stops[index] || 0),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  };
  return (
    <section className="monthly-specials" aria-labelledby="monthly-specials-title">
      <header className="monthly-specials__heading">
        <h2 id="monthly-specials-title">
          <Icon name="fire" /> ویژه‌های این ماه
        </h2>
        <p>منتخبی از جدیدترین ریمیکس‌های اختصاصی DJ PUNI</p>
      </header>
      {loading ? (
        <p className="monthly-specials__notice" role="status">
          در حال دریافت ویژه‌ها...
        </p>
      ) : error ? (
        <InlineAlert>
          {persianDigits(error)}{' '}
          <button
            type="button"
            className="theme-button theme-button--ghost"
            onClick={() => setRevision((value) => value + 1)}
          >
            تلاش دوباره
          </button>
        </InlineAlert>
      ) : !items.length ? (
        <p className="monthly-specials__notice" role="status">
          هنوز ریمیکس ویژه‌ای منتشر نشده است.
        </p>
      ) : (
        <>
          <div
            className="monthly-specials__rail"
            ref={rail}
            tabIndex={0}
            role="region"
            aria-label="اسلایدر ریمیکس‌های ویژه"
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return;
              if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault();
                go(
                  Math.max(
                    0,
                    Math.min(stops.length - 1, slide + (event.key === 'ArrowLeft' ? 1 : -1)),
                  ),
                );
              }
            }}
            onScroll={() => {
              const container = rail.current;
              if (!container) return;
              let closest = 0;
              let distance = Infinity;
              stops.forEach((offset, index) => {
                const delta = Math.abs(offset + container.scrollLeft);
                if (delta < distance) {
                  distance = delta;
                  closest = index;
                }
              });
              setSlide(closest);
            }}
          >
            {items.map((track) => {
              const playing =
                !!player.track && musicKey(player.track) === musicKey(track) && player.isPlaying;
              return (
                <article
                  className={`monthly-specials__card${playing ? ' is-playing' : ''}`}
                  key={musicKey(track)}
                >
                  <div className="monthly-specials__art">
                    <Cover remix={track} />
                    <span className="monthly-specials__badge">اختصاصی</span>
                    {track.duration && (
                      <span className="monthly-specials__duration">
                        {persianDigits(track.duration)}
                      </span>
                    )}
                    <button
                      type="button"
                      className="monthly-specials__play"
                      aria-label={
                        (playing ? 'توقف ' : 'پخش پیش‌نمایش ') + persianDigits(track.title)
                      }
                      aria-pressed={playing}
                      disabled={!track.previewUrl}
                      onClick={() => togglePlay(track, items)}
                    >
                      <PlaybackIcon track={track}>
                        <Icon name={playing ? 'pause' : 'play'} />
                      </PlaybackIcon>
                    </button>
                  </div>
                  <div className="monthly-specials__identity">
                    <h3 className="font-body" title={persianDigits(track.title)}>
                      {persianDigits(track.title)}
                    </h3>
                    <p>
                      {persianDigits(track.artist)}
                      {track.genre && <> · {track.genre}</>}
                    </p>
                    {track.isPay ? (
                      <span className="monthly-specials__owned">خریداری‌شده</span>
                    ) : (
                      track.id > 0 && <BuyMusic remix={track} compact />
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          {stops.length > 1 && (
            <div className="monthly-specials__dots" aria-label="انتخاب اسلاید">
              {stops.map((offset, index) => (
                <button
                  type="button"
                  key={offset}
                  aria-label={`نمایش اسلاید ${persianDigits(index + 1)}`}
                  aria-current={slide === index ? 'true' : undefined}
                  onClick={() => go(index)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
function PageHeading({
  title,
  eyebrow,
  desc,
  icon,
}: {
  title: string;
  eyebrow?: string;
  desc: string;
  icon: string;
}) {
  return (
    <header className="page-heading page-heading--center">
      {eyebrow && (
        <p className="page-heading__eyebrow">
          <Icon name={icon} /> {eyebrow}
        </p>
      )}
      <h1 className="page-heading__title">{title}</h1>
      {desc && <p className="page-heading__description">{desc}</p>}
    </header>
  );
}
const MINI_PODCAST_LIMIT = 100;
const MINI_PODCAST_BATCH = 12;
type MiniPodcastResult = {
  token: string | undefined;
  revision: number;
  data: { tracks: Remix[] } | { error: string };
};

export function MiniPodcastPage() {
  const { ready, user } = useApp();
  const token = user?.token;
  const [result, setResult] = useState<MiniPodcastResult | null>(null);
  const [revision, setRevision] = useState(0);
  const [visibleCount, setVisibleCount] = useState(MINI_PODCAST_BATCH);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    getMusicSection('mini-podcast', MINI_PODCAST_LIMIT, token, controller.signal)
      .then((tracks) => {
        if (!controller.signal.aborted) setResult({ token, revision, data: { tracks } });
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        const error = cause instanceof Error ? cause.message : 'دریافت مینی پادکست‌ها انجام نشد.';
        setResult({ token, revision, data: { error } });
      });
    return () => controller.abort();
  }, [ready, revision, token]);

  const data =
    ready && result && result.token === token && result.revision === revision ? result.data : null;

  return (
    <div className="migrated-remixes">
      <main className="remixes-page mini-podcast">
        <div className="remixes-page__stage">
          <section className="site-section remixes-page__content">
            <div className="site-container">
              <PageHeading title="مینی پادکست" desc="" icon="podcast" />
              {!data ? (
                <p className="remix-results__empty" role="status">
                  در حال دریافت مینی پادکست‌ها…
                </p>
              ) : 'error' in data ? (
                <InlineAlert>
                  {data.error}{' '}
                  <button
                    type="button"
                    className="theme-button theme-button--ghost"
                    onClick={() => setRevision((value) => value + 1)}
                  >
                    تلاش دوباره
                  </button>
                </InlineAlert>
              ) : data.tracks.length ? (
                <>
                  <h2 className="visually-hidden">فهرست مینی پادکست‌ها</h2>
                  <div className="remixes-list">
                    {data.tracks.slice(0, visibleCount).map((track, index) => (
                      <RemixTrack
                        key={musicKey(track)}
                        remix={track}
                        playlist={data.tracks}
                        archiveIndex={index + 1}
                        showFavorite
                        showPurchaseDetails
                      />
                    ))}
                  </div>
                  {visibleCount < data.tracks.length && (
                    <div className="music-pagination">
                      <button
                        type="button"
                        className="theme-button theme-button--ghost"
                        onClick={() => setVisibleCount((count) => count + MINI_PODCAST_BATCH)}
                      >
                        نمایش مینی پادکست‌های بیشتر
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="remix-results__empty" role="status">
                  <Icon name="podcast" />
                  <h2>هنوز مینی پادکستی منتشر نشده است</h2>
                  <Link className="theme-button theme-button--ghost" href="/remixes">
                    مرور ریمیکس‌ها
                  </Link>
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export function RemixesPage({
  special = false,
  onlyFavorites = false,
}: {
  special?: boolean;
  onlyFavorites?: boolean;
}) {
  const { archivePageSize } = useDisplaySettings();
  const { favoriteTracks, user, ready, favoritesError, loadingFavorites, refreshFavorites } =
    useApp();
  const searchParams = useSearchParams(),
    router = useRouter();
  const query = searchParams.get('q') || '';
  const filter = parseArchiveFilter(searchParams.get('filter'));
  const rawPage = Number(searchParams.get('page') || 1);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const listRef = usePaginationScroll(page);
  const [search, setSearch] = useState(query);
  const [active, setActive] = useState(0);
  const swipeStartX = useRef<number | null>(null);
  const ignoreSwipeClick = useRef(false);
  const [result, setResult] = useState<MusicPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Browser history changes must reset the search draft and carousel position together.
    setSearch(query);
    setActive(0);
  }, [query, page, onlyFavorites]);
  useEffect(() => {
    if (special || onlyFavorites) return;
    const nextQuery = search.trim();
    if (nextQuery === query) return;
    const timeout = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (filter !== 'all') params.set('filter', filter);
      if (nextQuery) params.set('q', nextQuery);
      router.replace('/remixes' + (params.size ? '?' + params.toString() : ''));
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [search, query, router, special, onlyFavorites, filter]);
  const token = user?.token;
  useEffect(() => {
    if (!ready || onlyFavorites) return;
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Clear the previous catalog page/account before the replacement request.
    setLoading(true);
    setError(null);
    setResult(null);
    (special
      ? getPremium(page, token, controller.signal)
      : getArchiveMusic(page, query, filter, token, controller.signal, archivePageSize)
    )
      .then((data) => {
        if (!controller.signal.aborted) setResult(data);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [ready, onlyFavorites, special, page, query, filter, token, revision, archivePageSize]);
  const list = onlyFavorites ? favoriteTracks : result?.items || [];
  const busy = !ready || (onlyFavorites ? loadingFavorites : loading);
  const failure = onlyFavorites ? favoritesError : error;
  if (busy) return <PageLoading />;
  const selected = list.length ? Math.min(active, list.length - 1) : 0;
  const totalPages = result?.paging.totalPage || 1;
  const pageNumbers = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((a, b) => a - b);
  const goPage = (next: number) => {
    const params = new URLSearchParams();
    if (!special && filter !== 'all') params.set('filter', filter);
    if (query && !special) params.set('q', query);
    if (next > 1) params.set('page', String(next));
    router.replace(
      (special ? '/special-remixes' : '/remixes') + (params.size ? '?' + params.toString() : ''),
      { scroll: false },
    );
  };
  const submitSearch = (value: string) => {
    const nextQuery = value.trim();
    const params = new URLSearchParams();
    if (filter !== 'all') params.set('filter', filter);
    if (nextQuery) params.set('q', nextQuery);
    router.replace('/remixes' + (params.size ? '?' + params.toString() : ''));
  };
  const selectFilter = (next: ArchiveFilter) => {
    const params = new URLSearchParams();
    if (next !== 'all') params.set('filter', next);
    if (search.trim()) params.set('q', search.trim());
    router.replace('/remixes' + (params.size ? '?' + params.toString() : ''), { scroll: false });
  };
  const title = onlyFavorites ? 'علاقه‌مندی‌ها' : special ? 'ریمیکس‌های ویژه' : 'ریمیکس‌ها';
  return (
    <div
      className={
        onlyFavorites
          ? 'migrated-favorites'
          : special
            ? 'migrated-special-remixes'
            : 'migrated-remixes'
      }
    >
      <main
        className={
          onlyFavorites ? 'favorites-page' : special ? 'special-remixes-page' : 'remixes-page'
        }
      >
        <div
          className={`${onlyFavorites ? 'favorites-page' : special ? 'special-remixes-page' : 'remixes-page'}__stage`}
        >
          <section
            ref={listRef}
            className={`site-section pagination-list-start ${onlyFavorites ? 'favorites-page__content' : special ? 'special-remixes-page__content' : 'remixes-page__content'}`}
          >
            <div className="site-container">
              <PageHeading
                title={title}
                icon={onlyFavorites ? 'heart' : special ? 'crown' : 'wave-square'}
                eyebrow={
                  onlyFavorites
                    ? 'انتخاب‌های شما'
                    : special
                      ? 'مجموعه پریمیوم دیجی پانی'
                      : 'آرشیو دیجی پانی'
                }
                desc={
                  onlyFavorites
                    ? 'مجموعه شخصی شما؛ برای انتخاب ورق بزنید و بدون وقفه گوش کنید.'
                    : ''
                }
              />
              {!special && !onlyFavorites && (
                <form
                  className="remix-search"
                  role="search"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitSearch(search);
                  }}
                >
                  <div className="remix-search__field glass-panel">
                    <Icon name="magnifying-glass" />
                    <input
                      aria-label="جستجو میان ریمیکس‌ها"
                      id="remix-search-input"
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="عنوان آهنگ یا نام هنرمند را جستجو کنید..."
                      autoComplete="off"
                    />
                    {search && (
                      <button
                        className="theme-icon-button remix-search__clear"
                        type="button"
                        onClick={() => {
                          setSearch('');
                          submitSearch('');
                        }}
                        aria-label="پاک کردن جستجو"
                      >
                        <Icon name="xmark" />
                      </button>
                    )}
                  </div>
                </form>
              )}
              {!special && !onlyFavorites && (
                <div className="archive-filters" role="group" aria-label="فیلتر ریمیکس‌ها">
                  {(
                    [
                      ['all', 'همه ریمیکس‌ها', 'border-all'],
                      ['latest', 'جدیدترین', 'bolt'],
                      ['popular', 'محبوب‌ترین', 'heart'],
                      ['exclusive', 'اختصاصی', 'crown'],
                    ] as const
                  ).map(([value, label, icon]) => (
                    <button
                      key={value}
                      type="button"
                      className="archive-filters__button"
                      aria-pressed={filter === value}
                      onClick={() => selectFilter(value)}
                    >
                      <Icon name={icon} regular={icon === 'heart'} />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              )}
              {MONTHLY_SPECIALS_ENABLED && !special && !onlyFavorites && <MonthlySpecials />}
              {failure && (
                <InlineAlert>
                  {failure}{' '}
                  <button
                    type="button"
                    className="theme-button theme-button--ghost"
                    onClick={() =>
                      onlyFavorites ? refreshFavorites() : setRevision((value) => value + 1)
                    }
                  >
                    تلاش دوباره
                  </button>
                </InlineAlert>
              )}
              {onlyFavorites && !user ? (
                <div className="migration-notice">
                  <p>برای مشاهده علاقه‌مندی‌ها وارد حساب شوید.</p>
                  <Link
                    href="/account/login?returnUrl=%2Ffavorites"
                    className="theme-button theme-button--primary"
                  >
                    ورود
                  </Link>
                </div>
              ) : failure ? null : list.length ? (
                onlyFavorites ? (
                  <div className="favorites-carousel-shell">
                    <div className="favorites-carousel__summary">
                      <p className="favorites-page__count" role="status" aria-live="polite">
                        <strong>{list.length}</strong> آهنگ ذخیره‌شده
                      </p>
                      <p className="favorites-carousel__hint">
                        <Icon name="arrow-right" /> برای مرور، از دکمه‌ها یا کلیدهای جهت استفاده
                        کنید.
                      </p>
                    </div>
                    <div
                      className="favorites-carousel"
                      tabIndex={0}
                      role="region"
                      aria-roledescription="چرخ‌وفلک"
                      aria-label="ریمیکس‌های موردعلاقه"
                      onPointerDown={(e) => {
                        ignoreSwipeClick.current = false;
                        swipeStartX.current = e.pointerType === 'touch' ? e.clientX : null;
                      }}
                      onPointerUp={(e) => {
                        if (swipeStartX.current === null) return;
                        const distance = e.clientX - swipeStartX.current;
                        swipeStartX.current = null;
                        if (Math.abs(distance) < 40 || list.length < 2) return;
                        ignoreSwipeClick.current = true;
                        setActive((current) =>
                          distance < 0
                            ? (current + 1) % list.length
                            : (current - 1 + list.length) % list.length,
                        );
                      }}
                      onPointerCancel={() => {
                        swipeStartX.current = null;
                      }}
                      onClickCapture={(e) => {
                        if (!ignoreSwipeClick.current) return;
                        ignoreSwipeClick.current = false;
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowLeft') setActive((a) => (a + 1) % list.length);
                        if (e.key === 'ArrowRight')
                          setActive((a) => (a - 1 + list.length) % list.length);
                      }}
                    >
                      <div className="favorites-carousel__track">
                        {list.map((t, i) => (
                          <article
                            key={musicKey(t)}
                            className={
                              'favorite-slide ' +
                              (i === selected
                                ? 'is-active'
                                : i === (selected + 1) % list.length
                                  ? 'is-next'
                                  : i === (selected - 1 + list.length) % list.length
                                    ? 'is-previous'
                                    : 'is-hidden')
                            }
                            onClick={() => setActive(i)}
                          >
                            <div className="favorite-slide__cover">
                              <FavoriteCover remix={t} />
                            </div>
                            {i === active && (
                              <div className="favorite-slide__content">
                                <h2 className="font-body">{persianDigits(t.title)}</h2>
                                <div className="favorite-slide__actions">
                                  <PlaybackButton remix={t} playlist={list} />
                                  <FavoriteButton
                                    remix={t}
                                    className="theme-icon-button favorite-slide__remove music-like"
                                  />
                                </div>
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                      <button
                        className="theme-icon-button favorites-carousel__control favorites-carousel__control--previous"
                        onClick={() => setActive((a) => (a - 1 + list.length) % list.length)}
                        aria-label="قبلی"
                      >
                        <Icon name="chevron-left" />
                      </button>
                      <button
                        className="theme-icon-button favorites-carousel__control favorites-carousel__control--next"
                        onClick={() => setActive((a) => (a + 1) % list.length)}
                        aria-label="بعدی"
                      >
                        <Icon name="chevron-right" />
                      </button>
                    </div>
                    <section
                      className="favorites-track-list"
                      aria-labelledby="favorites-track-list-title"
                    >
                      <div className="favorites-track-list__heading">
                        <h2 id="favorites-track-list-title">فهرست آهنگ‌های موردعلاقه</h2>
                      </div>
                      <div className="remixes-list">
                        {list.map((t) => (
                          <RemixTrack key={musicKey(t)} remix={t} playlist={list} showFavorite />
                        ))}
                      </div>
                    </section>
                  </div>
                ) : special ? (
                  <PremiumCards tracks={list} compact />
                ) : (
                  <div className="remixes-list">
                    {list.map((t, i) => (
                      <RemixTrack
                        key={musicKey(t)}
                        remix={t}
                        playlist={list}
                        showFavorite
                        archiveIndex={(page - 1) * (result?.paging.take || 10) + i + 1}
                      />
                    ))}
                  </div>
                )
              ) : onlyFavorites ? (
                <div className="favorites-page__empty" role="status">
                  <span className="favorites-page__empty-icon" aria-hidden="true">
                    <Icon name="heart" />
                  </span>
                  <p className="favorites-page__empty-eyebrow">هنوز مجموعه‌ای نساخته‌اید</p>
                  <h2>هنوز آهنگی ذخیره نکرده‌اید</h2>
                  <p>
                    از میان ریمیکس‌ها آهنگ‌های دلخواهتان را انتخاب کنید تا اینجا در دسترس باشند.
                  </p>
                  <Link className="theme-button theme-button--primary" href="/remixes">
                    کشف ریمیکس‌ها <Icon name="arrow-left-long" />
                  </Link>
                </div>
              ) : (
                <div className="remix-results__empty" role="status">
                  <Icon name={special ? 'crown' : 'magnifying-glass'} />
                  <h2>
                    {onlyFavorites
                      ? 'هنوز آهنگی ذخیره نکرده‌اید'
                      : special
                        ? 'ریمیکس ویژه‌ای موجود نیست'
                        : 'نتیجه‌ای پیدا نشد'}
                  </h2>
                  <p>
                    {onlyFavorites
                      ? 'آهنگ‌های دلخواه خود را با دکمهٔ قلب ذخیره کنید.'
                      : special
                        ? 'ریمیکس‌های پریمیوم جدید در همین صفحه منتشر می‌شوند.'
                        : 'عنوان آهنگ یا نام هنرمند دیگری را جستجو کنید.'}
                  </p>
                </div>
              )}
              {!onlyFavorites &&
                !failure &&
                result &&
                (result.paging.totalPage > 1 || (!special && result.paging.totalItem > 0)) && (
                  <nav className="music-pagination" aria-label="صفحه‌های موسیقی">
                    <button
                      type="button"
                      className="theme-button theme-button--ghost"
                      disabled={page <= 1}
                      onClick={() => goPage(page - 1)}
                    >
                      <Icon name="chevron-right" /> قبلی
                    </button>
                    {!special && (
                      <div className="music-pagination__numbers">
                        {pageNumbers.map((number, index) => (
                          <span className="music-pagination__item" key={number}>
                            {index > 0 && number - pageNumbers[index - 1] > 1 && (
                              <span className="music-pagination__ellipsis" aria-hidden="true">
                                …
                              </span>
                            )}
                            <button
                              type="button"
                              className="music-pagination__number"
                              aria-label={`صفحهٔ ${money(number)}`}
                              aria-current={number === page ? 'page' : undefined}
                              onClick={() => {
                                if (number !== page) goPage(number);
                              }}
                            >
                              {money(number)}
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      className="theme-button theme-button--ghost"
                      disabled={page >= result.paging.totalPage}
                      onClick={() => goPage(page + 1)}
                    >
                      بعدی <Icon name="chevron-left" />
                    </button>
                    <span className="music-pagination__status" aria-live="polite">
                      صفحهٔ {money(result.paging.currentPage)} از {money(totalPages)}
                    </span>
                  </nav>
                )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
function PlaybackButton({ remix, playlist }: { remix: Remix; playlist: Remix[] }) {
  const { player, togglePlay } = useApp();
  const active = !!player.track && musicKey(player.track) === musicKey(remix) && player.isPlaying;
  return (
    <button
      type="button"
      className="favorite-slide__play"
      aria-pressed={active}
      onClick={() => togglePlay(remix, playlist)}
      aria-label={(active ? 'توقف ' : 'پخش ') + persianDigits(remix.title)}
    >
      <PlaybackIcon track={remix}>
        <Icon name={active ? 'pause' : 'play'} />
      </PlaybackIcon>
    </button>
  );
}
