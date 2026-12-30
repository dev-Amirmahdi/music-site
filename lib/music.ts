import { LATEST_REMIXES_MOCK, POPULAR_REMIXES_MOCK, PREMIUM_REMIXES_MOCK } from './remix-mock';
import { ApiError, assetUrl, formatTime } from './api';
import type { Remix } from './types';
import { musicMediaUrl } from './media';

export type PublicMusicDto = {
  id: number;
  title: string | null;
  artist: string | null;
  imageUrl: string | null;
  musicUrl: string | null;
  duration: string;
  isPremium: boolean;
  isFavorite: boolean;
  isPay?: boolean;
  price: number;
};
// Swagger publishes an optional ID; only a valid returned ID may enable purchasing.
export type PremiumMusicDto = Pick<
  PublicMusicDto,
  'title' | 'artist' | 'imageUrl' | 'musicUrl' | 'price'
> & { id?: number; isPay?: boolean };
export type Paging = { currentPage: number; take: number; totalPage: number; totalItem: number };
function validatePaging(paging: Paging) {
  if (
    !paging ||
    !Number.isSafeInteger(paging.currentPage) ||
    paging.currentPage < 1 ||
    !Number.isSafeInteger(paging.totalPage) ||
    paging.totalPage < 0 ||
    !Number.isSafeInteger(paging.totalItem) ||
    paging.totalItem < 0
  ) {
    throw new ApiError(502, 'اطلاعات صفحه‌بندی موسیقی معتبر نیست.');
  }
}
export type MusicPage = { items: Remix[]; paging: Paging };
type Envelope<T> = {
  isSuccess: boolean;
  value: T | null;
  message?: string;
  errors?: string[] | Record<string, string[]>;
  title?: string;
};

