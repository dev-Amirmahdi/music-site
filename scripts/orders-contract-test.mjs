import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('lib/orders.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const loaded = { exports: {} };
vm.runInThisContext('(function(exports){' + code + '\n})')(loaded.exports);
const { getOrders, getOrder, getPurchaseSummary } = loaded.exports;
const original = globalThis.fetch;
let reply;
const calls = [];
globalThis.fetch = async (url, options) => {
  calls.push({ url, options });
  return reply(url, options);
};
const ok = (value) => Response.json({ isSuccess: true, value });
try {
  const summaryOrders = [
    { id: 1, type: 'Purchase', status: 'Paid', totalAmountRial: 90000 },
    { id: 2, type: 'WalletDeposit', status: 'Paid', totalAmountRial: 500000 },
    { id: 3, type: 1, status: 1, totalAmountRial: 70000 },
    { id: 4, type: 1, status: 2, totalAmountRial: 120000 },
    { id: 5, type: 'Purchase', status: 'Refunded', totalAmountRial: 30000 },
    { id: 6, type: 'Purchase', status: 'Cancelled', totalAmountRial: 40000 },
  ];
  reply = (url) => {
    const page = Number(new URL(url, 'http://fixture').searchParams.get('Page'));
    return ok({
      items: summaryOrders.slice((page - 1) * 3, page * 3),
      paging: { currentPage: page, totalPage: 2, totalItem: 6 },
    });
  };
  assert.deepEqual(await getPurchaseSummary('summary-token'), {
    totalPaidRial: 210000,
    purchaseCount: 2,
  });
  assert.equal(calls.at(-1).url, '/api/backend/Orders?Page=2&Take=50');
  assert.equal(calls.at(-1).options.headers.Authorization, 'Bearer summary-token');
  reply = () => ok({ items: [], paging: { totalPage: 0, totalItem: 0 } });
  assert.deepEqual(await getPurchaseSummary('token'), { totalPaidRial: 0, purchaseCount: 0 });
  reply = () => ok({ items: [summaryOrders[0]], paging: { totalPage: 2, totalItem: 2 } });
  await assert.rejects(getPurchaseSummary('token'), /فهرست سفارش‌ها تغییر/);
  reply = () => ok({ items: [], paging: { totalPage: 1, totalItem: 2 } });
  await assert.rejects(getPurchaseSummary('token'), /کامل نیست/);
  reply = () =>
    ok({
      items: [{ ...summaryOrders[0], totalAmountRial: Number.MAX_SAFE_INTEGER + 1 }],
      paging: { totalPage: 1, totalItem: 1 },
    });
  await assert.rejects(getPurchaseSummary('token'), /مبلغ سفارش/);
  const summaryAbort = new AbortController();
  summaryAbort.abort();
  reply = (_url, options) => {
    assert.equal(options.signal, summaryAbort.signal);
    throw new DOMException('Aborted', 'AbortError');
  };
  await assert.rejects(getPurchaseSummary('token', summaryAbort.signal), { name: 'AbortError' });
  reply = () => ok({ items: null, paging: { currentPage: 2, totalPage: 3, totalItem: 21 } });
  const page = await getOrders('token', 2, 10);
  assert.equal(page.items, null);
  assert.equal(calls.at(-1).url, '/api/backend/Orders?Page=2&Take=10');
  assert.equal(calls.at(-1).options.headers.Authorization, 'Bearer token');
  assert.equal(calls.at(-1).options.cache, 'no-store');
  reply = () =>
    ok({
      id: 42,
      totalAmountRial: 100000,
      details: [{ id: 1, quantity: 2, unitPriceRial: 50000, lineTotalRial: 100000 }],
    });
  assert.equal((await getOrder('token', 42)).totalAmountRial, 100000);
  assert.equal(calls.at(-1).url, '/api/backend/Orders/42');
  await assert.rejects(getOrder('token', -1));
  await assert.rejects(getOrders('token', 0));
  reply = () => ok({ id: 43 });
  await assert.rejects(getOrder('token', 42), (e) => e.status === 502);
  for (const status of [401, 403, 404]) {
    reply = () => Response.json({ isSuccess: false }, { status });
    await assert.rejects(getOrder('token', 42), (e) => e.status === status);
  }
  reply = () => Response.json({ isSuccess: false, errors: ['rejected'] });
  await assert.rejects(getOrders('token'), /rejected/);
  reply = () => ok(null);
  await assert.rejects(getOrders('token'), (e) => e.status === 502);
  reply = () => ok({ items: [], paging: {} });
  await assert.rejects(getOrders('token'), (e) => e.status === 502);
  reply = () => {
    throw Error('offline');
  };
  await assert.rejects(getOrders('token'), (e) => e.status === 0);
  const controller = new AbortController();
  controller.abort();
  reply = () => {
    throw new DOMException('Aborted', 'AbortError');
  };
  await assert.rejects(
    getOrders('token', 1, 10, controller.signal),
    (e) => e.name === 'AbortError',
  );
  for (const file of [
    'components/profile-pages.tsx',
    'components/payments.tsx',
    'components/orders.tsx',
  ])
    assert.doesNotMatch(
      fs.readFileSync(file, 'utf8'),
      /order\/(getOrdersForUser|getDeliveryMethods|createOrder)/,
    );
  console.log('Orders contract checks passed');
} finally {
  globalThis.fetch = original;
}
