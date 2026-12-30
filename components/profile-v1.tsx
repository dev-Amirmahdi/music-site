'use client';

import '@/styles/profile-information.scss';
import { InlineAlert } from '@/components/ui/inline-alert';
import { PasswordPolicyGuide } from '@/components/ui/password-policy-guide';
import { persianDigits } from '@/lib/api';
import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { assetUrl } from '@/lib/api';
import {
  clearStoredSession,
  fallbackPasswordPolicy,
  getPasswordPolicy,
  passwordRuleFailures,
} from '@/lib/auth';
import {
  changeProfilePassword,
  updateProfile,
  type ProfileUpdate,
  type UserProfile,
} from '@/lib/profile';

type ProfileViewProps = {
  profile: UserProfile | null;
  loading: boolean;
  onReload: () => Promise<void>;
};

function Status({ active }: { active: boolean }) {
  return (
    <span className={`profile-v1__status ${active ? 'profile-v1__status--active' : ''}`}>
      {active ? 'تأییدشده' : 'تأییدنشده'}
    </span>
  );
}

function Avatar({ url, name }: { url: string | null; name: string }) {
  const resolved = url ? assetUrl(url) : '';
  return (
    <span
      className="profile-v1__avatar"
      aria-label={`تصویر پروفایل ${name}`}
      role="img"
      style={resolved ? { backgroundImage: `url(${JSON.stringify(resolved)})` } : undefined}
    >
      {resolved ? null : name.slice(0, 1) || 'ک'}
    </span>
  );
}

