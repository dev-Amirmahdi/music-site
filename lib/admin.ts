import type { User } from './types';
import type { ProfileRole } from './profile';

const ROLE_CLAIMS = [
  'role',
  'roles',
  'http://schemas.microsoft.com/ws/2008/06/identity/claims/role',
  'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/role',
];

// Role decoding selects navigation only; the backend still authorizes every admin request.
function userRoles(user: User): string[] {
  try {
    const encoded = user.token.split('.')[1];
    if (!encoded) return [];
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), (c) =>
      c.charCodeAt(0),
    );
    const claims = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    if (typeof claims.exp === 'number' && claims.exp * 1000 <= Date.now()) return [];
    return ROLE_CLAIMS.flatMap((key) => (Array.isArray(claims[key]) ? claims[key] : [claims[key]]))
      .filter((role): role is string => typeof role === 'string' && Boolean(role.trim()))
      .map((role) => role.trim().toLowerCase());
  } catch {
    return [];
  }
}

export function isAdminUser(user: User): boolean {
  return userRoles(user).includes('admin');
}

export function adminPanelMenuUrl(
  user: User,
  roles: Pick<ProfileRole, 'id'>[] | null | undefined,
  base = process.env.NEXT_PUBLIC_ADMIN_PANEL_URL,
): string | null {
  return roles?.some((role) => role.id === 1) ? buildHandoffUrl(user, base) : null;
}

export function adminHandoffUrl(
  user: User,
  base = process.env.NEXT_PUBLIC_ADMIN_PANEL_URL,
): string | null {
  return isAdminUser(user) ? buildHandoffUrl(user, base) : null;
}

export function trustedAdminUrl(base?: string): URL | null {
  if (!base) return null;
  try {
    const url = new URL(base);
    // Temporary owner-approved HTTP compatibility; remove HTTP after panel migration.
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

function buildHandoffUrl(user: User, base?: string): string | null {
  const url = trustedAdminUrl(base);
  if (!url) return null;
  try {
    url.hash = new URLSearchParams({ access_token: user.token }).toString();
    if (typeof window !== 'undefined' && user.refreshToken && user.sessionId) {
      const params = new URLSearchParams(url.hash.slice(1));
      params.set('session', JSON.stringify(user));
      params.set('auth_origin', window.location.origin);
      url.hash = params.toString();
    }
    return url.href;
  } catch {
    return null;
  }
}
