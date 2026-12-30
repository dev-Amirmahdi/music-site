export type DisplaySettings = { archivePageSize: number; showPremiumHome: boolean; showMiniPodcastMenu: boolean; revision: number };
export const defaultDisplay: DisplaySettings = { archivePageSize: 10, showPremiumHome: true, showMiniPodcastMenu: true, revision: 0 };
export function validDisplay(value: unknown): value is DisplaySettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return Object.keys(v).sort().join(',') === 'archivePageSize,revision,showMiniPodcastMenu,showPremiumHome' &&
    Number.isInteger(v.archivePageSize) && (v.archivePageSize as number) >= 5 && (v.archivePageSize as number) <= 30 &&
    typeof v.showPremiumHome === 'boolean' && typeof v.showMiniPodcastMenu === 'boolean' &&
    Number.isSafeInteger(v.revision) && (v.revision as number) >= 0;
}
