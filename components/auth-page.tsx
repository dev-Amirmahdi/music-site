'use client';

import { InlineAlert } from '@/components/ui/inline-alert';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useApp } from './providers';
import {
  AUTH_OTP_LENGTH,
  fallbackPasswordPolicy,
  forgotPassword,
  getPasswordPolicy,
  passwordLogin,
  passwordRuleFailures,
  normalizeMobile,
  requestOtp,
  resendForgotPasswordOtp,
  resendOtp,
  resetForgotPassword,
  verifyOtp,
  type PasswordPolicy,
  type Verification,
} from '@/lib/auth';
import { adminHandoffUrl } from '@/lib/admin';
import { safeAuthReturnUrl } from '@/lib/auth-return-url';
import { OtpInput, type OtpInputHandle } from '@/components/ui/otp-input';
import { PasswordPolicyGuide } from '@/components/ui/password-policy-guide';
import { formatTime, persianDigits } from '@/lib/api';

type Mode = 'login' | 'forgot';
type Stage = 'identify' | 'verify' | 'reset' | 'done';
const Icon = ({ name }: { name: string }) => (
  <i className={'fa-solid fa-' + name} aria-hidden="true" />
);
const OTP_LENGTH = AUTH_OTP_LENGTH;

function AuthInput({
  id,
  label,
  value,
  onChange,
  type = 'text',
  autoComplete,
  placeholder,
  inputMode,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
  inputMode?: 'numeric' | 'tel';
  children?: ReactNode;
}) {
  return (
    <div className="auth-flow__field">
      <label htmlFor={id}>{label}</label>
      <span className="auth-flow__input-wrap">
        <input
          id={id}
          className="auth-flow__input"
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          inputMode={inputMode}
          dir={inputMode === 'numeric' || inputMode === 'tel' ? 'ltr' : undefined}
          autoCapitalize="none"
          spellCheck={false}
          required
        />
        {children}
      </span>
    </div>
  );
}

