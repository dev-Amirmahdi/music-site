import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('lib/payments.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const loaded = { exports: {} };
vm.runInThisContext('(function(exports){' + code + '\n})')(loaded.exports);
const { requestPayment, verifyPayment, paymentUrl } = loaded.exports;
const original = globalThis.fetch;
const previousMode = process.env.NEXT_PUBLIC_PAYMENT_MODE;
const previousOrigins = process.env.NEXT_PUBLIC_PAYMENT_ALLOWED_ORIGINS;
let reply;
const calls = [];
globalThis.fetch = async (url, options) => {
  calls.push({ url, options });
  return reply();
};
const ok = (value) => Response.json({ isSuccess: true, value });
try {
  process.env.NEXT_PUBLIC_PAYMENT_MODE = 'sandbox';
  reply = () =>
    ok({
      orderId: 42,
      paymentId: 7,
      amountRial: 150000,
      paymentUrl: 'https://sandbox.zarinpal.com/pg/StartPay/test',
    });
  assert.equal((await requestPayment('token', 42)).paymentId, 7);
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), { orderId: 42 });
  assert.equal(calls.at(-1).url, '/api/backend/Payments/request');
  await assert.rejects(requestPayment('token', 43));
  for (const url of [
    'javascript:alert(1)',
    'data:text/html,test',
    '/relative',
    'https://user:pass@example.com',
    'http://sandbox.zarinpal.com/pg/StartPay/test',
    'https://sandbox.zarinpal.com.attacker.example/test',
    'https://sub.sandbox.zarinpal.com/test',
    'https://sandbox.zarinpal.com:8443/test',
    'https://www.zarinpal.com/test',
  ])
    assert.throws(() => paymentUrl(url));
  process.env.NEXT_PUBLIC_PAYMENT_MODE = 'production';
  for (const setting of [
    '',
    'http://gateway.example',
    'https://gateway.example/path',
    'https://gateway.example,',
  ]) {
    process.env.NEXT_PUBLIC_PAYMENT_ALLOWED_ORIGINS = setting;
    assert.throws(
      () => paymentUrl('https://gateway.example/pay'),
      (error) => error.status === 503,
    );
  }
  process.env.NEXT_PUBLIC_PAYMENT_ALLOWED_ORIGINS =
    'https://gateway.example, https://other.example';
  assert.equal(paymentUrl('https://gateway.example/pay?id=1'), 'https://gateway.example/pay?id=1');
  assert.throws(() => paymentUrl('https://gateway.example.attacker.example/pay'));
  process.env.NEXT_PUBLIC_PAYMENT_MODE = 'invalid';
  assert.throws(() => paymentUrl('https://gateway.example/pay'));
  process.env.NEXT_PUBLIC_PAYMENT_MODE = 'sandbox';
  reply = () => ok({ orderId: 42, paymentId: 7, refId: '123' });
  const before = calls.length;
  const [a, b] = await Promise.all([verifyPayment('A&B', 'OK'), verifyPayment('A&B', 'OK')]);
  assert.equal(a.refId, '123');
  assert.equal(b.orderId, 42);
  assert.equal(calls.length, before + 1);
  assert.equal(calls.at(-1).url, '/api/backend/Payments/callback?authority=A%26B&status=OK');
  assert.equal(calls.at(-1).options.method, 'GET');
  assert.equal(calls.at(-1).options.headers.Authorization, undefined);
  await assert.rejects(verifyPayment('', 'OK'));
  reply = () =>
    Response.json({
      value: { orderId: 20003, paymentId: 20003, refId: '6707801' },
      isSuccess: true,
      message: 'پرداخت با موفقیت تأیید شد.',
      errors: [],
    });
  const receipt = await verifyPayment('S00000000000000000000000000000086qpw', 'OK');
  assert.equal(receipt.orderId, 20003);
  assert.equal(receipt.refId, '6707801');
  assert.equal(receipt.message, 'پرداخت با موفقیت تأیید شد.');
  reply = () =>
    Response.json({ isSuccess: false, message: 'پرداخت لغو شده است.', errors: ['cancelled'] });
  await assert.rejects(
    verifyPayment('cancelled-authority', 'OK'),
    /پرداخت لغو شده است\.[\s\S]*cancelled/,
  );
  reply = () => Response.json({ isSuccess: false, errors: ['cancelled'] });
  await assert.rejects(verifyPayment('A', 'NOK'), /cancelled/);
  for (const status of [400, 401, 403, 500]) {
    reply = () => Response.json({ isSuccess: false }, { status });
    await assert.rejects(requestPayment('token', 42), (e) => e.status === status);
  }
  reply = () => {
    throw Error('offline');
  };
  await assert.rejects(requestPayment('token', 42), (e) => e.status === 0);
  assert.doesNotMatch(fs.readFileSync('components/payments.tsx', 'utf8'), /status === 'success'/);
  console.log('Payments contract checks passed');
} finally {
  globalThis.fetch = original;
  if (previousMode === undefined) delete process.env.NEXT_PUBLIC_PAYMENT_MODE;
  else process.env.NEXT_PUBLIC_PAYMENT_MODE = previousMode;
  if (previousOrigins === undefined) delete process.env.NEXT_PUBLIC_PAYMENT_ALLOWED_ORIGINS;
  else process.env.NEXT_PUBLIC_PAYMENT_ALLOWED_ORIGINS = previousOrigins;
}
