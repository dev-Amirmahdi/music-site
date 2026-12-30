'use client';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  type ReactNode,
} from 'react';
import { assetUrl } from '@/lib/api';
import { checkMediaAccess, musicMediaUrl, syncMediaSession } from '@/lib/media';
import { useNotifications } from '@/components/toast-provider';
import type { Notify } from '@/lib/toast';
import { getProfile, ProfileApiError, type UserProfile } from '@/lib/profile';
import {
  clearStoredSession,
  loadSession,
  revokeAllSessions,
  revokeSession,
  saveSession,
  userFromTokens,
  type AuthTokens,
} from '@/lib/auth';
import type { Basket, BasketItem, PlayerState, Remix, User } from '@/lib/types';
import { nextPlaylistIndex } from '@/lib/playback-order';
import { getOrder } from '@/lib/orders';
import { forgetCoordinated, renewCoordinated, watchSession } from '@/lib/session-channel';
import {
  getMusicSection,
  getPremium,
  getFavorites,
  setMusicFavorite,
  countMusicPlay,
  musicKey,
} from '@/lib/music';
type Theme = 'light' | 'dark';
const musicBasketKey = (user: User | null) =>
  'music-basket-v1:' +
  encodeURIComponent(String(user?.id || user?.userId || user?.userName || 'guest'));
function readMusicBasket(key: string): BasketItem[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value)
      ? value.filter(
          (item): item is BasketItem =>
            item &&
            Number.isSafeInteger(item.id) &&
            item.id > 0 &&
            item.type === 'Premium Remix' &&
            Number.isSafeInteger(item.quantity) &&
            item.quantity > 0,
        )
      : [];
  } catch {
    return [];
  }
}
type AppContext = {
  ready: boolean;
  theme: Theme;
  toggleTheme: () => void;
  user: User | null;
  profile: UserProfile | null;
  profileLoading: boolean;
  profileError: string;
  profileUnauthorized: boolean;
  reloadProfile: () => Promise<void>;
  completeAuth: (tokens: AuthTokens, identity: string, rememberMe: boolean) => User;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  tracks: Remix[];
  popularTracks: Remix[];
  popularError: string | null;
  premiumError: string | null;
  favoritesError: string | null;
  loadingFavorites: boolean;
  favoritePending: number[];
  favoriteOverrides: Record<number, boolean>;
  refreshFavorites: () => void;
  premiums: Remix[];
  loadingTracks: boolean;
  tracksError: string | null;
  refreshTracks: () => void;
  basket: Basket | null;
  basketReady: boolean;
  addToBasket: (track: Remix) => Promise<void>;
  removeBasketItem: (id: number) => boolean;
  clearPaidOrder: (orderId: number) => Promise<void>;
  favorites: number[];
  favoriteTracks: Remix[];
  toggleFavorite: (track: Remix) => Promise<void>;
  player: PlayerState;
  togglePlay: (track: Remix, playlist?: Remix[]) => void;
  seek: (time: number) => void;
  volume: (value: number) => void;
  playerPrevious: () => void;
  playerNext: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  closePlayer: () => void;
  notify: Notify;
  download: (track: Remix) => Promise<void>;
};
const C = createContext<AppContext | null>(null);
export const useApp = () => {
  const c = useContext(C);
  if (!c) throw Error('Missing App Provider');
  return c;
};
const initial: PlayerState = {
  shuffle: false,
  repeatMode: 'off',
  track: null,
  isPlaying: false,
  isLoading: false,
  currentTime: 0,
  duration: 0,
  volume: 0.8,
  playlist: [],
};
const BUFFERING_INDICATOR_DELAY_MS = 250;

