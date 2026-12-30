import { getMusic } from './music';
import type { Remix } from './types';
export async function getCheckoutMusic(ids: number[], token: string, signal?: AbortSignal) {
  const missing = new Set(ids);
  const found = new Map<number, Remix>();
  let page = 1;
  while (missing.size) {
    const result = await getMusic(page, '', token, signal);
    for (const track of result.items)
      if (missing.has(track.id)) {
        found.set(track.id, track);
        missing.delete(track.id);
      }
    if (page >= result.paging.totalPage) break;
    page++;
  }
  return ids.map(
    (id) =>
      found.get(id) ||
      ({
        id,
        title: 'موسیقی شماره ' + id,
        artist: '',
        coverUrl: '/assets/dj-puni-favicon.svg',
        coverPosition: 'center',
        previewUrl: '',
        isPremium: true,
      } as Remix),
  );
}
