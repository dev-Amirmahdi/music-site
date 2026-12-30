import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import ts from 'typescript';

function load(file, globals = {}, imports = {}) {
  const exported = {};
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText,
    {
      exports: exported,
      Uint8Array,
      ...globals,
      require: (name) => {
        assert.ok(Object.hasOwn(imports, name), `Unexpected import: ${name}`);
        return imports[name];
      },
    },
  );
  return exported;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const nativeCrypto = {
  randomUUID() {
    assert.equal(this, nativeCrypto);
    return 'native-uuid-result';
  },
};
assert.equal(load('lib/uuid.ts', { crypto: nativeCrypto }).createUuid(), 'native-uuid-result');

const httpCrypto = {
  getRandomValues(bytes) {
    assert.equal(this, httpCrypto);
    return webcrypto.getRandomValues(bytes);
  },
};
assert.equal(httpCrypto.randomUUID, undefined);
const uuid = load('lib/uuid.ts', { crypto: httpCrypto });
const generated = new Set(Array.from({ length: 100 }, () => uuid.createUuid()));
assert.equal(generated.size, 100);
for (const value of generated) assert.match(value, uuidPattern);

assert.equal(
  load('lib/uuid.ts', { crypto: { getRandomValues: (bytes) => bytes.fill(255) } }).createUuid(),
  'ffffffff-ffff-4fff-bfff-ffffffffffff',
);
for (const crypto of [undefined, {}]) {
  assert.throws(() => load('lib/uuid.ts', { crypto }).createUuid(), /تولید شناسه/);
}

const storage = () => {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
};
const localStorage = storage();
const sessionStorage = storage();
const auth = load(
  'lib/auth.ts',
  { atob, localStorage, sessionStorage },
  {
    './uuid': uuid,
    './profile': {
      getProfile: () => {
        throw new Error('Profile is outside the UUID test');
      },
    },
  },
);
const tokens = {
  accessToken: `test.${Buffer.from(JSON.stringify({ sub: 'test-user' })).toString('base64url')}.test`,
  refreshToken: 'synthetic-refresh-token',
  accessTokenExpiresAtUtc: '2030-01-01T00:00:00Z',
  refreshTokenExpiresAtUtc: '2030-02-01T00:00:00Z',
};
const user = auth.userFromTokens(tokens, 'synthetic@example.test', false);
assert.match(user.sessionId, uuidPattern);
assert.equal(user.token, tokens.accessToken);
auth.saveSession(user);
assert.equal(auth.loadSession().sessionId, user.sessionId);

const legacy = { ...user, rememberMe: true };
delete legacy.sessionId;
sessionStorage.removeItem('user_token');
localStorage.setItem('user_token', JSON.stringify(legacy));
const migrated = auth.loadSession();
assert.match(migrated.sessionId, uuidPattern);
assert.equal(migrated.refreshToken, tokens.refreshToken);
assert.equal(auth.loadSession().sessionId, migrated.sessionId);
console.log(
  'UUID checks passed: native and HTTP fallback, v4 bits, uniqueness, unsupported crypto, login session creation and stored-session migration.',
);
