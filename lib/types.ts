export interface Remix {
  id: number;
  clientKey?: string;
  source?: 'music-v1' | 'premium-v1';
  isFavorite?: boolean;
  isPay?: boolean;
  title: string;
  artist: string;
  coverUrl: string;
  coverPosition: string;
  previewUrl: string;
  duration?: string;
  genre?: string;
  bpm?: number;
  plays?: number;
  featured?: boolean;
  isPremium: boolean;
  price?: number;
  previewDurationSeconds?: number;
  download128Url?: string;
  download320Url?: string;
}
export type DownloadableRemix = Remix & {
  isPremium: false;
  download128Url: string;
  download320Url: string;
};
export type PremiumTrack = Remix & {
  isPremium: true;
  price: number;
  previewDurationSeconds: number;
};
export interface User {
  sessionId?: string;
  id?: string | number;
  userId?: string | number;
  email?: string;
  userName: string;
  token: string;
  displayName: string;
  refreshToken?: string;
  accessTokenExpiresAtUtc?: string;
  refreshTokenExpiresAtUtc?: string;
  rememberMe?: boolean;
}
export interface BasketItem {
  id: number;
  product: string;
  type: string;
  brand: string;
  quantity: number;
  price: number;
  disCount: number;
  pictureUrl: string;
}
export interface Basket {
  id: string;
  items: BasketItem[];
}
export interface PlayerState {
  shuffle: boolean;
  repeatMode: import('./playback-order').RepeatMode;
  track: Remix | null;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  playlist: Remix[];
}
