'use client';
import { useEffect, useState } from 'react';
import { getMusic } from './music';

export const platformStats = [
  ['remixes', 'ریمیکس‌ها', 'compact-disc'],
  ['downloads', 'دانلودها', 'download'],
  ['listeners', 'شنونده‌ها', 'headphones'],
  ['yearsActive', 'سال فعالیت', 'calendar'],
] as const;

export function usePlatformStats(): [number | null, number, number, number] {
  const [musicTotal, setMusicTotal] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    getMusic(1, '', undefined, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setMusicTotal(result.paging.totalItem);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  // Preserve the existing About page figures; only the catalog total has an API source.
  return [musicTotal, 18500, 12600, 4];
}
