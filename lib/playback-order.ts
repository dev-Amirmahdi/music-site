export type RepeatMode = 'off' | 'all' | 'one';

export function nextPlaylistIndex(
  length: number,
  current: number,
  offset: number,
  shuffle: boolean,
  repeat: RepeatMode,
  random = Math.random,
): number | null {
  if (!length || current < 0 || current >= length) return null;
  if (shuffle && length > 1) {
    const selected = Math.floor(random() * (length - 1));
    return selected >= current ? selected + 1 : selected;
  }
  const next = current + offset;
  if (next >= 0 && next < length) return next;
  return repeat === 'all' ? ((next % length) + length) % length : null;
}
