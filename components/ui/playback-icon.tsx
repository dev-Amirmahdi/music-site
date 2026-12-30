'use client';

import type { ReactNode } from 'react';
import { useApp } from '@/components/providers';
import { musicKey } from '@/lib/music';
import type { Remix } from '@/lib/types';
import styles from './playback-icon.module.scss';

export function PlaybackIcon({ track, children }: { track: Remix; children: ReactNode }) {
  const { player } = useApp();
  if (!player.isLoading || !player.track || musicKey(player.track) !== musicKey(track))
    return children;
  return (
    <span className={styles.loading} role="status" aria-label="در حال بارگذاری آهنگ">
      <span aria-hidden="true" className={styles.fallback} />
    </span>
  );
}
