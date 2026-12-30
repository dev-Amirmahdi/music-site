export type PageImages = { home: string; about: string; revision: number };
export const defaultPageImages: PageImages = {
  home: '/assets/img-portal/Cinematic_DJ.png',
  about: '/assets/img-portal/Cinematic Red Neon DJ Portrait.png',
  revision: 0,
};
export function validPageImages(value: unknown): value is PageImages {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  const asset = (item: unknown) => typeof item === 'string' && /^\/api\/site-assets\/[a-f0-9-]+\.png$/.test(item);
  return Object.keys(v).sort().join(',') === 'about,home,revision' &&
    (v.home === defaultPageImages.home || asset(v.home)) &&
    (v.about === defaultPageImages.about || asset(v.about)) &&
    Number.isSafeInteger(v.revision) && (v.revision as number) >= 0;
}