export async function musicRequest<T>(
  path: string,
  token?: string,
  signal?: AbortSignal,
  method = 'GET',
  requireValue = true,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch('/api/backend/' + path, {
      method,
      signal,
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, 'ارتباط با سرور موسیقی برقرار نشد. دوباره تلاش کنید.');
  }
  const result = (await response.json().catch(() => null)) as Envelope<T> | null;
  if (!response.ok || !result?.isSuccess) {
    const errors = result?.errors;
    const detail = (Array.isArray(errors) ? errors : errors ? Object.values(errors).flat() : [])
      .filter(Boolean)
      .join(' ');
    throw new ApiError(
      response.status,
      detail || result?.message || result?.title || 'دریافت اطلاعات موسیقی انجام نشد.',
    );
  }
  if (requireValue && result.value == null) throw new ApiError(502, 'پاسخ سرور موسیقی کامل نیست.');
  return result.value as T;
}
export function musicKey(track: Remix) {
  return track.clientKey || String(track.id);
}
function durationLabel(value?: string) {
  if (!value) return undefined;
  const match = /^(?:(\d+)\.)?(\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(value);
  return match
    ? formatTime(
        Number(match[1] || 0) * 86400 +
          Number(match[2]) * 3600 +
          Number(match[3]) * 60 +
          Number(match[4]),
      )
    : undefined;
}
export function mapMusic(dto: PublicMusicDto): Remix {
  if (!Number.isSafeInteger(dto.id) || dto.id <= 0)
    throw new ApiError(502, 'شناسهٔ موسیقی در پاسخ سرور معتبر نیست.');
  return {
    id: dto.id,
    title: dto.title || 'بدون عنوان',
    artist: dto.artist || '',
    coverUrl: assetUrl(dto.imageUrl || '/assets/dj-puni-favicon.svg'),
    coverPosition: 'center',
    previewUrl: musicMediaUrl(dto.id),
    duration: durationLabel(dto.duration),
    isPremium: dto.isPremium,
    isFavorite: dto.isFavorite,
    isPay: dto.isPay,
    price: dto.price,
    source: 'music-v1',
  };
}
export function mapPremium(dto: PremiumMusicDto, position: string): Remix {
  if (dto.id !== undefined && (!Number.isSafeInteger(dto.id) || dto.id <= 0))
    throw new ApiError(502, 'شناسهٔ موسیقی ویژه در پاسخ سرور معتبر نیست.');
  return {
    id: dto.id ?? 0,
    clientKey: 'premium:' + position,
    source: 'premium-v1',
    title: dto.title || 'بدون عنوان',
    artist: dto.artist || '',
    coverUrl: assetUrl(dto.imageUrl || '/assets/dj-puni-favicon.svg'),
    coverPosition: 'center',
    previewUrl: dto.id ? musicMediaUrl(dto.id) : assetUrl(dto.musicUrl || ''),
    isPremium: true,
    price: dto.price,
    isPay: dto.isPay,
  };
}
const demoCatalog = process.env.NEXT_PUBLIC_ENABLE_DEMO_DATA === 'true';
function demoPage(items: readonly Remix[], page: number, take: number, search = ''): MusicPage {
  const term = search.trim().toLocaleLowerCase('fa');
  const matches = items.filter(item => `${item.title} ${item.artist}`.toLocaleLowerCase('fa').includes(term));
  return {
    items: matches.slice((page - 1) * take, page * take),
    paging: { currentPage: page, take, totalPage: Math.ceil(matches.length / take), totalItem: matches.length },
  };
}

export async function getMusic(
  page = 1,
  search = '',
  token?: string,
  signal?: AbortSignal,
  take = 12,
): Promise<MusicPage> {
  if (demoCatalog) return demoPage(LATEST_REMIXES_MOCK, page, take, search);
  const query = new URLSearchParams({ Page: String(page), Take: String(take) });
  if (search.trim()) query.set('Search', search.trim());
  const data = await musicRequest<{ items: PublicMusicDto[] | null; paging: Paging }>(
    'Music?' + query,
    token,
    signal,
  );
  validatePaging(data.paging);
  if (data.items != null && !Array.isArray(data.items))
    throw new ApiError(502, 'ساختار فهرست موسیقی معتبر نیست.');
  return { items: (data.items || []).map(mapMusic), paging: data.paging };
}
export async function getMusicSection(
  section: 'latest' | 'popular' | 'mini-podcast',
  take: number,
  token?: string,
  signal?: AbortSignal,
) {
  if (demoCatalog) return (section === 'popular' ? POPULAR_REMIXES_MOCK : section === 'latest' ? LATEST_REMIXES_MOCK : []).slice(0, take);
  const items = await musicRequest<PublicMusicDto[]>(
    'Music/' + section + '?Take=' + take,
    token,
    signal,
  );
  if (!Array.isArray(items)) throw new ApiError(502, 'ساختار فهرست موسیقی معتبر نیست.');
  return items.map(mapMusic);
}
export type ArchiveFilter = 'all' | 'latest' | 'popular' | 'exclusive';
export async function getPremiumHighlights(token?: string, signal?: AbortSignal): Promise<Remix[]> {
  const catalog = await getMusic(1, '', token, signal);
  if (!catalog.paging.totalItem) return [];
  const latest = await getMusicSection('latest', catalog.paging.totalItem, token, signal);
  return latest.filter((item) => item.isPremium);
}
export function parseArchiveFilter(value: string | null): ArchiveFilter {
  return value === 'latest' || value === 'popular' || value === 'exclusive' ? value : 'all';
}
export async function getArchiveMusic(
  page: number,
  search: string,
  filter: ArchiveFilter,
  token?: string,
  signal?: AbortSignal,
  take = 10,
): Promise<MusicPage> {
  if (demoCatalog) return demoPage(filter === 'popular' ? POPULAR_REMIXES_MOCK : filter === 'exclusive' ? PREMIUM_REMIXES_MOCK : LATEST_REMIXES_MOCK, page, take, search);
  if (filter === 'all') return getMusic(page, search, token, signal, take);
  const catalog = await getMusic(1, '', token, signal);
  let items: Remix[];
  if (filter === 'exclusive') {
    // Public catalog records retain favorite state, duration and protected media IDs.
    items = [...catalog.items];
    for (let next = 2; next <= catalog.paging.totalPage; next++) {
      const batch = await getMusic(next, '', token, signal);
      if (!batch.items.length)
        throw new ApiError(502, 'صفحه‌بندی موسیقی ناقص است. دوباره تلاش کنید.');
      items.push(...batch.items);
    }
    items = items.filter((item) => item.isPremium);
  } else {
    // Ranking endpoints support Take, but no Page or Search. Fetch their full
    // ranking before searching/paging so filters never apply to just one page.
    items = catalog.paging.totalItem
      ? await getMusicSection(filter, catalog.paging.totalItem, token, signal)
      : [];
  }
  const normalize = (value: string) =>
    value.normalize('NFKC').replace(/ي/g, 'ی').replace(/ك/g, 'ک').toLocaleLowerCase('fa').trim();
  const term = normalize(search);
  if (term)
    items = items.filter((item) => normalize(`${item.title} ${item.artist}`).includes(term));
  return {
    items: items.slice((page - 1) * take, page * take),
    paging: {
      currentPage: page,
      take,
      totalPage: Math.ceil(items.length / take),
      totalItem: items.length,
    },
  };
}
export async function getPremium(
  page = 1,
  token?: string,
  signal?: AbortSignal,
): Promise<MusicPage> {
  if (demoCatalog) return demoPage(PREMIUM_REMIXES_MOCK, page, 12);
  const data = await musicRequest<{ items: PremiumMusicDto[] | null; paging: Paging }>(
    `Music/premium?Page=${page}&Take=12`,
    token,
    signal,
  );
  validatePaging(data.paging);
  if (data.items != null && !Array.isArray(data.items))
    throw new ApiError(502, 'ساختار فهرست ویژه معتبر نیست.');
  return {
    items: (data.items || []).map((item, i) =>
      mapPremium(item, `${page}:${i}:${item.musicUrl || item.title || ''}`),
    ),
    paging: data.paging,
  };
}
export async function getFavorites(token: string, signal?: AbortSignal) {
  const favorites: Remix[] = [];
  // No favorite-list endpoint exists: inspect isFavorite across all public catalog pages.
  let page = 1;
  while (true) {
    const result = await getMusic(page, '', token, signal);
    favorites.push(...result.items.filter((item) => item.isFavorite));
    if (page >= result.paging.totalPage) break;
    if (!result.items.length)
      throw new ApiError(502, 'صفحه‌بندی موسیقی ناقص است. دوباره تلاش کنید.');
    page++;
  }
  return favorites;
}
export const setMusicFavorite = (id: number, favorite: boolean, token: string) =>
  musicRequest<void>(`Music/${id}/favorite`, token, undefined, favorite ? 'POST' : 'DELETE', false);
export const countMusicPlay = (id: number) =>
  musicRequest<void>(`Music/${id}/play-count`, undefined, undefined, 'POST', false);
