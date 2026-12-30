import type { User } from './types';
import { createUuid } from './uuid';

export const AUTH_OTP_LENGTH = 5;
export type AuthRequestOptions = { onMessages?: (messages: string[]) => void };

export function authResponseMessages(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object') return [];
  const response = payload as Record<string, unknown>;
  const messages = new Set<string>();
  const collect = (value: unknown) => {
    if (typeof value === 'string' && value.trim()) messages.add(value.trim());
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === 'object') Object.values(value).forEach(collect);
  };
  for (const key of ['message', 'title', 'detail', 'errors']) collect(response[key]);
  return [...messages];
}

export type OtpChannel = 0 | 1; // 0: email, 1: mobile (confirmed against Auth/login validation)
export type AuthEnvelope<T> = {
  isSuccess: boolean;
  message: string | null;
  errors: string[] | Record<string, string[]> | null;
  value: T | null;
};
export type Verification = { type: OtpChannel; value: string; expiration: string | null };
export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAtUtc: string;
  refreshTokenExpiresAtUtc: string;
};
export type PasswordPolicy = {
  minimumLength: number;
  maximumLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireDigit: boolean;
  requireNonAlphanumeric: boolean;
};
export const fallbackPasswordPolicy: PasswordPolicy = {
  minimumLength: 8,
  maximumLength: 128,
  requireUppercase: true,
  requireLowercase: true,
  requireDigit: true,
  requireNonAlphanumeric: true,
};

export class AuthApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'AuthApiError';
  }
}

async function request<T>(
  path: string,
  body?: unknown,
  accessToken?: string,
  requireValue = true,
  options?: AuthRequestOptions,
): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' });
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  let response: Response;
  try {
    response = await fetch('/api/backend/' + path, {
      method: 'POST',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    throw new AuthApiError(0, 'ارتباط با سرور برقرار نشد. دوباره تلاش کنید.');
  }
  let payload: AuthEnvelope<T> | null = null;
  try {
    payload = (await response.json()) as AuthEnvelope<T>;
  } catch {}
  if (!response.ok || !payload?.isSuccess) {
    throw new AuthApiError(
      response.status,
      authResponseMessages(payload).join('\n') || `درخواست انجام نشد (${response.status}).`,
    );
  }
  if (requireValue && payload.value == null)
    throw new AuthApiError(response.status, 'پاسخ سرور کامل نیست. دوباره تلاش کنید.');
  options?.onMessages?.(authResponseMessages(payload));
  return payload.value as T;
}

export function authIdentifier(type: OtpChannel, value: string) {
  if (type !== 1) throw new AuthApiError(400, 'ورود و بازیابی فقط با شماره موبایل امکان‌پذیر است.');
  return { type, value: normalizeMobile(value) };
}
export function normalizeMobile(value: string) {
  return value
    .trim()
    .replace(/[۰-۹٠-٩]/g, (digit) =>
      String(digit.charCodeAt(0) - (digit >= '۰' ? 0x06f0 : 0x0660)),
    );
}
export function requestOtp(type: OtpChannel, value: string, options?: AuthRequestOptions) {
  return request<Verification>(
    'Auth/login-signup',
    authIdentifier(type, value),
    undefined,
    true,
    options,
  );
}
export function resendOtp(type: OtpChannel, value: string, options?: AuthRequestOptions) {
  return request<Verification>(
    'Auth/resend-otp',
    authIdentifier(type, value),
    undefined,
    true,
    options,
  );
}
export function verifyOtp(
  type: OtpChannel,
  value: string,
  code: string,
  options?: AuthRequestOptions,
) {
  return request<AuthTokens>(
    'Auth/verify-otp',
    {
      ...authIdentifier(type, value),
      code: code.trim(),
    },
    undefined,
    true,
    options,
  );
}
export async function passwordLogin(
  type: OtpChannel,
  value: string,
  password: string,
  rememberMe: boolean,
  options?: AuthRequestOptions,
) {
  const tokens = await request<AuthTokens>(
    'Auth/login',
    {
      ...authIdentifier(type, value),
      password,
      rememberMe,
    },
    undefined,
    true,
    options,
  );
  return tokens;
}
export function forgotPassword(type: OtpChannel, value: string, options?: AuthRequestOptions) {
  return request<Verification>(
    'Auth/forgot-password',
    authIdentifier(type, value),
    undefined,
    true,
    options,
  );
}
export function resendForgotPasswordOtp(
  type: OtpChannel,
  value: string,
  options?: AuthRequestOptions,
) {
  return request<Verification>(
    'Auth/resend-forgot-password-otp',
    authIdentifier(type, value),
    undefined,
    true,
    options,
  );
}
export function resetForgotPassword(
  type: OtpChannel,
  value: string,
  code: string,
  newPassword: string,
  confirmNewPassword: string,
  options?: AuthRequestOptions,
) {
  return request<void>(
    'Auth/reset-forgot-password',
    {
      otpVerification: { ...authIdentifier(type, value), code: code.trim() },
      newPassword,
      confirmNewPassword,
    },
    undefined,
    false,
    options,
  );
}
export function refreshSession(refreshToken: string) {
  return request<AuthTokens>('Auth/refresh', { refreshToken });
}
export function revokeSession(accessToken: string) {
  return request<void>('Auth/logout', undefined, accessToken, false);
}
export function revokeAllSessions(accessToken: string) {
  return request<void>('Auth/logout-all', undefined, accessToken, false);
}

export async function getPasswordPolicy(): Promise<PasswordPolicy> {
  try {
    const response = await fetch('/api/backend/client-settings', { cache: 'no-store' });
    const result = (await response.json()) as AuthEnvelope<{
      passwordPolicy?: Partial<PasswordPolicy>;
    }>;
    if (!response.ok || !result.isSuccess || !result.value?.passwordPolicy)
      return fallbackPasswordPolicy;
    return { ...fallbackPasswordPolicy, ...result.value.passwordPolicy };
  } catch {
    return fallbackPasswordPolicy;
  }
}

function tokenClaims(token: string): Record<string, unknown> {
  try {
    const part = token.split('.')[1];
    if (!part) return {};
    return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as Record<string, unknown>;
  } catch {
    return {};
  }
}
function claim(claims: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = claims[key];
    if (typeof value === 'string' && value.trim()) return value;
  }
  return undefined;
}
export function userFromTokens(tokens: AuthTokens, identity: string, rememberMe: boolean): User {
  if (!tokens?.accessToken || !tokens.refreshToken)
    throw new AuthApiError(502, 'پاسخ ورود شامل توکن‌های معتبر نیست.');
  const claims = tokenClaims(tokens.accessToken);
  const email = claim(
    claims,
    'email',
    'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress',
  );
  const name =
    claim(
      claims,
      'name',
      'unique_name',
      'preferred_username',
      'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name',
    ) ||
    email ||
    identity;
  return {
    sessionId: createUuid(),
    id: claim(
      claims,
      'sub',
      'nameid',
      'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier',
    ),
    email,
    userName: name,
    displayName: name,
    token: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    accessTokenExpiresAtUtc: tokens.accessTokenExpiresAtUtc,
    refreshTokenExpiresAtUtc: tokens.refreshTokenExpiresAtUtc,
    rememberMe,
  };
}