export function Information({ profile, loading, onReload }: ProfileViewProps) {
  const { user, notify } = useApp();
  const [form, setForm] = useState<ProfileUpdate>({
    firstName: '',
    lastName: '',
    email: '',
    mobile: '',
  });
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [policy, setPolicy] = useState(fallbackPasswordPolicy);
  const needsInitialPassword = profile?.isEditProfile === false;
  useEffect(() => {
    void getPasswordPolicy().then(setPolicy);
  }, []);
  const changed = Boolean(
    profile &&
    (form.avatar ||
      form.firstName.trim() !== (profile.firstName || '') ||
      form.lastName.trim() !== (profile.lastName || '') ||
      form.mobile.trim() !== (profile.mobile || '')),
  );

  useEffect(() => {
    if (!profile) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Populate the editable draft when the server profile is loaded or refreshed after saving.
    setForm({
      firstName: profile.firstName || '',
      lastName: profile.lastName || '',
      email: profile.email || '',
      mobile: profile.mobile || '',
    });
  }, [profile]);
  useEffect(() => {
    if (!form.avatar) return;
    const url = URL.createObjectURL(form.avatar);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- The preview follows this effect's browser object URL and its cleanup lifetime.
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [form.avatar]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!user || !profile || saving || (!changed && !needsInitialPassword)) return;
    if (form.mobile && !/^09\d{9}$/.test(form.mobile.trim())) {
      setError('شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم داشته باشد.');
      return;
    }
    if (needsInitialPassword) {
      if (!password || !confirmPassword) {
        setError('رمز جدید و تکرار آن را وارد کنید.');
        return;
      }
      if (password !== confirmPassword) {
        setError('رمز جدید و تکرار آن یکسان نیستند.');
        return;
      }
      const failures = passwordRuleFailures(password, policy);
      if (failures.length) {
        setError('رمز جدید باید شامل این موارد باشد: ' + failures.join('، '));
        return;
      }
    }
    setSaving(true);
    setError('');
    try {
      await updateProfile(user.token, {
        ...form,
        ...(needsInitialPassword ? { password, confirmNewPassword: confirmPassword } : {}),
      });
      if (needsInitialPassword) {
        clearStoredSession();
        window.location.assign('/account/login?passwordChanged=1');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setForm((current) => ({ ...current, avatar: null }));
      setPreview(null);
      notify('اطلاعات پروفایل ذخیره شد.', { variant: 'success' });
      try {
        await onReload();
      } catch {
        setError('اطلاعات ذخیره شد اما بارگذاری دوبارهٔ پروفایل انجام نشد.');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ذخیره اطلاعات انجام نشد.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      className="profile-v1 profile-form profile-info"
      dir="rtl"
      aria-labelledby="profile-info-title"
    >
      <header className="profile-form__header">
        <span className="profile-info__header-icon" aria-hidden="true">
          <i className="fa-solid fa-user-gear" />
        </span>
        <div className="profile-info__heading">
          <h2 className="profile-form__title" id="profile-info-title">
            اطلاعات شخصی
          </h2>
        </div>
        <span className="profile-info__wave" aria-hidden="true" />
      </header>
      {loading && !profile ? (
        <p role="status">در حال دریافت پروفایل...</p>
      ) : !profile ? (
        <p role="status">اطلاعات پروفایل در دسترس نیست.</p>
      ) : (
        <>
          <form onSubmit={save} className="profile-v1__form" noValidate>
            <div className="profile-v1__avatar-row">
              <Avatar
                url={preview || profile.avatar}
                name={profile.fullName || user?.displayName || ''}
              />
              <div className="profile-info__identity">
                <div className="profile-info__name">
                  <strong>
                    {profile.fullName ||
                      [profile.firstName, profile.lastName].filter(Boolean).join(' ') ||
                      'کاربر'}
                  </strong>
                  <span className="profile-info__role">
                    {profile.roles?.some((role) => role.id === 1) ? 'ادمین' : 'کاربر'}
                  </span>
                </div>
                <bdi className="profile-info__email">
                  {profile.mobile || 'شماره موبایل ثبت نشده'}
                </bdi>
              </div>
              <div className="profile-info__upload-area">
                <label className="profile-v1__upload">
                  <i className="fa-solid fa-camera" aria-hidden="true" /> تغییر تصویر
                  <input
                    type="file"
                    accept="image/*"
                    disabled={saving}
                    onChange={(event) => {
                      const avatar = event.target.files?.[0] || null;
                      if (avatar && !avatar.type.startsWith('image/')) {
                        setError('یک فایل تصویری انتخاب کنید.');
                        event.target.value = '';
                        return;
                      }
                      setError('');
                      setForm((current) => ({ ...current, avatar }));
                      if (!avatar) setPreview(null);
                    }}
                  />
                </label>
                <span className="profile-info__upload-hint">تصویر حساب کاربری</span>
                {form.avatar && <span className="profile-info__filename">{form.avatar.name}</span>}
              </div>
            </div>
            <fieldset className="profile-info__group">
              <legend>
                <i className="fa-regular fa-user" aria-hidden="true" /> اطلاعات فردی
              </legend>
              <div className="profile-v1__grid">
                <div className="profile-form__field">
                  <label htmlFor="profile-first-name">نام</label>
                  <div className="profile-info__input">
                    <i className="fa-regular fa-user" aria-hidden="true" />
                    <input
                      id="profile-first-name"
                      className="form-control"
                      value={form.firstName}
                      disabled={saving}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, firstName: event.target.value }))
                      }
                    />
                  </div>
                </div>
                <div className="profile-form__field">
                  <label htmlFor="profile-last-name">نام خانوادگی</label>
                  <div className="profile-info__input">
                    <i className="fa-regular fa-user" aria-hidden="true" />
                    <input
                      id="profile-last-name"
                      className="form-control"
                      value={form.lastName}
                      disabled={saving}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, lastName: event.target.value }))
                      }
                    />
                  </div>
                </div>
              </div>
            </fieldset>
            <fieldset className="profile-info__group">
              <legend>
                <i className="fa-solid fa-phone" aria-hidden="true" /> اطلاعات تماس
              </legend>
              <div className="profile-v1__grid">
                <div className="profile-form__field">
                  <label htmlFor="profile-mobile">
                    موبایل{' '}
                    <Status
                      active={
                        form.mobile.trim() === (profile.mobile || '') && profile.isMobileActive
                      }
                    />
                  </label>
                  <div className="profile-info__input">
                    <i className="fa-solid fa-phone" aria-hidden="true" />
                    <input
                      id="profile-mobile"
                      type="tel"
                      dir="ltr"
                      inputMode="tel"
                      className="form-control"
                      value={form.mobile}
                      disabled={saving}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, mobile: event.target.value }))
                      }
                    />
                  </div>
                </div>
              </div>
            </fieldset>
            {needsInitialPassword && (
              <fieldset className="profile-info__group profile-info__security">
                <legend>
                  <i className="fa-solid fa-lock" aria-hidden="true" /> امنیت حساب
                </legend>
                <p className="profile-v1__notice" role="status">
                  <i className="fa-solid fa-shield-halved" aria-hidden="true" />
                  برای تکمیل پروفایل و افزایش امنیت حساب، یک رمز عبور قوی تعیین کنید.
                </p>
                <div className="profile-v1__password-grid">
                  <PasswordField
                    id="profile-initial-password"
                    label="رمز عبور جدید"
                    value={password}
                    autoComplete="new-password"
                    disabled={saving}
                    onChange={setPassword}
                  />
                  <PasswordField
                    id="profile-confirm-initial-password"
                    label="تکرار رمز عبور جدید"
                    value={confirmPassword}
                    autoComplete="new-password"
                    disabled={saving}
                    onChange={setConfirmPassword}
                  />
                </div>
                <PasswordPolicyGuide password={password} policy={policy} />
              </fieldset>
            )}
            {error && <InlineAlert>{persianDigits(error)}</InlineAlert>}
            <button
              className="theme-button theme-button--primary profile-form__submit"
              disabled={saving || (!changed && !needsInitialPassword)}
            >
              <i
                className={`fa-solid fa-${saving ? 'spinner fa-spin' : 'floppy-disk'}`}
                aria-hidden="true"
              />
              {saving ? 'در حال ذخیره...' : 'ذخیره تغییرات'}
            </button>
          </form>
        </>
      )}
    </section>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  disabled = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  disabled?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="profile-form__field">
      <label htmlFor={id}>{label}</label>
      <div className="migration-password">
        <input
          id={id}
          className="form-control"
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          required
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={visible ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
          onClick={() => setVisible((current) => !current)}
        >
          <i className={`fa-solid fa-${visible ? 'eye' : 'eye-slash'}`} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function ChangePassword() {
  const { user } = useApp();
  const [form, setForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmNewPassword: '',
  });
  const [policy, setPolicy] = useState(fallbackPasswordPolicy);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    void getPasswordPolicy().then(setPolicy);
  }, []);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    if (!form.currentPassword || !form.newPassword || !form.confirmNewPassword) {
      setError('لطفاً همهٔ فیلدهای رمز عبور را تکمیل کنید.');
      return;
    }
    if (form.newPassword !== form.confirmNewPassword) {
      setError('رمز جدید و تکرار آن یکسان نیستند.');
      return;
    }
    const failures = passwordRuleFailures(form.newPassword, policy);
    if (failures.length) {
      setError('رمز جدید باید شامل این موارد باشد: ' + failures.join('، '));
      return;
    }
    setSaving(true);
    setError('');
    try {
      await changeProfilePassword(
        user.token,
        form.currentPassword,
        form.newPassword,
        form.confirmNewPassword,
      );
      clearStoredSession();
      window.location.assign('/account/login?passwordChanged=1');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تغییر رمز عبور انجام نشد.');
      setSaving(false);
    }
  }
  return (
    <section
      className="profile-v1 profile-form profile-info profile-password"
      dir="rtl"
      aria-labelledby="profile-password-title"
    >
      <header className="profile-form__header">
        <span className="profile-info__header-icon" aria-hidden="true">
          <i className="fa-solid fa-lock" />
        </span>
        <div className="profile-info__heading">
          <h2 className="profile-form__title" id="profile-password-title">
            تغییر رمز عبور
          </h2>
        </div>
        <span className="profile-info__wave" aria-hidden="true" />
      </header>
      <form onSubmit={save} className="profile-v1__form" noValidate>
        <p className="profile-v1__notice" role="status">
          <i className="fa-solid fa-shield-halved" aria-hidden="true" />
          با تغییر رمز عبور، از حساب خود در همهٔ دستگاه‌ها خارج می‌شوید. برای ادامه، دوباره وارد
          شوید.
        </p>
        <fieldset className="profile-info__group">
          <legend>
            <i className="fa-solid fa-key" aria-hidden="true" /> تأیید هویت
          </legend>
          <PasswordField
            id="currentPassword"
            label="رمز عبور فعلی"
            value={form.currentPassword}
            autoComplete="current-password"
            onChange={(value) => setForm((current) => ({ ...current, currentPassword: value }))}
          />
        </fieldset>
        <fieldset className="profile-info__group">
          <legend>
            <i className="fa-solid fa-lock" aria-hidden="true" /> رمز عبور جدید
          </legend>
          <div className="profile-v1__password-grid">
            <PasswordField
              id="newPassword"
              label="رمز عبور جدید"
              value={form.newPassword}
              autoComplete="new-password"
              onChange={(value) => setForm((current) => ({ ...current, newPassword: value }))}
            />
            <PasswordField
              id="confirmNewPassword"
              label="تکرار رمز عبور جدید"
              value={form.confirmNewPassword}
              autoComplete="new-password"
              onChange={(value) =>
                setForm((current) => ({ ...current, confirmNewPassword: value }))
              }
            />
          </div>
          <PasswordPolicyGuide password={form.newPassword} policy={policy} />
        </fieldset>
        {error && <InlineAlert>{persianDigits(error)}</InlineAlert>}
        <button
          className="theme-button theme-button--primary profile-form__submit"
          disabled={saving}
        >
          <i
            className={`fa-solid fa-${saving ? 'spinner fa-spin' : 'floppy-disk'}`}
            aria-hidden="true"
          />
          {saving ? 'در حال تغییر...' : 'تغییر رمز عبور'}
        </button>
      </form>
    </section>
  );
}

export { Avatar as ProfileAvatar };
