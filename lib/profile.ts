export type ProfilePermission = {
  id: number;
  name: string | null;
  resource: string | null;
  action: string | null;
  description: string | null;
};

export type ProfileRole = {
  id: number;
  name: string | null;
  description: string | null;
  dateCreated: string;
  permissions: ProfilePermission[] | null;
};

export type UserProfile = {
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  email: string | null;
  mobile: string | null;
  avatar: string | null;
  isEmailActive: boolean;
  isMobileActive: boolean;
  isEditProfile: boolean;
  balance: number;
  roles: ProfileRole[] | null;
};

type ProfileEnvelope<T> = {
  isSuccess: boolean;
  message: string | null;
  errors: string[] | Record<string, string[]> | null;
  value?: T | null;
  title?: string;
  detail?: string;
};

export class ProfileApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ProfileApiError';
  }
}

function messageFromResponse(payload: ProfileEnvelope<unknown> | null, status: number) {
  if (status === 401) return 'نشست شما معتبر نیست. دوباره وارد شوید.';
  if (status === 403) return 'مجوز دسترسی به این بخش را ندارید.';
  const errors = payload?.errors;
  const details = Array.isArray(errors)
    ? errors.filter(Boolean).join(' ')
    : errors
      ? Object.values(errors).flat().filter(Boolean).join(' ')
      : '';
  return details || payload?.message || payload?.detail || payload?.title || 'درخواست انجام نشد.';
}

async function request<T>(
  path: string,
  token: string,
  method: 'GET' | 'PUT',
  body?: FormData | object,
  requireValue = true,
): Promise<T> {
  const headers = new Headers({ Accept: 'application/json', Authorization: `Bearer ${token}` });
  if (body && !(body instanceof FormData)) headers.set('Content-Type', 'application/json');
  let response: Response;
  try {
    response = await fetch(`/api/backend/${path}`, {
      method,
      headers,
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ProfileApiError(0, 'ارتباط با سرور برقرار نشد. دوباره تلاش کنید.');
  }
  const payload = (await response.json().catch(() => null)) as ProfileEnvelope<T> | null;
  if (!response.ok || !payload?.isSuccess)
    throw new ProfileApiError(response.status, messageFromResponse(payload, response.status));
  if (requireValue && payload.value == null)
    throw new ProfileApiError(response.status, 'پاسخ سرور کامل نیست.');
  return payload.value as T;
}

export function getProfile(token: string) {
  return request<UserProfile>('Profile?includePermissions=true', token, 'GET');
}

export type ProfileUpdate = {
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
  avatar?: File | null;
  password?: string;
  confirmNewPassword?: string;
};

export function updateProfile(token: string, values: ProfileUpdate) {
  const body = new FormData();
  body.set('FirstName', values.firstName.trim());
  body.set('LastName', values.lastName.trim());
  body.set('Email', values.email.trim());
  body.set('Mobile', values.mobile.trim());
  if (values.avatar) body.set('Avatar', values.avatar);
  if (values.password) {
    body.set('Password', values.password);
    body.set('ConfirmNewPassword', values.confirmNewPassword || '');
  }
  return request<void>('Profile', token, 'PUT', body, false);
}

export function changeProfilePassword(
  token: string,
  currentPassword: string,
  newPassword: string,
  confirmNewPassword: string,
) {
  return request<void>(
    'Profile/password',
    token,
    'PUT',
    { currentPassword, newPassword, confirmNewPassword },
    false,
  );
}
