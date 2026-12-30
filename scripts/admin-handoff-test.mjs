import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');
function load(file, window) {
  const exported = {};
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  vm.runInNewContext(code, {
    exports: exported,
    atob,
    Uint8Array,
    TextDecoder,
    URL,
    URLSearchParams,
    Date,
    process: { env: {} },
    window,
  });
  return exported;
}
const site = load(fileURLToPath(new URL('../lib/admin.ts', import.meta.url)));
const token = (claims) =>
  'test.' +
  Buffer.from(
    JSON.stringify({
      sub: 'admin-1',
      name: 'مدیر نمونه',
      exp: Math.floor(Date.now() / 1000) + 3600,
      ...claims,
    }),
  ).toString('base64url') +
  '.test';
const user = (claims) => ({ token: token(claims) });
const keys = [
  'role',
  'roles',
  'http://schemas.microsoft.com/ws/2008/06/identity/claims/role',
  'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/role',
];
for (const key of keys) {
  const account = user({ [key]: key === 'roles' ? ['user', 'Admin'] : 'Admin' });
  assert.equal(site.isAdminUser(account), true);
  const target = new URL(site.adminHandoffUrl(account, 'http://localhost:5199'));
  assert.equal(target.origin, 'http://localhost:5199');
  assert.equal(target.search, '');
  assert.equal(new URLSearchParams(target.hash.slice(1)).get('access_token'), account.token);
}
assert.equal(site.adminHandoffUrl(user({ role: 'user' }), 'http://localhost:5199'), null);
assert.equal(site.adminHandoffUrl(user({ role: 'Admin', exp: 1 }), 'http://localhost:5199'), null);
assert.equal(site.adminHandoffUrl({ token: 'invalid' }, 'http://localhost:5199'), null);
assert.equal(site.adminHandoffUrl(user({ role: 'Admin' }), 'javascript:alert(1)'), null);
assert.equal(
  site.adminHandoffUrl(user({ role: 'Admin' }), 'http://name:secret@localhost:5199'),
  null,
);
// Profile role IDs, not JWT role names, govern the dropdown entry.
assert.equal(
  site.adminPanelMenuUrl(user({ role: 'Admin' }), [{ id: 0 }], 'http://localhost:5199'),
  null,
);
assert.equal(site.adminPanelMenuUrl(user({ role: 'Admin' }), null, 'http://localhost:5199'), null);
assert.equal(site.adminPanelMenuUrl(user({ role: 'Admin' }), [], 'http://localhost:5199'), null);
assert.equal(
  site.adminPanelMenuUrl(user({ role: 'Admin' }), [{ id: 2 }], 'http://localhost:5199'),
  null,
);
assert.ok(site.adminPanelMenuUrl(user({ role: 'User' }), [{ id: 1 }], 'http://localhost:5199'));
assert.ok(site.adminPanelMenuUrl(user({}), [{ id: 0 }, { id: 1 }], 'http://localhost:5199'));
const adminProject = process.argv[2];
if (adminProject) {
  const account = user({ role: 'Admin' });
  const window = {
    location: {
      hash: new URL(site.adminHandoffUrl(account, 'http://localhost:5199')).hash,
      pathname: '/',
      search: '',
    },
    history: {
      replaceState(_state, _title, url) {
        window.location.hash = '';
        window.cleanedUrl = url;
      },
    },
  };
  const panel = load(path.resolve(adminProject, 'src/lib/admin-auth.ts'), window);
  assert.equal(panel.readAdminHandoff().token, account.token);
  const renewable = {
    ...account,
    sessionId: 'test-session',
    refreshToken: 'test-refresh',
    userName: 'Admin',
    displayName: 'Admin',
    accessTokenExpiresAtUtc: new Date(Date.now() + 3600000).toISOString(),
    refreshTokenExpiresAtUtc: new Date(Date.now() + 86400000).toISOString(),
    rememberMe: false,
  };
  const browserSite = load(fileURLToPath(new URL('../lib/admin.ts', import.meta.url)), {
    location: { origin: 'http://localhost:3000' },
  });
  const renewableUrl = new URL(browserSite.adminHandoffUrl(renewable, 'http://localhost:5199'));
  const previousHash = window.location.hash;
  window.location.hash = renewableUrl.hash;
  assert.equal(panel.readAdminHandoff().renewal.refreshToken, 'test-refresh');
  assert.equal(panel.readAdminHandoff().renewal.rememberMe, false);
  assert.equal(panel.readAdminHandoff().sourceOrigin, 'http://localhost:3000');
  window.location.hash = previousHash;
  assert.equal(panel.readAdminHandoff().token, account.token); // StrictMode replays initialization.
  assert.notEqual(window.location.hash, '');
  panel.clearAdminHandoff();
  assert.equal(window.location.hash, '');
  assert.equal(window.cleanedUrl, '/');
  assert.equal(panel.getAdminSessionFromToken(token({ role: 'user' })), null);
  assert.equal(panel.getAdminSessionFromToken(token({ role: 'Admin', exp: 1 })), null);
  assert.equal(
    panel.getAdminSessionFromToken(
      token({
        role: 'Admin',
        sub: undefined,
        'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier': 'uri-id',
      }),
    ).user.id,
    'uri-id',
  );
}
console.log(
  'Admin handoff checks passed: roles, expired/non-admin rejection, URL construction' +
    (adminProject ? ', panel contract and StrictMode-safe initialization.' : '.'),
);
