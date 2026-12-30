import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { webcrypto } from 'node:crypto';

await import('./session-worker-test.mjs');

const returnUrls = {};
vm.runInNewContext(
  ts.transpileModule(fs.readFileSync('lib/auth-return-url.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText,
  { exports: returnUrls, URL },
);
for (const value of [
  null,
  undefined,
  '',
  'profile',
  '//outside.example',
  'https://outside.example',
  'javascript:alert(1)',
  '/\\outside.example',
  '/\t/outside.example',
  '/\n/outside.example',
  '/\r/outside.example',
  '/\u0000/outside.example',
  '/\u007f/outside.example',
  '/%2foutside.example',
  '/%5coutside.example',
  '/%09/outside.example',
  '/%2509/outside.example',
  '/bad%encoding',
  '/nested/..//outside.example',
  '/%2e%2e//outside.example',
])
  assert.equal(returnUrls.safeAuthReturnUrl(value), '/profile', JSON.stringify(value));
for (const value of [
  '/',
  '/profile',
  '/profile/orders',
  '/checkout?musicIds=1%2C2',
  '/remixes?filter=popular#tracks',
  '/profile?next=https%3A%2F%2Fexample.com',
])
  assert.equal(returnUrls.safeAuthReturnUrl(value), value);
assert.equal(returnUrls.safeAuthReturnUrl('/profile/../favorites'), '/favorites');
for (const control of ['%09', '%0A', '%0D']) {
  const query = new URLSearchParams('returnUrl=%2F' + control + '%2Foutside.example');
  assert.equal(returnUrls.safeAuthReturnUrl(query.get('returnUrl')), '/profile');
}

const admin = {};
vm.runInNewContext(
  ts.transpileModule(fs.readFileSync('lib/admin.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText,
  {
    exports: admin,
    URL,
    URLSearchParams,
    process: { env: {} },
    window: { location: { origin: 'https://website.example' } },
  },
);
const account = {
  token: 'dummy-access',
  refreshToken: 'dummy-refresh',
  sessionId: 'dummy-session',
};
for (const destination of [
  'ftp://admin.example',
  'javascript:alert(1)',
  'https://user:pass@admin.example',
  'http://user:pass@admin.example',
  'invalid',
]) {
  assert.equal(admin.trustedAdminUrl(destination), null);
  assert.equal(admin.adminPanelMenuUrl(account, [{ id: 1 }], destination), null);
}
const handoff = new URL(
  admin.adminPanelMenuUrl(account, [{ id: 1 }], 'https://admin.example/login'),
);
assert.equal(handoff.origin, 'https://admin.example');
assert.equal(handoff.pathname, '/login');
assert.equal(new URLSearchParams(handoff.hash.slice(1)).get('access_token'), account.token);
assert.equal(admin.adminPanelMenuUrl(account, [], 'https://admin.example'), null);
for (const destination of [
  'http://localhost:5199',
  'http://192.0.2.10:5199',
  'https://admin.example',
]) {
  const url = new URL(admin.adminPanelMenuUrl(account, [{ id: 1 }], destination));
  assert.equal(url.origin, new URL(destination).origin);
  assert.equal(new URLSearchParams(url.hash.slice(1)).get('access_token'), account.token);
  assert.equal(admin.adminPanelMenuUrl(account, [], destination), null);
}
const bridge = {};
const bridgeEnv = {};
vm.runInNewContext(
  ts.transpileModule(fs.readFileSync('app/admin-session/route.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText,
  { exports: bridge, require: () => admin, Response, process: { env: bridgeEnv } },
);
for (const destination of [
  undefined,
  'ftp://admin.example',
  'http://user:pass@admin.example',
  'invalid',
]) {
  bridgeEnv.NEXT_PUBLIC_ADMIN_PANEL_URL = destination;
  assert.equal(bridge.GET().status, 503);
}
bridgeEnv.NEXT_PUBLIC_ADMIN_PANEL_URL = 'https://admin.example';
assert.equal(bridge.GET().status, 200);
assert.match(
  bridge.GET().headers.get('content-security-policy'),
  /frame-ancestors https:\/\/admin\.example/,
);
for (const destination of ['http://localhost:5199', 'http://192.0.2.10:5199']) {
  bridgeEnv.NEXT_PUBLIC_ADMIN_PANEL_URL = destination;
  const response = bridge.GET();
  assert.equal(response.status, 200);
  assert.equal(
    response.headers.get('content-security-policy'),
    `default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; frame-ancestors ${destination}`,
  );
  assert.ok((await response.text()).includes(`data-admin-origin="${destination}"`));
}

const uuid = {};
vm.runInNewContext(
  ts.transpileModule(fs.readFileSync('lib/uuid.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText,
  { exports: uuid, crypto: webcrypto, Uint8Array },
);

let reply;
let sent;
const exported = {};
let storedSession = null;
let localClearFails = false;
let sessionClearFails = false;
let localClears = 0;
let sessionClears = 0;
vm.runInNewContext(
  ts.transpileModule(fs.readFileSync('lib/auth.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText,
  {
    exports: exported,
    require: (name) => {
      assert.equal(name, './uuid');
      return uuid;
    },
    Headers,
    localStorage: {
      getItem: () => null,
      removeItem: () => {
        localClears++;
        if (localClearFails) throw new Error('Storage unavailable');
      },
    },
    sessionStorage: {
      getItem: () => storedSession,
      removeItem: () => {
        sessionClears++;
        if (sessionClearFails) throw new Error('Storage unavailable');
      },
    },
    fetch: async (url, options) => {
      sent = { url, ...options };
      return reply;
    },
  },
);
const { authResponseMessages, requestOtp, verifyOtp, resetForgotPassword, AUTH_OTP_LENGTH } =
  exported;
const validStoredSession = {
  sessionId: 'existing-session',
  token: 'dummy-access',
  refreshToken: 'dummy-refresh',
  accessTokenExpiresAtUtc: new Date(Date.now() - 60000).toISOString(),
  refreshTokenExpiresAtUtc: new Date(Date.now() + 3600000).toISOString(),
};
storedSession = JSON.stringify(validStoredSession);
assert.equal(exported.loadSession().sessionId, 'existing-session');
for (const invalid of [
  null,
  {},
  { ...validStoredSession, token: {} },
  { ...validStoredSession, accessTokenExpiresAtUtc: 'invalid' },
  { ...validStoredSession, refreshTokenExpiresAtUtc: 'invalid' },
  { ...validStoredSession, refreshTokenExpiresAtUtc: new Date(0).toISOString() },
]) {
  storedSession = JSON.stringify(invalid);
  assert.equal(exported.loadSession(), null);
}
for (const failure of ['local', 'session']) {
  localClearFails = failure === 'local';
  sessionClearFails = failure === 'session';
  const beforeLocal = localClears,
    beforeSession = sessionClears;
  assert.doesNotThrow(() => exported.clearStoredSession());
  assert.equal(localClears, beforeLocal + 1);
  assert.equal(sessionClears, beforeSession + 1);
}
localClearFails = sessionClearFails = false;
assert.equal(AUTH_OTP_LENGTH, 5);
assert.deepEqual(
  [...authResponseMessages({ message: 'پیام اصلی', errors: ['خطای اول', 'خطای دوم'] })],
  ['پیام اصلی', 'خطای اول', 'خطای دوم'],
);
assert.deepEqual(
  [
    ...authResponseMessages({
      title: 'Validation failed',
      detail: 'Details',
      errors: { Code: ['Wrong code'], Email: ['Invalid email'] },
    }),
  ],
  ['Validation failed', 'Details', 'Wrong code', 'Invalid email'],
);
assert.deepEqual(
  [
    ...authResponseMessages({
      message: ' Same ',
      errors: ['Same', '', null, 42],
      value: { accessToken: 'never display data' },
    }),
  ],
  ['Same'],
);
assert.deepEqual([...authResponseMessages(null)], []);

const verification = { type: 1, value: '09123456789', expiration: null };
reply = {
  ok: true,
  status: 200,
  json: async () => ({
    isSuccess: true,
    message: 'کد ارسال شد',
    errors: ['پیام تکمیلی'],
    value: verification,
  }),
};
let messages;
assert.equal(
  await requestOtp(1, '09123456789', {
    onMessages: (value) => {
      messages = value;
    },
  }),
  verification,
);
assert.deepEqual([...messages], ['کد ارسال شد', 'پیام تکمیلی']);

reply = {
  ok: true,
  status: 200,
  json: async () => ({
    isSuccess: false,
    message: 'تأیید ناموفق',
    errors: ['کد اشتباه است', 'دوباره تلاش کنید'],
    value: null,
  }),
};
await assert.rejects(
  verifyOtp(1, '09123456789', '12345'),
  (error) => error.message === 'تأیید ناموفق\nکد اشتباه است\nدوباره تلاش کنید',
);
assert.equal(JSON.parse(sent.body).code, '12345');

reply = {
  ok: false,
  status: 422,
  json: async () => ({ title: 'Validation', errors: { Code: ['Expired'], Email: ['Invalid'] } }),
};
await assert.rejects(
  verifyOtp(1, '09123456789', '12345'),
  (error) => error.status === 422 && error.message === 'Validation\nExpired\nInvalid',
);

reply = {
  ok: true,
  status: 200,
  json: async () => ({ isSuccess: true, message: 'رمز تغییر کرد', errors: null, value: null }),
};
await resetForgotPassword(1, '09123456789', '12345', 'synthetic', 'synthetic', {
  onMessages: (value) => {
    messages = value;
  },
});
assert.deepEqual([...messages], ['رمز تغییر کرد']);

reply = {
  ok: false,
  status: 502,
  json: async () => {
    throw new Error('not JSON');
  },
};
await assert.rejects(
  requestOtp(1, '09123456789'),
  (error) => error.status === 502 && error.message.includes('502'),
);
for (const mobile of ['09123456789', ' ۰۹۱۲۳۴۵۶۷۸۹ ', '٠٩١٢٣٤٥٦٧٨٩']) {
  const mobileVerification = { type: 1, value: '09123456789', expiration: null };
  reply = {
    ok: true,
    status: 200,
    json: async () => ({ isSuccess: true, value: mobileVerification }),
  };
  await requestOtp(1, mobile);
  assert.equal(sent.url, '/api/backend/Auth/login-signup');
  assert.deepEqual(JSON.parse(sent.body), { type: 1, value: '09123456789' });
  await exported.resendOtp(1, mobile);
  assert.equal(sent.url, '/api/backend/Auth/resend-otp');
  assert.deepEqual(JSON.parse(sent.body), { type: 1, value: '09123456789' });
  await verifyOtp(1, mobile, '12345');
  assert.equal(sent.url, '/api/backend/Auth/verify-otp');
  assert.deepEqual(JSON.parse(sent.body), { type: 1, value: '09123456789', code: '12345' });
}
console.log(
  'Mobile OTP checks passed: request, resend, verification and Persian/Arabic digit normalization.',
);
reply = {
  ok: true,
  status: 200,
  json: async () => ({
    isSuccess: true,
    value: {
      accessToken: 'test-password-access',
      refreshToken: 'test-password-refresh',
    },
  }),
};
await exported.passwordLogin(1, '۰۹۱۲۳۴۵۶۷۸۹', 'dummy', true);
assert.equal(JSON.parse(sent.body).type, 1);
assert.equal(JSON.parse(sent.body).value, '09123456789');
for (const operation of [
  requestOtp,
  exported.resendOtp,
  exported.forgotPassword,
  exported.resendForgotPasswordOtp,
]) {
  assert.throws(
    () => operation(0, 'test@example.com'),
    (error) => error.status === 400,
  );
}
assert.throws(
  () => verifyOtp(0, 'test@example.com', '12345'),
  (error) => error.status === 400,
);
assert.throws(
  () => resetForgotPassword(0, 'test@example.com', '12345', 'dummy', 'dummy'),
  (error) => error.status === 400,
);
await assert.rejects(
  exported.passwordLogin(0, 'test@example.com', 'dummy', false),
  (error) => error.status === 400,
);
for (const operation of [exported.forgotPassword, exported.resendForgotPasswordOtp]) {
  await operation(1, '۰۹۱۲۳۴۵۶۷۸۹');
  assert.deepEqual(JSON.parse(sent.body), { type: 1, value: '09123456789' });
}
await resetForgotPassword(1, '۰۹۱۲۳۴۵۶۷۸۹', '12345', 'dummy', 'dummy');
assert.equal(JSON.parse(sent.body).otpVerification.type, 1);
console.log(
  'Mobile-only authentication checks passed: email rejected, password login and SMS recovery.',
);
console.log(
  'Auth message checks passed: five-digit contract, combined messages, validation dictionaries, success callbacks, safe fallbacks, no response-data leakage.',
);