export function AuthPage({ mode = 'login' }: { mode?: Mode }) {
  const { ready, user, completeAuth, notify } = useApp();
  const router = useRouter(),
    params = useSearchParams();
  const [method, setMethod] = useState<'password' | 'otp'>('otp');
  const channel = 1;
  const [identity, setIdentity] = useState(''),
    [password, setPassword] = useState(''),
    [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState(''),
    [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false),
    [showPassword, setShowPassword] = useState(false),
    [showNewPassword, setShowNewPassword] = useState(false),
    [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [stage, setStage] = useState<Stage>('identify'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const [verification, setVerification] = useState<Verification | null>(null),
    [resendAfter, setResendAfter] = useState(0),
    [now, setNow] = useState(Date.now());
  const [policy, setPolicy] = useState<PasswordPolicy>(fallbackPasswordPolicy);
  const heading = useRef<HTMLHeadingElement>(null),
    navigating = useRef(false);
  const identitySubmitLock = useRef(false);
  const codeSubmitLock = useRef(false);
  const card = useRef<HTMLDivElement>(null);
  const cardAnimation = useRef<Animation | null>(null);
  function changeMethod(next: 'otp' | 'password') {
    if (next === method || busy) return;
    setMethod(next);
    setIdentity('');
    setError('');
    cardAnimation.current?.cancel();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cardAnimation.current =
        card.current?.animate(
          [
            { opacity: 0.85, transform: 'translateY(8px) scale(0.995)' },
            { opacity: 1, transform: 'translateY(0) scale(1)' },
          ],
          { duration: 2000, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        ) ?? null;
    }
  }
  const otpInput = useRef<OtpInputHandle>(null);
  const returnUrl = params.get('returnUrl');
  const safeReturn = safeAuthReturnUrl(returnUrl);
  const linkQuery = returnUrl ? '?returnUrl=' + encodeURIComponent(safeReturn) : '';
  const loginPath = '/account/login' + linkQuery,
    forgotPath = '/account/forgot-password' + linkQuery;

  useEffect(() => {
    if (!ready || !user || navigating.current) return;
    const adminUrl = adminHandoffUrl(user);
    if (adminUrl) {
      navigating.current = true;
      window.location.replace(adminUrl);
    } else router.replace(safeReturn);
  }, [ready, user, router, safeReturn]);
  useEffect(() => {
    heading.current?.focus();
  }, [mode, stage]);
  useEffect(() => {
    if (stage !== 'verify' && stage !== 'reset') return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [stage]);
  useEffect(() => {
    if (mode === 'forgot') void getPasswordPolicy().then(setPolicy);
  }, [mode]);

  const expiry = verification?.expiration ? Date.parse(verification.expiration) : NaN;
  const expirySeconds = Number.isFinite(expiry)
    ? Math.max(0, Math.ceil((expiry - now) / 1000))
    : null;
  const resendSeconds = Math.max(0, Math.ceil((resendAfter - now) / 1000));
  const failures = passwordRuleFailures(newPassword, policy);
  const title = mode === 'forgot' ? 'بازیابی رمز عبور' : 'ورود / ثبت‌نام';
  const description =
    mode === 'forgot'
      ? 'شماره موبایل حساب خود را وارد کنید تا کد بازیابی برای شما پیامک شود.'
      : method === 'otp'
        ? 'شماره موبایل خود را وارد کنید؛ با تأیید کد پیامکی وارد حساب می‌شوید یا حساب جدید شما ساخته می‌شود.'
        : 'برای ورود، شماره موبایل و رمز عبور خود را وارد کنید.';
  const identityLabel = 'شماره موبایل';
  const identityValue = normalizeMobile(identity);
  const changeStage = (value: Stage) => {
    setStage(value);
    setError('');
    setNotice('');
  };
  const acceptVerification = (value: Verification, next: Stage, messages: string[] = []) => {
    setVerification(value);
    setResendAfter(Date.now() + 60_000);
    setNow(Date.now());
    setStage(next);
    setCode('');
    otpInput.current?.clear();
    setError('');
    setNotice(messages.length ? messages.join('\n') : `کد تأیید به ${identity.trim()} ارسال شد.`);
  };
  const finish = (
    tokens: Parameters<typeof completeAuth>[0],
    remember: boolean,
    messages: string[] = [],
  ) => {
    const account = completeAuth(tokens, identityValue, remember);
    messages.forEach((message) => notify(message, { variant: 'success' }));
    navigating.current = true;
    const adminUrl = adminHandoffUrl(account);
    if (adminUrl) {
      window.location.replace(adminUrl);
      return;
    }
    router.replace(safeReturn);
  };

  async function submitIdentity(event: FormEvent) {
    event.preventDefault();
    if (busy || identitySubmitLock.current) return;
    setError('');
    setNotice('');
    if (!/^09\d{9}$/.test(identityValue)) {
      setError('شماره موبایل ۱۱رقمی معتبر وارد کنید؛ مثلاً ۰۹۱۲۳۴۵۶۷۸۹.');
      return;
    }
    if (mode === 'login' && method === 'password' && !password) {
      setError('رمز عبور را وارد کنید.');
      return;
    }
    identitySubmitLock.current = true;
    setBusy(true);
    const messages: string[] = [];
    const options = { onMessages: (values: string[]) => messages.push(...values) };
    try {
      if (mode === 'login' && method === 'password')
        finish(
          await passwordLogin(channel, identity, password, rememberMe, options),
          rememberMe,
          messages,
        );
      else if (mode === 'forgot')
        acceptVerification(await forgotPassword(channel, identity, options), 'reset', messages);
      else acceptVerification(await requestOtp(channel, identity, options), 'verify', messages);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'درخواست انجام نشد.');
    } finally {
      identitySubmitLock.current = false;
      setBusy(false);
    }
  }
  function submitCode(event: FormEvent) {
    event.preventDefault();
    void confirmCode(code);
  }
  async function confirmCode(value: string) {
    if (busy || codeSubmitLock.current || navigating.current || stage !== 'verify') return;
    setError('');
    if (value.length !== OTP_LENGTH) {
      setError('کد تأیید پنج‌رقمی را کامل وارد کنید.');
      return;
    }
    codeSubmitLock.current = true;
    setBusy(true);
    const messages: string[] = [];
    const options = { onMessages: (values: string[]) => messages.push(...values) };
    try {
      finish(await verifyOtp(channel, identity, value, options), rememberMe, messages);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'کد تأیید پذیرفته نشد.');
    } finally {
      codeSubmitLock.current = false;
      setBusy(false);
    }
  }
  async function resend() {
    if (resendSeconds || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    const messages: string[] = [];
    const options = { onMessages: (values: string[]) => messages.push(...values) };
    try {
      acceptVerification(
        mode === 'forgot'
          ? await resendForgotPasswordOtp(channel, identity, options)
          : await resendOtp(channel, identity, options),
        mode === 'forgot' ? 'reset' : 'verify',
        messages,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ارسال مجدد انجام نشد.');
    } finally {
      setBusy(false);
    }
  }
  async function submitReset(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (code.length !== OTP_LENGTH) {
      setError('کد بازیابی پنج‌رقمی را کامل وارد کنید.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('رمز جدید و تکرار آن یکسان نیستند.');
      return;
    }
    if (failures.length) {
      setError('رمز عبور باید شامل این موارد باشد: ' + failures.join('، '));
      return;
    }
    setBusy(true);
    const messages: string[] = [];
    const options = { onMessages: (values: string[]) => messages.push(...values) };
    try {
      await resetForgotPassword(channel, identity, code, newPassword, confirmPassword, options);
      setStage('done');
      setNotice(
        messages.length
          ? messages.join('\n')
          : 'رمز عبور تغییر کرد. برای ورود، از رمز جدید استفاده کنید.',
      );
      setPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تغییر رمز عبور انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="migrated-login auth-flow">
      <main className="login-page">
        <div className="login-page__media" aria-hidden="true" />
        <div className="login-page__ambient" aria-hidden="true" />
        <section className="login-page__content" aria-labelledby="auth-title">
          <div ref={card} className="login-card auth-flow__card">
            <div className="login-card__header">
              <span className="login-card__mark">
                <Icon name="compact-disc" />
              </span>
              <div>
                <span className="login-card__eyebrow">DJ PUNI · ACCOUNT</span>
                <h1 id="auth-title" ref={heading} tabIndex={-1}>
                  {title}
                </h1>
              </div>
            </div>
            {stage === 'identify' && <p className="login-card__description">{description}</p>}
            {mode === 'login' && params.get('passwordChanged') === '1' && (
              <p className="auth-flow__notice" role="status">
                رمز عبور تغییر کرد. برای ادامه دوباره وارد شوید.
              </p>
            )}
            {mode === 'login' && stage === 'identify' && (
              <div
                className="auth-flow__tabs"
                data-method={method}
                role="tablist"
                aria-label="روش ورود"
                dir="rtl"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={method === 'otp'}
                  disabled={busy}
                  onClick={() => changeMethod('otp')}
                >
                  کد یک‌بارمصرف
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={method === 'password'}
                  disabled={busy}
                  onClick={() => changeMethod('password')}
                >
                  رمز عبور
                </button>
              </div>
            )}
            {stage === 'identify' && (
              <form className="login-form auth-flow__form" onSubmit={submitIdentity} noValidate>
                <AuthInput
                  id="auth-identity"
                  label={identityLabel}
                  value={identity}
                  onChange={setIdentity}
                  type="tel"
                  autoComplete="tel-national"
                  inputMode="tel"
                  placeholder="09123456789"
                />
                {mode === 'login' && method === 'password' && (
                  <>
                    <AuthInput
                      id="auth-password"
                      label="رمز عبور"
                      value={password}
                      onChange={setPassword}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="رمز عبور خود را وارد کنید"
                    >
                      <button
                        className="auth-flow__reveal"
                        type="button"
                        onClick={() => setShowPassword((value) => !value)}
                        aria-label={showPassword ? 'پنهان کردن رمز' : 'نمایش رمز'}
                      >
                        <Icon name={showPassword ? 'eye' : 'eye-slash'} />
                      </button>
                    </AuthInput>
                    <div className="auth-flow__options">
                      <label className="auth-flow__remember">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(event) => setRememberMe(event.target.checked)}
                        />{' '}
                        مرا به خاطر بسپار
                      </label>
                      <Link href={forgotPath}>رمز عبور را فراموش کردید؟</Link>
                    </div>
                  </>
                )}
                {mode === 'login' && method === 'otp' && (
                  <p className="auth-flow__hint">
                    <Icon name="mobile-screen-button" /> کد تأیید به شماره موبایل شما پیامک می‌شود.
                  </p>
                )}
                {error && <InlineAlert>{persianDigits(error)}</InlineAlert>}
                <button
                  type="submit"
                  className="theme-button theme-button--primary login-form__submit"
                  disabled={busy}
                  aria-busy={busy}
                >
                  {busy && <span className="spinner-border spinner-border-sm" aria-hidden="true" />}
                  {busy
                    ? 'در حال ارسال...'
                    : mode === 'login' && method === 'password'
                      ? 'ورود به حساب'
                      : 'دریافت کد تأیید'}{' '}
                  {!busy && <Icon name="arrow-left" />}
                </button>
              </form>
            )}
            {stage === 'verify' && (
              <form
                className="login-form auth-flow__form auth-flow__verification"
                onSubmit={submitCode}
              >
                <OtpInput
                  ref={otpInput}
                  label="کد تأیید"
                  onComplete={(value) => void confirmCode(value)}
                  length={OTP_LENGTH}
                  groupEvery={0}
                  onChange={(value) => {
                    setCode(value);
                    setError('');
                  }}
                  status={error ? 'error' : 'idle'}
                  errorMessage={error ? persianDigits(error) : undefined}
                  hint="کد پنج‌رقمی پیامک‌شده به موبایلتان را وارد کنید."
                  disabled={busy}
                  autoFocus
                />
                {expirySeconds !== null && (
                  <p className="auth-flow__timer" role="status">
                    {expirySeconds
                      ? 'اعتبار کد: ' + formatTime(expirySeconds)
                      : 'اعتبار کد هنگام تأیید توسط سرور بررسی می‌شود.'}
                  </p>
                )}
                {notice && (
                  <p className="auth-flow__notice" role="status">
                    {notice}
                  </p>
                )}
                <button
                  className="theme-button theme-button--primary login-form__submit"
                  disabled={busy || code.length !== OTP_LENGTH}
                  aria-busy={busy}
                >
                  {busy && <span className="spinner-border spinner-border-sm" aria-hidden="true" />}
                  {busy ? 'در حال بررسی...' : 'تأیید و ورود'} {!busy && <Icon name="arrow-left" />}
                </button>
                <div className="auth-flow__secondary">
                  <button type="button" disabled={busy} onClick={() => changeStage('identify')}>
                    تغییر {identityLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => void resend()}
                    disabled={busy || resendSeconds > 0}
                  >
                    {resendSeconds > 0
                      ? `ارسال مجدد تا ${formatTime(resendSeconds)}`
                      : 'ارسال مجدد کد'}
                  </button>
                </div>
              </form>
            )}
            {stage === 'reset' && (
              <form
                className="login-form auth-flow__form auth-flow__verification"
                onSubmit={submitReset}
              >
                <p className="auth-flow__stage-note">
                  کد بازیابی به <b dir="ltr">{identity}</b> ارسال شد. رمز تازه را وارد کنید.
                </p>
                <OtpInput
                  ref={otpInput}
                  label="کد بازیابی"
                  digitLocale="en"
                  length={OTP_LENGTH}
                  groupEvery={0}
                  onChange={(value) => {
                    setCode(value);
                    setError('');
                  }}
                  hint="کد پنج‌رقمی بازیابی را وارد کنید."
                  disabled={busy}
                  autoFocus
                />
                <AuthInput
                  id="auth-new-password"
                  label="رمز عبور جدید"
                  value={newPassword}
                  onChange={setNewPassword}
                  type={showNewPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="رمز جدید"
                >
                  <button
                    className="auth-flow__reveal"
                    type="button"
                    onClick={() => setShowNewPassword((value) => !value)}
                    aria-label={showNewPassword ? 'پنهان کردن رمز' : 'نمایش رمز'}
                  >
                    <Icon name={showNewPassword ? 'eye-slash' : 'eye'} />
                  </button>
                </AuthInput>
                <AuthInput
                  id="auth-confirm-password"
                  label="تکرار رمز عبور جدید"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="تکرار رمز جدید"
                >
                  <button
                    className="auth-flow__reveal"
                    type="button"
                    onClick={() => setShowConfirmPassword((value) => !value)}
                    aria-label={showConfirmPassword ? 'پنهان کردن تکرار رمز' : 'نمایش تکرار رمز'}
                  >
                    <Icon name={showConfirmPassword ? 'eye-slash' : 'eye'} />
                  </button>
                </AuthInput>
                <PasswordPolicyGuide password={newPassword} policy={policy} />
                {expirySeconds !== null && (
                  <p className="auth-flow__timer" role="status">
                    {expirySeconds
                      ? 'اعتبار کد: ' + formatTime(expirySeconds)
                      : 'اعتبار کد هنگام تأیید توسط سرور بررسی می‌شود.'}
                  </p>
                )}
                {notice && (
                  <p className="auth-flow__notice" role="status">
                    {notice}
                  </p>
                )}
                {error && <InlineAlert>{persianDigits(error)}</InlineAlert>}
                <button
                  className="theme-button theme-button--primary login-form__submit"
                  disabled={busy}
                >
                  {busy ? 'در حال ذخیره...' : 'ثبت رمز عبور جدید'} <Icon name="arrow-left" />
                </button>
                <div className="auth-flow__secondary">
                  <button type="button" onClick={() => changeStage('identify')}>
                    تغییر {identityLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => void resend()}
                    disabled={busy || resendSeconds > 0}
                  >
                    {resendSeconds > 0
                      ? `ارسال مجدد تا ${formatTime(resendSeconds)}`
                      : 'ارسال مجدد کد'}
                  </button>
                </div>
              </form>
            )}
            {stage === 'done' && (
              <div className="auth-flow__success" role="status">
                <span>
                  <Icon name="circle-check" />
                </span>
                <h2>رمز عبور تغییر کرد</h2>
                <p>{notice}</p>
                <Link
                  href={loginPath}
                  className="theme-button theme-button--primary login-form__submit"
                >
                  ورود با رمز جدید <Icon name="arrow-left" />
                </Link>
              </div>
            )}
            {mode === 'forgot' && stage === 'identify' && (
              <p className="login-form__switch auth-flow__return">
                <span>رمز عبور را به یاد آوردید؟</span>
                <Link href={loginPath}>بازگشت به ورود / ثبت‌نام</Link>
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