const SESSION_KEY = 'user_token';
export function saveSession(user: User) {
  clearStoredSession();
  (user.rememberMe ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(user));
}
export function loadSession(): User | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const user = JSON.parse(raw) as User;
    if (
      !user ||
      typeof user !== 'object' ||
      typeof user.token !== 'string' ||
      !user.token ||
      typeof user.refreshToken !== 'string' ||
      !user.refreshToken ||
      typeof user.accessTokenExpiresAtUtc !== 'string' ||
      !Number.isFinite(Date.parse(user.accessTokenExpiresAtUtc)) ||
      typeof user.refreshTokenExpiresAtUtc !== 'string' ||
      !Number.isFinite(Date.parse(user.refreshTokenExpiresAtUtc)) ||
      Date.parse(user.refreshTokenExpiresAtUtc) <= Date.now()
    )
      return null;
    // An expired access token is recoverable while the refresh token remains valid.
    if (!user.sessionId) {
      user.sessionId = createUuid();
      saveSession(user);
    }
    return user;
  } catch {
    return null;
  }
}
export function clearStoredSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {}
  // One unavailable storage must not prevent clearing the other on logout.
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {}
}
export function passwordRuleFailures(password: string, policy: PasswordPolicy): string[] {
  const errors: string[] = [];
  if (password.length < policy.minimumLength) errors.push(`حداقل ${policy.minimumLength} کاراکتر`);
  if (password.length > policy.maximumLength) errors.push(`حداکثر ${policy.maximumLength} کاراکتر`);
  if (policy.requireUppercase && !/[A-Z]/.test(password)) errors.push('حرف بزرگ انگلیسی');
  if (policy.requireLowercase && !/[a-z]/.test(password)) errors.push('حرف کوچک انگلیسی');
  if (policy.requireDigit && !/\d/.test(password)) errors.push('عدد');
  if (policy.requireNonAlphanumeric && !/[^A-Za-z0-9]/.test(password)) errors.push('نماد');
  return errors;
}
