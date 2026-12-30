import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url),
  ts = require('typescript'),
  cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const loaded = { exports: {} };
  cache.set(file, loaded);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  vm.runInThisContext('(function(require,exports){' + code + '\n})')(
    (name) =>
      name.startsWith('.') ? load(path.resolve(path.dirname(file), name + '.ts')) : require(name),
    loaded.exports,
  );
  return loaded.exports;
}
const wallet = load('lib/wallet.ts'),
  original = globalThis.fetch;
let reply;
const calls = [];
globalThis.fetch = async (url, options) => {
  calls.push({ url, options });
  return reply();
};
const ok = (value) => Response.json({ isSuccess: true, value });
const previousPaymentMode = process.env.NEXT_PUBLIC_PAYMENT_MODE;
try {
  process.env.NEXT_PUBLIC_PAYMENT_MODE = 'sandbox';
  reply = () => ok({ balanceRial: 14800000 });
  assert.equal((await wallet.getWalletBalance('t')).balanceRial, 14800000);
  assert.equal(calls.at(-1).url, '/api/backend/Wallet/balance');
  assert.equal(calls.at(-1).options.headers.Authorization, 'Bearer t');
  assert.equal(calls.at(-1).options.cache, 'no-store');
  reply = () => ok({ items: null, paging: { currentPage: 2, totalPage: 3, totalItem: 21 } });
  await wallet.getWalletTransactions('t', 2, 10, 1);
  assert.equal(calls.at(-1).url, '/api/backend/Wallet/transactions?Page=2&Take=10&Type=1');
  await assert.rejects(wallet.getWalletTransactions('t', 1, 10, 3));
  await assert.rejects(wallet.getWalletTransactions('t', 0));
  const uuid = '12345678-1234-4234-8234-123456789abc';
  reply = () =>
    ok({
      orderId: 4,
      paymentId: 5,
      amountRial: 100000,
      paymentUrl: 'https://sandbox.zarinpal.com/pg/StartPay/test',
    });
  await wallet.depositWallet('t', 100000, uuid);
  assert.equal(calls.at(-1).url, '/api/backend/Wallet/deposit');
  reply = () =>
    ok({ orderId: 4, paymentId: 5, amountRial: 100000, paymentUrl: 'https://unknown.example/pay' });
  await assert.rejects(wallet.depositWallet('t', 100000, uuid));
  reply = () =>
    ok({
      orderId: 4,
      paymentId: 5,
      amountRial: 100000,
      paymentUrl: 'https://sandbox.zarinpal.com/pg/StartPay/test',
    });
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), { amountRial: 100000, requestId: uuid });
  await wallet.depositWallet('t', 100000, uuid);
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), { amountRial: 100000, requestId: uuid });
  await assert.rejects(wallet.depositWallet('t', -1, uuid));
  await assert.rejects(wallet.depositWallet('t', 100, 'bad'));
  reply = () =>
    ok({ orderId: 4, paymentId: 5, amountRial: 200000, paymentUrl: 'https://example.com' });
  await assert.rejects(wallet.depositWallet('t', 100000, uuid));
  reply = () =>
    ok({ orderId: 4, paymentId: 5, amountRial: 100000, paymentUrl: 'javascript:alert(1)' });
  await assert.rejects(wallet.depositWallet('t', 100000, uuid));
  reply = () =>
    ok({ orderId: 4, walletTransactionId: 9, amountRial: 100000, balanceAfterRial: 400000 });
  assert.equal((await wallet.payWithWallet('t', 4)).balanceAfterRial, 400000);
  assert.equal(calls.at(-1).url, '/api/backend/Wallet/pay');
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), { orderId: 4 });
  await assert.rejects(wallet.payWithWallet('t', 5));
  for (const status of [400, 401, 403, 500]) {
    reply = () => Response.json({ isSuccess: false, errors: ['rejected'] }, { status });
    await assert.rejects(wallet.getWalletBalance('t'), (e) => e.status === status);
  }
  reply = () => Response.json({ isSuccess: false, errors: ['not enough'] });
  await assert.rejects(wallet.payWithWallet('t', 4), /not enough/);
  reply = () => ok(null);
  await assert.rejects(wallet.getWalletBalance('t'));
  reply = () => ok({ balanceRial: -1 });
  await assert.rejects(wallet.getWalletBalance('t'));
  reply = () => ok({ items: [], paging: {} });
  await assert.rejects(wallet.getWalletTransactions('t'));
  reply = () => {
    throw Error('offline');
  };
  await assert.rejects(wallet.getWalletBalance('t'), (e) => e.status === 0);
  const c = new AbortController();
  c.abort();
  reply = () => {
    throw new DOMException('Aborted', 'AbortError');
  };
  await assert.rejects(wallet.getWalletBalance('t', c.signal), (e) => e.name === 'AbortError');
  assert.equal(wallet.parseRial('۱۲۳۴۵'), 12345);
  assert.equal(wallet.parseRial('١٢٣٤٥'), 12345);
  for (const value of ['', '0', '-1', '1.5', '1e3', '9007199254740992'])
    assert.throws(() => wallet.parseRial(value));
  console.log('Wallet contract checks passed');
} finally {
  globalThis.fetch = original;
  if (previousPaymentMode === undefined) delete process.env.NEXT_PUBLIC_PAYMENT_MODE;
  else process.env.NEXT_PUBLIC_PAYMENT_MODE = previousPaymentMode;
}
