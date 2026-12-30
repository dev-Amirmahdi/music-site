import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');
function load(file) {
  const exported = {};
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  vm.runInNewContext(code, {
    exports: exported,
    setTimeout,
    clearTimeout,
    require: (name) => {
      if (name === '@/lib/toast') return load('lib/toast.ts');
      if (name === '@/lib/api') return load('lib/api.ts');
      return require(name);
    },
  });
  return exported;
}
const { createToastStore, TOAST_DURATION } = load('lib/toast.ts');
let now = 0,
  sequence = 0;
const tasks = new Map();
const schedule = (callback, delay) => {
  const id = ++sequence;
  tasks.set(id, { callback, at: now + delay });
  return id;
};
const cancel = (id) => tasks.delete(id);
const advance = (milliseconds) => {
  now += milliseconds;
  for (const [id, task] of [...tasks]) {
    if (task.at <= now) {
      tasks.delete(id);
      task.callback();
    }
  }
};
const store = createToastStore(schedule, cancel);
let changes = 0;
const unsubscribe = store.subscribe(() => changes++);
const first = store.notify('ذخیره شد', { variant: 'success' });
assert.equal(store.getSnapshot()[0].title, 'عملیات با موفقیت انجام شد');
assert.equal(store.notify('ذخیره شد', { variant: 'success' }), first);
assert.equal(store.getSnapshot().length, 1);
assert.equal(tasks.size, 1);
advance(2000);
assert.equal(store.notify('ذخیره شد', { variant: 'success' }), first);
advance(2999);
assert.equal(store.getSnapshot().length, 1);
advance(1);
assert.equal(
  store.getSnapshot().length,
  0,
  'duplicate notifications must not restart the five-second timer',
);
assert.equal(TOAST_DURATION, 5000);
const error = store.notify('خطا', { variant: 'error' });
assert.equal(store.getSnapshot()[0].title, 'انجام عملیات ناموفق بود');
const warning = store.notify('هشدار', { variant: 'warning', title: 'عنوان دلخواه' });
assert.equal(store.getSnapshot()[1].title, 'عنوان دلخواه');
store.notify('English and فارسی');
assert.equal(store.getSnapshot()[2].title, 'اطلاع‌رسانی');
store.dismiss(error);
assert.equal(store.getSnapshot().length, 2);
assert.equal(tasks.size, 2, 'close must clear only the matching timer');
store.dismiss(warning);
const isolated = createToastStore(schedule, cancel);
assert.equal(isolated.getSnapshot().length, 0, 'provider stores must be isolated');
store.dispose();
assert.equal(tasks.size, 0);
assert.equal(store.getSnapshot().length, 0);
unsubscribe();
assert.ok(changes > 0);
const { ToastCard } = load('components/toast-provider.tsx');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
for (const variant of ['success', 'error', 'warning', 'info']) {
  const html = renderToStaticMarkup(
    React.createElement(ToastCard, {
      entry: { id: 1, variant, title: 'عنوان فارسی', message: 'Track 128 — پیام فارسی' },
      onDismiss: () => {},
    }),
  );
  assert.ok(html.includes('aria-label="بستن اعلان"'));
  assert.ok(html.includes('dir="rtl"'));
  assert.ok(html.includes('dir="ltr"'));
  assert.ok(html.includes('Track ۱۲۸ — پیام فارسی'));
  assert.ok(html.includes(variant === 'error' ? 'role="alert"' : 'role="status"'));
  assert.ok(html.includes('5000ms'));
  assert.equal((html.match(/<svg/g) || []).length, 3, 'wave, variant and close are inline SVG');
  assert.ok(html.includes('platform-toast__progress'));
}
console.log(
  'PASS: five-second expiry, non-resetting duplicate prevention, close/cleanup, isolated stores, Persian titles, variants, SVGs, bidi and live-region markup.',
);
