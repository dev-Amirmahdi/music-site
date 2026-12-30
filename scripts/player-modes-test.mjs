import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const code = ts.transpileModule(
  fs.readFileSync(new URL('../lib/playback-order.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } },
).outputText;
const context = { exports: {} };
vm.runInNewContext(code, context);
const { nextPlaylistIndex: next } = context.exports;
assert.equal(next(3, 0, 1, false, 'off'), 1);
assert.equal(next(3, 2, 1, false, 'off'), null);
assert.equal(next(3, 0, -1, false, 'off'), null);
assert.equal(next(3, 2, 1, false, 'all'), 0);
assert.equal(next(3, 0, -1, false, 'all'), 2);
assert.equal(next(1, 0, 1, true, 'all'), 0);
assert.equal(next(1, 0, 1, true, 'off'), null);
assert.equal(next(0, -1, 1, true, 'all'), null);
// Repeat-one repeats on ended, but manual Next must still change songs.
assert.equal(next(3, 1, 1, false, 'one'), 2);
for (let current = 0; current < 8; current++) {
  const selected = new Set();
  for (let slot = 0; slot < 7; slot++) {
    const result = next(8, current, 1, true, 'off', () => slot / 7);
    assert.notEqual(result, current);
    assert.ok(result >= 0 && result < 8);
    selected.add(result);
  }
  assert.equal(selected.size, 7);
}
// Exercise the real audio-ended callback without audio output or live API writes.
const providerFile = fs.readFileSync(
  new URL('../components/providers.tsx', import.meta.url),
  'utf8',
);
const providerAst = ts.createSourceFile(
  'providers.tsx',
  providerFile,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
let initializer;
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(providerAst) === 'startAudio')
    initializer = node.initializer.getText(providerAst);
  ts.forEachChild(node, visit);
}
visit(providerAst);
assert.ok(initializer);
const audio = { current: null };
const playerRef = { current: { volume: 0.8, repeatMode: 'one' } };
const advances = [];
let plays = 0;
let rejectPlay = false;
let rejectSession = false;
let pendingBuffering = null;
const bufferingTimer = { current: null };
const clearBufferingTimer = () => {
  pendingBuffering = null;
  bufferingTimer.current = null;
};
const fakeAudio = class {
  currentTime = 9;
  play() {
    plays++;
    return rejectPlay ? Promise.reject(new Error('Synthetic play denial')) : Promise.resolve();
  }
};
const audioCode = ts.transpileModule(`const startAudio = ${initializer};`, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const start = vm.runInNewContext(`${audioCode}\nstartAudio`, {
  useCallback: (fn) => fn,
  audio,
  playerRef,
  playbackHistory: { current: [] },
  musicKey: (track) => String(track.id),
  musicMediaUrl: () => '/fixture-audio',
  prepareMediaSession: async () => {
    if (rejectSession) throw new Error('Synthetic media session failure');
    return undefined;
  },
  release: () => {},
  audioRequest: { current: 1 },
  setPlayer: (update) => {
    playerRef.current = update(playerRef.current);
  },
  Audio: fakeAudio,
  limit: { current: undefined },
  advancePlayback: { current: (offset) => advances.push(offset) },
  notify: () => {},
  countMusicPlay: async () => {},
  process: { env: { NEXT_PUBLIC_ENABLE_DEMO_DATA: 'false' } },
  clearBufferingTimer,
  bufferingTimer,
  BUFFERING_INDICATOR_DELAY_MS: 300,
  setTimeout: (callback) => {
    pendingBuffering = callback;
    return 1;
  },
});
await start({ id: 1, previewUrl: '/fixture-audio' }, []);
const instance = audio.current;
assert.equal(playerRef.current.isLoading, true);
instance.onloadedmetadata();
assert.equal(playerRef.current.isLoading, true, 'Metadata alone must not hide the loading state');
instance.onplaying();
assert.equal(playerRef.current.isLoading, false);
assert.equal(playerRef.current.isPlaying, true);
instance.paused = false;
instance.onwaiting();
assert.equal(playerRef.current.isLoading, false, 'Brief buffering must not show loading');
assert.ok(pendingBuffering, 'Buffering should schedule the loading indicator');
pendingBuffering();
assert.equal(playerRef.current.isLoading, true);
instance.onplaying();
instance.onpause();
assert.equal(playerRef.current.isLoading, false);
instance.onerror();
assert.equal(playerRef.current.isPlaying, false);
assert.equal(playerRef.current.isLoading, false);
instance.onended();
assert.equal(instance.currentTime, 0);
assert.equal(plays, 2);
assert.equal(advances.length, 0);
playerRef.current.repeatMode = 'all';
instance.onended();
assert.deepEqual(advances, [1]);
playerRef.current.repeatMode = 'off';
instance.onended();
assert.deepEqual(advances, [1, 1]);
audio.current = null;
instance.onended();
assert.equal(advances.length, 2);

rejectSession = true;
await start({ id: 2, previewUrl: '/fixture-audio' }, []);
assert.equal(playerRef.current.isLoading, false, 'Session failure must clear loading');
rejectSession = false;
rejectPlay = true;
await start({ id: 2, previewUrl: '/fixture-audio' }, []);
assert.equal(playerRef.current.isLoading, false, 'Rejected play must clear loading');
assert.equal(playerRef.current.isPlaying, false);

console.log(
  'Player order checks passed: sequential boundaries, repeat-all wrap, manual next with repeat-one, single/empty queues, shuffle excludes current and reaches every other track.',
);