export function Providers({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false),
    [theme, setTheme] = useState<Theme>('dark'),
    [user, setUser] = useState<User | null>(null),
    [basket, setBasket] = useState<Basket | null>(null);
  const [basketReady, setBasketReady] = useState(false);
  const [favorites, setFavorites] = useState<number[]>([]),
    [favoriteTracks, setFavoriteTracks] = useState<Remix[]>([]),
    [favoriteOverrides, setFavoriteOverrides] = useState<Record<number, boolean>>({}),
    [tracks, setTracks] = useState<Remix[]>([]),
    [popularTracks, setPopularTracks] = useState<Remix[]>([]),
    [premiums, setPremiums] = useState<Remix[]>([]),
    [tracksError, setTracksError] = useState<string | null>(null),
    [loadingTracks, setLoadingTracks] = useState(true);
  const [player, setPlayer] = useState<PlayerState>(initial);
  const playbackHistory = useRef<Remix[]>([]);
  const advancePlayback = useRef<(offset: number) => void>(() => {});
  const { notify } = useNotifications();
  const audio = useRef<HTMLAudioElement | null>(null),
    audioRequest = useRef(0),
    bufferingTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    limit = useRef<number | undefined>(undefined),
    playerRef = useRef(initial),
    preMute = useRef(0.8);
  const authRef = useRef<User | null>(null),
    refreshing = useRef<Promise<void> | null>(null);
  authRef.current = user;
  useEffect(
    () =>
      watchSession((updated) => {
        if (authRef.current?.sessionId !== updated.sessionId) return;
        authRef.current = updated;
        saveSession(updated);
        setUser(updated);
      }),
    [],
  );
  playerRef.current = player;
  useEffect(() => {
    try {
      const t = localStorage.getItem('red-club-theme');
      const v = t === 'light' ? 'light' : 'dark';
      setTheme(v);
      document.documentElement.dataset.theme = v;
      const saved = loadSession();
      if (saved) setUser(saved);
      else clearStoredSession();
    } catch {}
    setReady(true);
  }, []);
  const [profileState, setProfileState] = useState<{
    session: string;
    data: UserProfile | null;
    loading: boolean;
    error: string;
    unauthorized: boolean;
  } | null>(null);
  const profileRequest = useRef(0);
  const profileToken = user?.token;
  const profileSession = user?.sessionId || profileToken;
  const reloadProfile = useCallback(async () => {
    if (!profileToken || !profileSession) return;
    const request = ++profileRequest.current;
    setProfileState((previous) => ({
      session: profileSession,
      data: previous?.session === profileSession ? previous.data : null,
      loading: true,
      error: '',
      unauthorized: false,
    }));
    try {
      const data = await getProfile(profileToken);
      if (request !== profileRequest.current || authRef.current?.token !== profileToken) return;
      setProfileState({
        session: profileSession,
        data,
        loading: false,
        error: '',
        unauthorized: false,
      });
    } catch (error) {
      if (request !== profileRequest.current || authRef.current?.token !== profileToken) return;
      const unauthorized = error instanceof ProfileApiError && error.status === 401;
      setProfileState((previous) => ({
        session: profileSession,
        data: unauthorized ? null : previous?.session === profileSession ? previous.data : null,
        loading: false,
        error: error instanceof Error ? error.message : 'دریافت پروفایل انجام نشد.',
        unauthorized,
      }));
      throw error;
    }
  }, [profileToken, profileSession]);
  const invalidateProfileRequest = useCallback(() => {
    profileRequest.current++;
  }, []);
  useEffect(() => {
    if (ready && profileToken) void reloadProfile().catch(() => {});
    else setProfileState(null);
    return invalidateProfileRequest;
  }, [ready, profileToken, reloadProfile, invalidateProfileRequest]);
  const currentProfile = profileState?.session === profileSession ? profileState : null;
  const profile = currentProfile?.data || null;
  const profileLoading = Boolean(user && (!currentProfile || currentProfile.loading));
  const profileError = currentProfile?.error || '';
  const profileUnauthorized = currentProfile?.unauthorized || false;
  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('red-club-theme', next);
    } catch {}
  };
  const [popularError, setPopularError] = useState<string | null>(null);
  const [premiumError, setPremiumError] = useState<string | null>(null);
  const [favoritesError, setFavoritesError] = useState<string | null>(null);
  const [loadingFavorites, setLoadingFavorites] = useState(false);
  const [favoritePending, setFavoritePending] = useState<number[]>([]);
  const pendingFavorites = useRef(new Set<number>());
  const favoriteOverridesRef = useRef(new Map<number, boolean>());
  const favoriteOverrideTracks = useRef(new Map<number, Remix>());
  const favoriteOwner = useRef<string | undefined>(undefined);
  const [musicRevision, setMusicRevision] = useState(0);
  const [favoritesRevision, setFavoritesRevision] = useState(0);
  const token = user?.token;
  const refreshTracks = useCallback(() => setMusicRevision((value) => value + 1), []);
  const refreshFavorites = useCallback(() => setFavoritesRevision((value) => value + 1), []);
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    setLoadingTracks(true);
    setTracksError(null);
    setPopularError(null);
    setPremiumError(null);
    Promise.allSettled([
      getMusicSection('latest', 8, token, controller.signal),
      getMusicSection('popular', 6, token, controller.signal),
      getPremium(1, token, controller.signal),
    ]).then(([latest, popular, premium]) => {
      if (controller.signal.aborted) return;
      setTracks(latest.status === 'fulfilled' ? latest.value : []);
      setPopularTracks(popular.status === 'fulfilled' ? popular.value : []);
      setPremiums(premium.status === 'fulfilled' ? premium.value.items : []);
      if (latest.status === 'rejected') setTracksError(latest.reason.message);
      if (popular.status === 'rejected') setPopularError(popular.reason.message);
      if (premium.status === 'rejected') setPremiumError(premium.reason.message);
      setLoadingTracks(false);
    });
    return () => controller.abort();
  }, [ready, token, musicRevision]);
  useEffect(() => {
    const controller = new AbortController();
    if (favoriteOwner.current !== token) {
      favoriteOwner.current = token;
      favoriteOverridesRef.current.clear();
      favoriteOverrideTracks.current.clear();
      setFavoriteOverrides({});
    }
    setFavorites([]);
    setFavoriteTracks([]);
    setFavoritesError(null);
    if (!ready || !token) {
      setLoadingFavorites(false);
      return;
    }
    setLoadingFavorites(true);
    getFavorites(token, controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        const byId = new Map(items.map((item) => [item.id, item]));
        favoriteOverridesRef.current.forEach((isFavorite, id) => {
          if (!isFavorite) byId.delete(id);
          else {
            const track = favoriteOverrideTracks.current.get(id);
            if (track) byId.set(id, { ...track, isFavorite: true });
          }
        });
        const next = [...byId.values()];
        setFavoriteTracks(next);
        setFavorites(next.map((item) => item.id));
      })
      .catch((error) => {
        if (!controller.signal.aborted) setFavoritesError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingFavorites(false);
      });
    return () => controller.abort();
  }, [ready, token, favoritesRevision]);
  const basketOwnerKey = musicBasketKey(user);
  useEffect(() => {
    if (!ready) return;
    setBasketReady(false);
    const musicItems = readMusicBasket(basketOwnerKey);
    setBasket(musicItems.length ? { id: 'music-local', items: musicItems } : null);
    setBasketReady(true);
  }, [ready, basketOwnerKey]);
  const completeAuth = (tokens: AuthTokens, identity: string, rememberMe: boolean) => {
    const value = userFromTokens(tokens, identity, rememberMe);
    saveSession(value);
    authRef.current = value;
    setUser(value);
    return value;
  };
  const clearAuth = () => {
    forgetCoordinated(authRef.current?.sessionId);
    authRef.current = null;
    clearStoredSession();
    setUser(null);
    setBasket(null);
    setFavorites([]);
    setFavoriteTracks([]);
    closePlayer();
  };
  const logout = async () => {
    const token = authRef.current?.token;
    const session = authRef.current?.sessionId;
    try {
      if (token) await revokeSession(token);
    } catch {
      notify('خروج از سرور تأیید نشد؛ نشست این مرورگر پاک شد.', { variant: 'warning' });
    } finally {
      clearAuth();
      await syncMediaSession(undefined, session).catch(() => {});
      window.location.assign('/');
    }
  };
  const logoutAll = async () => {
    const token = authRef.current?.token;
    const session = authRef.current?.sessionId;
    if (!token) throw Error('ابتدا وارد شوید.');
    await revokeAllSessions(token);
    clearAuth();
    await syncMediaSession(undefined, session).catch(() => {});
    window.location.assign('/');
  };
  const renew = useCallback(async () => {
    if (refreshing.current) return refreshing.current;
    const current = authRef.current;
    if (!current?.refreshToken) return;
    if (
      current.refreshTokenExpiresAtUtc &&
      Date.parse(current.refreshTokenExpiresAtUtc) <= Date.now()
    )
      throw Object.assign(new Error('Refresh token expired'), { status: 401 });
    const promise = (async () => {
      const updated = await renewCoordinated(current);
      if (authRef.current?.sessionId !== current.sessionId) return;
      if (authRef.current?.token === updated.token) return;
      authRef.current = updated;
      saveSession(updated);
      setUser(updated);
    })();
    refreshing.current = promise;
    try {
      await promise;
    } finally {
      refreshing.current = null;
    }
  }, []);
  useEffect(() => {
    if (!ready || !user?.refreshToken || !user.accessTokenExpiresAtUtc) return;
    const check = () => {
      if (Date.parse(authRef.current?.accessTokenExpiresAtUtc || '') > Date.now() + 60_000) return;
      void renew().catch((error: unknown) => {
        if (authRef.current?.sessionId !== user.sessionId) return;
        if (
          error &&
          typeof error === 'object' &&
          'status' in error &&
          (error.status === 401 || error.status === 403)
        ) {
          clearStoredSession();
          authRef.current = null;
          setUser(null);
          notify('نشست شما منقضی شد. دوباره وارد شوید.', { variant: 'warning' });
        }
      });
    };
    const delay = Math.max(0, Date.parse(user.accessTokenExpiresAtUtc) - Date.now() - 60_000);
    const timer = setTimeout(check, Math.min(Number.isFinite(delay) ? delay : 0, 2_147_000_000));
    const interval = setInterval(check, 15000);
    window.addEventListener('focus', check);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener('focus', check);
    };
  }, [ready, user, renew, notify]);
  const addToBasket = async (track: Remix) => {
    if (!user) {
      notify('برای افزودن موسیقی، وارد حساب شوید.', {
        variant: 'warning',
      });
      return;
    }
    if (!track.isPremium) {
      notify('فقط ریمیکس‌های ویژه از این مسیر قابل خرید هستند.', { variant: 'warning' });
      return;
    }
    const item: BasketItem = {
      id: track.id,
      product: track.title,
      type: 'Premium Remix',
      brand: 'Dj Puni',
      quantity: 1,
      price: track.price || 0,
      disCount: 0,
      pictureUrl: assetUrl(track.coverUrl),
    };
    const value = basket || { id: 'music-local', items: [] };
    if (value.items.some((x) => x.id === track.id)) {
      notify('این مورد قبلاً در سبد خرید قرار گرفته است.', { variant: 'warning' });
      return;
    }
    const optimistic = { ...value, items: [...value.items, item] };
    const key = musicBasketKey(user);
    const musicItems = [...readMusicBasket(key), item];
    try {
      localStorage.setItem(key, JSON.stringify(musicItems));
    } catch {
      notify('ذخیره انتخاب خرید انجام نشد. دوباره تلاش کنید.', { variant: 'error' });
      throw new Error('ذخیره انتخاب خرید انجام نشد.');
    }
    setBasket(optimistic);
    notify('موسیقی به انتخاب‌های خرید اضافه شد.', { variant: 'success' });
  };
  const removeBasketItem = (id: number) => {
    const key = musicBasketKey(user);
    const musicItems = readMusicBasket(key).filter((item) => item.id !== id);
    try {
      if (musicItems.length) localStorage.setItem(key, JSON.stringify(musicItems));
      else localStorage.removeItem(key);
    } catch {
      notify('حذف از انتخاب‌های خرید ذخیره نشد. دوباره تلاش کنید.', { variant: 'error' });
      return false;
    }
    setBasket((current) => {
      if (!current) return null;
      const items = current.items.filter((item) => item.id !== id);
      return items.length ? { ...current, items } : null;
    });
    return true;
  };
  const clearPaidOrder = useCallback(async (orderId: number) => {
    const owner = authRef.current;
    if (!owner) return;
    const key = musicBasketKey(owner);
    // Authenticate the order owner and read the paid items from the server.
    const order = await getOrder(owner.token, orderId);
    if (!authRef.current || musicBasketKey(authRef.current) !== key) return;
    if (
      !['1', 'purchase'].includes(String(order.type).toLowerCase()) ||
      !['2', 'paid'].includes(String(order.status).toLowerCase())
    )
      return;
    const ids = order.details?.map((item) => item.productId);
    if (!ids?.length || ids.some((id) => !Number.isSafeInteger(id) || id < 1))
      throw new Error('آیتم‌های سفارش پرداخت‌شده دریافت نشد.');
    const paidIds = new Set(ids);
    const remaining = readMusicBasket(key).filter((item) => !paidIds.has(item.id));
    if (remaining.length) localStorage.setItem(key, JSON.stringify(remaining));
    else localStorage.removeItem(key);
    setBasket((current) => {
      if (!current) return null;
      const items = current.items.filter(
        (item) => item.type !== 'Premium Remix' || !paidIds.has(item.id),
      );
      return items.length ? { ...current, items } : null;
    });
  }, []);
  const toggleFavorite = async (track: Remix) => {
    if (!user) {
      notify('برای مدیریت علاقه‌مندی‌ها وارد شوید.', { variant: 'warning' });
      return;
    }
    if (
      (track.source !== 'music-v1' && !(track.source === 'premium-v1' && track.isPay)) ||
      track.id <= 0 ||
      pendingFavorites.current.has(track.id)
    )
      return;
    const accountToken = user.token;
    const had = favoriteOverridesRef.current.has(track.id)
      ? favoriteOverridesRef.current.get(track.id)!
      : loadingFavorites || favoritesError
        ? Boolean(track.isFavorite)
        : favorites.includes(track.id);
    const nextFavorite = !had;
    favoriteOverridesRef.current.set(track.id, nextFavorite);
    if (nextFavorite) favoriteOverrideTracks.current.set(track.id, track);
    else favoriteOverrideTracks.current.delete(track.id);
    setFavoriteOverrides((overrides) => ({ ...overrides, [track.id]: nextFavorite }));
    pendingFavorites.current.add(track.id);
    setFavoritePending([...pendingFavorites.current]);
    setFavorites((ids) =>
      had ? ids.filter((id) => id !== track.id) : [...new Set([...ids, track.id])],
    );
    setFavoriteTracks((items) =>
      had
        ? items.filter((item) => item.id !== track.id)
        : [...items.filter((item) => item.id !== track.id), { ...track, isFavorite: true }],
    );
    try {
      await setMusicFavorite(track.id, !had, accountToken);
      if (authRef.current?.token !== accountToken) return;
      if (favoritesError) refreshFavorites();
    } catch (error) {
      if (authRef.current?.token !== accountToken) return;
      favoriteOverridesRef.current.set(track.id, had);
      if (had) favoriteOverrideTracks.current.set(track.id, track);
      else favoriteOverrideTracks.current.delete(track.id);
      setFavoriteOverrides((overrides) => ({ ...overrides, [track.id]: had }));
      setFavorites((ids) =>
        had ? [...new Set([...ids, track.id])] : ids.filter((id) => id !== track.id),
      );
      setFavoriteTracks((items) =>
        had
          ? [...items.filter((item) => item.id !== track.id), { ...track, isFavorite: true }]
          : items.filter((item) => item.id !== track.id),
      );
      notify(error instanceof Error ? error.message : 'ذخیره علاقه‌مندی انجام نشد.', {
        variant: 'error',
      });
    } finally {
      pendingFavorites.current.delete(track.id);
      setFavoritePending([...pendingFavorites.current]);
    }
  };
  const clearBufferingTimer = useCallback(() => {
    if (bufferingTimer.current) clearTimeout(bufferingTimer.current);
    bufferingTimer.current = null;
  }, []);
  const release = useCallback(() => {
    clearBufferingTimer();
    audioRequest.current++;
    const a = audio.current;
    if (a) {
      audio.current = null;
      a.onloadedmetadata = null;
      a.ontimeupdate = null;
      a.onplaying = null;
      a.onwaiting = null;
      a.onstalled = null;
      a.onpause = null;
      a.onended = null;
      a.onerror = null;
      a.pause();
      a.removeAttribute('src');
      a.load();
    }
  }, [clearBufferingTimer]);
  const closePlayer = () => {
    playbackHistory.current = [];
    release();
    setPlayer((p) => ({ ...initial, volume: p.volume }));
  };
  const mediaOwner = user?.sessionId || user?.token;
  const previousMediaOwner = useRef(mediaOwner);
  const previousMediaSession = useRef(user?.sessionId);
  useEffect(() => {
    if (!ready) return;
    if (previousMediaOwner.current !== mediaOwner) {
      playbackHistory.current = [];
      void syncMediaSession(undefined, previousMediaSession.current).catch(() => {});
      release();
      setPlayer((p) => ({ ...initial, volume: p.volume }));
      previousMediaOwner.current = mediaOwner;
    }
    previousMediaSession.current = user?.sessionId;
    void syncMediaSession(token, user?.sessionId).catch(() => {});
  }, [ready, token, mediaOwner, user?.sessionId, release]);
  const prepareMediaSession = useCallback(async () => {
    const current = authRef.current;
    if (
      current?.accessTokenExpiresAtUtc &&
      Date.parse(current.accessTokenExpiresAtUtc) <= Date.now() + 60000
    )
      await renew();
    const identity = authRef.current;
    await syncMediaSession(identity?.token, identity?.sessionId);
    return identity?.sessionId;
  }, [renew]);
  const startAudio = useCallback(
    async (track: Remix, playlist: Remix[], recordHistory = true) => {
      let url = track.source && track.id > 0 ? musicMediaUrl(track.id) : track.previewUrl;
      if (!url) {
        notify('فایل صوتی این آهنگ در دسترس نیست.', { variant: 'error' });
        return;
      }
      const previous = playerRef.current.track;
      if (recordHistory && previous && musicKey(previous) !== musicKey(track)) {
        playbackHistory.current = [...playbackHistory.current.slice(-99), previous];
      }
      release();
      const request = audioRequest.current;
      setPlayer((p) => ({
        ...p,
        track,
        playlist,
        isPlaying: false,
        isLoading: true,
        currentTime: 0,
        duration: 0,
      }));
      try {
        const isLocalDemo =
          process.env.NEXT_PUBLIC_ENABLE_DEMO_DATA === 'true' &&
          !track.source && /^\/assets\/demo-audio\/sample-[12]\.wav$/.test(url);
        if (!isLocalDemo) {
          const session = await prepareMediaSession();
          if (track.source && track.id > 0) url = musicMediaUrl(track.id, 'file', session);
        }
      } catch (error) {
        if (request === audioRequest.current) {
          setPlayer((p) => ({ ...p, isLoading: false }));
          notify(error instanceof Error ? error.message : 'دسترسی به فایل آهنگ انجام نشد.', {
            variant: 'error',
          });
        }
        return;
      }
      if (request !== audioRequest.current) return;
      const a = new Audio(url);
      audio.current = a;
      a.preload = 'metadata';
      a.volume = playerRef.current.volume;
      // The v1 backend supplies the demo or original file; do not invent a 60-second contract.
      limit.current = undefined;
      setPlayer((p) => ({
        ...p,
        track,
        playlist,
        isPlaying: false,
        isLoading: true,
        currentTime: 0,
        duration: limit.current || 0,
      }));
      a.onloadedmetadata = () =>
        setPlayer((p) => ({
          ...p,
          duration: Math.min(
            Number.isFinite(a.duration) ? a.duration : 0,
            limit.current ?? Infinity,
          ),
        }));
      a.ontimeupdate = () => {
        if (limit.current !== undefined && a.currentTime >= limit.current) {
          a.pause();
          a.currentTime = limit.current;
          setPlayer((p) => ({ ...p, currentTime: limit.current!, isPlaying: false }));
          return;
        }
        setPlayer((p) => ({ ...p, currentTime: a.currentTime }));
      };
      let counted = false;
      a.onplaying = () => {
        clearBufferingTimer();
        setPlayer((p) => ({ ...p, isPlaying: true, isLoading: false }));
        if (!counted && track.source === 'music-v1' && track.id > 0) {
          counted = true;
          void countMusicPlay(track.id).catch((error) =>
            notify(error instanceof Error ? error.message : 'ثبت پخش انجام نشد.', {
              variant: 'error',
            }),
          );
        }
      };
      a.onwaiting = a.onstalled = () => {
        if (
          audio.current !== a ||
          a.paused ||
          playerRef.current.isLoading ||
          bufferingTimer.current
        )
          return;
        bufferingTimer.current = setTimeout(() => {
          bufferingTimer.current = null;
          if (audio.current === a && !a.paused) setPlayer((p) => ({ ...p, isLoading: true }));
        }, BUFFERING_INDICATOR_DELAY_MS);
      };
      a.onpause = () => {
        clearBufferingTimer();
        setPlayer((p) => ({ ...p, isPlaying: false, isLoading: false }));
      };
      a.onended = () => {
        if (audio.current !== a) return;
        clearBufferingTimer();
        setPlayer((p) => ({ ...p, isPlaying: false, isLoading: false }));
        if (playerRef.current.repeatMode === 'one') {
          a.currentTime = 0;
          setPlayer((p) => ({ ...p, isLoading: true }));
          void a.play().catch(() => {
            if (audio.current === a) {
              clearBufferingTimer();
              setPlayer((p) => ({ ...p, isLoading: false }));
              notify('پخش مجدد انجام نشد.', { variant: 'warning' });
            }
          });
        } else advancePlayback.current(1);
      };
      a.onerror = () => {
        clearBufferingTimer();
        setPlayer((p) => ({ ...p, isPlaying: false, isLoading: false }));
        notify('فایل صوتی در دسترس نیست.', { variant: 'error' });
      };
      a.play().catch(() => {
        if (audio.current !== a) return;
        clearBufferingTimer();
        setPlayer((p) => ({ ...p, isPlaying: false, isLoading: false }));
        notify('پخش خودکار ممکن نشد. برای پخش دوباره لمس کنید.', { variant: 'warning' });
      });
    },
    [clearBufferingTimer, notify, prepareMediaSession, release],
  );
  const togglePlay = (track: Remix, playlist: Remix[] = [track]) => {
    const current = playerRef.current;
    if (current.track && musicKey(current.track) === musicKey(track) && current.isLoading) {
      release();
      setPlayer((p) => ({ ...p, isPlaying: false, isLoading: false }));
      return;
    }
    if (current.track && musicKey(current.track) === musicKey(track) && audio.current) {
      if (audio.current.paused) {
        if (current.duration && audio.current.currentTime >= current.duration)
          audio.current.currentTime = 0;
        const a = audio.current;
        a.play().catch(() => {
          if (audio.current !== a) return;
          setPlayer((p) => ({ ...p, isPlaying: false, isLoading: false }));
          notify('پخش انجام نشد.', { variant: 'error' });
        });
      } else audio.current.pause();
      return;
    }
    startAudio(track, playlist.some((v) => musicKey(v) === musicKey(track)) ? playlist : [track]);
  };
  const previousMusicRevision = useRef(musicRevision);
  useEffect(() => {
    if (previousMusicRevision.current === musicRevision) return;
    previousMusicRevision.current = musicRevision;
    const current = playerRef.current;
    if (!current.track?.isPremium) return;
    // A confirmed payment refreshes the catalog. Reopen the API stream so an
    // already loaded demo cannot survive the change in server-side access.
    if (current.isPlaying) void startAudio(current.track, current.playlist);
    else {
      release();
      setPlayer((p) => ({ ...p, isPlaying: false, isLoading: false, currentTime: 0, duration: 0 }));
    }
  }, [musicRevision, startAudio, release]);
  const seek = (n: number) => {
    if (audio.current) {
      audio.current.currentTime = Math.min(Math.max(0, n), playerRef.current.duration || 0);
    }
  };
  const volume = (n: number) => {
    const v = Math.min(1, Math.max(0, n));
    if (v) preMute.current = v;
    if (audio.current) audio.current.volume = v;
    setPlayer((p) => ({ ...p, volume: v }));
  };
  const adjacent = (offset: number) => {
    const { playlist, track, shuffle, repeatMode } = playerRef.current;
    if (shuffle && offset < 0) {
      let previous = playbackHistory.current.pop();
      while (previous && !playlist.some((item) => musicKey(item) === musicKey(previous!))) {
        previous = playbackHistory.current.pop();
      }
      if (previous) {
        void startAudio(previous, playlist, false);
        return;
      }
    }
    const i = playlist.findIndex((x) => track && musicKey(x) === musicKey(track));
    const nextIndex = nextPlaylistIndex(playlist.length, i, offset, shuffle, repeatMode);
    const next = nextIndex === null ? undefined : playlist[nextIndex];
    if (next) startAudio(next, playlist);
  };
  advancePlayback.current = adjacent;
  const toggleShuffle = () => {
    const next = { ...playerRef.current, shuffle: !playerRef.current.shuffle };
    playerRef.current = next;
    setPlayer(next);
    playbackHistory.current = [];
  };
  const cycleRepeat = () => {
    const current = playerRef.current;
    const repeatMode =
      current.repeatMode === 'off' ? 'all' : current.repeatMode === 'all' ? 'one' : 'off';
    const next: PlayerState = { ...current, repeatMode };
    playerRef.current = next;
    setPlayer(next);
  };
  const download = async (track: Remix) => {
    if (!track.source || track.id <= 0) {
      notify('دانلود نسخهٔ اصلی این آهنگ در حال حاضر در دسترس نیست.', { variant: 'warning' });
      return;
    }
    if (track.isPremium && !authRef.current) {
      notify('برای دریافت فایل اصلی وارد حساب خود شوید.', { variant: 'warning' });
      return;
    }
    const owner = authRef.current?.sessionId || authRef.current?.token;
    try {
      const session = await prepareMediaSession();
      const url = musicMediaUrl(track.id, track.isPremium ? 'original' : 'file', session);
      await checkMediaAccess(url, AbortSignal.timeout(20000));
      if (owner !== (authRef.current?.sessionId || authRef.current?.token)) return;
      const link = document.createElement('a');
      link.href = url + (url.includes('?') ? '&' : '?') + 'download=1';
      link.download = track.title;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'دریافت فایل آهنگ انجام نشد.', {
        variant: 'error',
      });
    }
  };
  useEffect(
    () => () => {
      release();
    },
    [release],
  );
  const value: AppContext = {
    ready,
    theme,
    toggleTheme,
    user,
    profile,
    profileLoading,
    profileError,
    profileUnauthorized,
    reloadProfile,
    completeAuth,
    logout,
    logoutAll,
    tracks,
    popularTracks,
    popularError,
    premiumError,
    favoritesError,
    loadingFavorites,
    favoritePending,
    favoriteOverrides,
    refreshFavorites,
    premiums,
    loadingTracks,
    tracksError,
    refreshTracks,
    basket,
    basketReady,
    addToBasket,
    removeBasketItem,
    clearPaidOrder,
    favorites,
    favoriteTracks,
    toggleFavorite,
    player,
    togglePlay,
    seek,
    volume,
    playerPrevious: () => adjacent(-1),
    playerNext: () => adjacent(1),
    toggleShuffle,
    cycleRepeat,
    closePlayer,
    notify,
    download,
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}
