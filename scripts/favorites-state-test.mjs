// Exercise the real shared handler and rendered controls without a live account or API writes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');

function implementation(file, name, bindings) {
  const source = ts.createSourceFile(
    file,
    fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  let definition;
  const visit = (node) => {
    if (node.name?.getText(source) === name) {
      if (ts.isVariableDeclaration(node) && node.initializer)
        definition = `const ${name} = ${node.initializer.getText(source)};`;
      else if (ts.isFunctionDeclaration(node)) definition = node.getText(source);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(definition, `Missing implementation: ${file}:${name}`);
  const code = ts.transpileModule(definition, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const jsx = (type, props) => ({ type, props });
  return vm.runInNewContext(`${code}\n${name}`, {
    Error,
    exports: {},
    require: (dependency) => {
      assert.equal(dependency, 'react/jsx-runtime');
      return { jsx, jsxs: jsx };
    },
    ...bindings,
  });
}

const persianDigits = implementation('lib/api.ts', 'persianDigits', {
  persianDigitMap: implementation('lib/api.ts', 'persianDigitMap', {}),
});

const track = {
  id: 42,
  source: 'music-v1',
  title: 'Test track',
  artist: 'Test artist',
  isFavorite: false,
};
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function fixture(overrides = {}) {
  const calls = [],
    notices = [];
  const state = {
    user: { token: 'synthetic-token' },
    authRef: { current: { token: 'synthetic-token' } },
    loadingFavorites: false,
    favoritesError: null,
    favorites: [],
    favoriteTracks: [],
    favoriteOverrides: {},
    favoritePending: [],
    favoriteOverridesRef: { current: new Map() },
    favoriteOverrideTracks: { current: new Map() },
    pendingFavorites: { current: new Set() },
    refreshes: 0,
    refreshFavorites: () => state.refreshes++,
    notify: (...args) => notices.push(args),
    setMusicFavorite: async (...args) => calls.push(args),
    ...overrides,
  };
  for (const key of ['favorites', 'favoriteTracks', 'favoriteOverrides', 'favoritePending']) {
    state['set' + key[0].toUpperCase() + key.slice(1)] = (value) => {
      state[key] = typeof value === 'function' ? value(state[key]) : value;
    };
  }
  return {
    state,
    calls,
    notices,
    toggle: implementation('components/providers.tsx', 'toggleFavorite', state),
  };
}

// Loading the catalog must not prevent a mutation or allow duplicate in-flight clicks.
const pending = deferred();
const loading = fixture({ loadingFavorites: true });
loading.state.setMusicFavorite = (...args) => {
  loading.calls.push(args);
  return pending.promise;
};
// Bind the deferred transport before extracting the handler.
loading.toggle = implementation('components/providers.tsx', 'toggleFavorite', loading.state);
const mutation = loading.toggle(track);
assert.equal(loading.calls.length, 1);
assert.deepEqual(Array.from(loading.calls[0]), [42, true, 'synthetic-token']);
assert.equal(loading.state.favoriteOverrides[42], true);
assert.ok(loading.state.favorites.includes(42));
assert.ok(loading.state.favoritePending.includes(42));
await loading.toggle(track);
assert.equal(loading.calls.length, 1);
pending.resolve();
await mutation;
assert.equal(loading.state.favoritePending.length, 0);

// A failed list read must use the track's API state, then retry the list after success.
const failedList = fixture({ favoritesError: 'Catalog unavailable' });
await failedList.toggle({ ...track, isFavorite: true });
assert.equal(failedList.calls[0][1], false);
assert.equal(failedList.state.favoriteOverrides[42], false);
assert.equal(failedList.state.refreshes, 1);

// Failed mutations roll back the optimistic heart/list and release the pending lock.
const rejected = fixture({
  loadingFavorites: true,
  setMusicFavorite: async () => {
    throw new Error('Favorite rejected');
  },
});
await rejected.toggle(track);
assert.equal(rejected.state.favoriteOverrides[42], false);
assert.equal(rejected.state.favorites.length, 0);
assert.equal(rejected.state.favoriteTracks.length, 0);
assert.equal(rejected.state.favoritePending.length, 0);
assert.equal(rejected.notices[0][0], 'Favorite rejected');
const guest = fixture({ user: null });
await guest.toggle(track);
assert.equal(guest.calls.length, 0);
assert.equal(guest.notices[0][1].variant, 'warning');

// Purchased premium IDs support the same favorite endpoint and optimistic state.
const purchased = fixture();
await purchased.toggle({ ...track, source: 'premium-v1', isPay: true });
assert.equal(purchased.calls.length, 1);
assert.equal(purchased.calls[0][0], 42);
assert.equal(purchased.state.favoriteOverrides[42], true);
for (const unavailable of [
  { ...track, source: 'premium-v1', isPay: false },
  { ...track, source: 'premium-v1', isPay: true, id: 0 },
]) {
  const blocked = fixture();
  await blocked.toggle(unavailable);
  assert.equal(blocked.calls.length, 0);
}
const premiumHeart = implementation('components/music-pages.tsx', 'FavoriteButton', {
  useApp: () => ({ ...purchased.state, toggleFavorite: () => {} }),
  Heart: () => null,
  persianDigits,
})({ remix: { ...track, source: 'premium-v1', isPay: true } });
assert.equal(premiumHeart.props['aria-pressed'], true);
assert.equal(premiumHeart.props.disabled, false);

function findControl(node, className) {
  if (!node || typeof node !== 'object') return undefined;
  if (node.props?.className?.split(' ').includes(className)) return node;
  const children = node.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const result = findControl(child, className);
    if (result) return result;
  }
}
function controls(state) {
  const bindings = {
    useApp: () => state,
    useState: () => [false, () => {}],
    useMemo: (factory) => factory(),
    createPlayerWaveform: implementation('components/shell.tsx', 'createPlayerWaveform', {
      PLAYER_WAVEFORM_BAR_COUNT: implementation(
        'components/shell.tsx',
        'PLAYER_WAVEFORM_BAR_COUNT',
        {},
      ),
    }),
    Image: 'img',
    persianDigits,
    I: () => null,
    PlaybackIcon: () => null,
    Heart: () => null,
    musicKey: (value) => String(value.id),
    formatTime: () => '00:00',
  };
  const card = implementation(
    'components/music-pages.tsx',
    'FavoriteButton',
    bindings,
  )({ remix: track });
  const player = implementation('components/shell.tsx', 'Player', bindings)();
  return [card, findControl(player, 'bottom-player__favorite')];
}
for (const listState of [{ loadingFavorites: true }, { favoritesError: 'Read failed' }]) {
  const state = {
    ...fixture(listState).state,
    toggleFavorite: () => {},
    player: { track, playlist: [track], volume: 0.8, currentTime: 0, duration: 0 },
  };
  for (const button of controls(state)) assert.equal(button.props.disabled, false);
  state.favoriteOverrides = { 42: true };
  for (const button of controls(state)) assert.equal(button.props['aria-pressed'], true);
  state.favoritePending = [42];
  for (const button of controls(state)) assert.equal(button.props.disabled, true);
}
console.log(
  'Favorites state checks passed: loading/error mutations, optimistic state, rollback, duplicate clicks, guest gate and card/player controls.',
);
