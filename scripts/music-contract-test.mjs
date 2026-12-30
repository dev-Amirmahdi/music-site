// Contract checks exercise the actual TypeScript client with controlled HTTP responses.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const loaded = { exports: {} };
  cache.set(file, loaded);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  vm.runInThisContext('(function(require,loaded,exports){' + code + '\n})', { filename: file })(
    (name) =>
      name.startsWith('.') ? load(path.resolve(path.dirname(file), name + '.ts')) : require(name),
    loaded,
    loaded.exports,
  );
  return loaded.exports;
}
const music = load(fileURLToPath(new URL('../lib/music.ts', import.meta.url)));
const originalFetch = globalThis.fetch;
const calls = [];
let respond;
globalThis.fetch = async (url, options) => {
  calls.push({ url, options });
  return respond(url, options);
};
const ok = (value) => Response.json({ isSuccess: true, value, errors: [] });
const dto = {
  id: 42,
  title: 'Track',
  artist: null,
  imageUrl: '/uploads/cover.jpg',
  musicUrl: '/api/v1/Media/42/file',
  duration: '00:03:05',
  isPremium: false,
  isFavorite: true,
  isPay: false,
  price: 0,
};
try {
  respond = () =>
    ok({ items: [dto], paging: { currentPage: 2, take: 12, totalPage: 3, totalItem: 25 } });
  const result = await music.getMusic(2, 'artist name', 'test-token');
  assert.equal(calls.at(-1).url, '/api/backend/Music?Page=2&Take=12&Search=artist+name');
  assert.equal(calls.at(-1).options.headers.Authorization, 'Bearer test-token');
  assert.equal(result.items[0].duration, '۰۳:۰۵');
  assert.equal(result.items[0].previewUrl, '/api/media/music/42/file');
  assert.equal(result.items[0].coverUrl, '/api/media/uploads/cover.jpg');
  assert.equal(result.items[0].artist, '');
  assert.equal(result.items[0].download320Url, undefined);
  assert.equal(result.items[0].isPay, false);
  assert.equal(
    music.mapMusic({
      ...dto,
      isPremium: true,
      isPay: true,
      musicUrl: 'https://cdn.example/demo.mp3',
    }).previewUrl,
    '/api/media/music/42/file',
  );
  assert.equal(
    music.mapPremium({ ...dto, isPay: true, musicUrl: 'https://cdn.example/demo.mp3' }, '1')
      .previewUrl,
    '/api/media/music/42/file',
  );
  assert.equal(result.paging.totalItem, 25);
  respond = () => Response.json({ isSuccess: false, value: null, errors: ['Rejected'] });
  await assert.rejects(music.getMusic(), /Rejected/);
  respond = () => Response.json({ errors: { title: ['Invalid'] } }, { status: 400 });
  await assert.rejects(music.getMusic(), /Invalid/);
  respond = () => ok(null);
  await assert.rejects(music.getMusic(), (error) => error.status === 502);
  respond = () => ok({ items: null, paging: { currentPage: 1, totalPage: 1, totalItem: 0 } });
  assert.equal((await music.getMusic()).items.length, 0);
  respond = (url) =>
    ok({
      items: [{ ...dto, id: url.includes('Page=2') ? 43 : 42 }],
      paging: { currentPage: url.includes('Page=2') ? 2 : 1, totalPage: 2, totalItem: 2 },
    });
  assert.equal((await music.getFavorites('test-token')).length, 2);
  respond = () => ok({ items: [], paging: {} });
  await assert.rejects(music.getMusic(), (error) => error.status === 502);
  respond = () => ok([dto]);
  await music.getMusicSection('latest', 4);
  assert.equal(calls.at(-1).url, '/api/backend/Music/latest?Take=4');
  await music.getMusicSection('popular', 6);
  assert.equal(calls.at(-1).url, '/api/backend/Music/popular?Take=6');
  const miniPodcastSignal = new AbortController().signal;
  respond = () =>
    ok([
      { ...dto, isPremium: true, price: 600000 },
      { ...dto, id: 43, isPremium: true, isPay: true, price: 300000 },
      { ...dto, id: 44 },
    ]);
  const miniPodcasts = await music.getMusicSection(
    'mini-podcast',
    100,
    'test-token',
    miniPodcastSignal,
  );
  assert.equal(calls.at(-1).url, '/api/backend/Music/mini-podcast?Take=100');
  assert.equal(calls.at(-1).options.headers.Authorization, 'Bearer test-token');
  assert.equal(calls.at(-1).options.signal, miniPodcastSignal);
  assert.deepEqual(
    miniPodcasts.map(({ id, isPremium, isPay, isFavorite, price, previewUrl }) => [
      id,
      isPremium,
      isPay,
      isFavorite,
      price,
      previewUrl,
    ]),
    [
      [42, true, false, true, 600000, '/api/media/music/42/file'],
      [43, true, true, true, 300000, '/api/media/music/43/file'],
      [44, false, false, true, 0, '/api/media/music/44/file'],
    ],
  );
  respond = () => ok([]);
  assert.deepEqual(await music.getMusicSection('mini-podcast', 100), []);
  respond = () => ok({ items: [dto] });
  await assert.rejects(music.getMusicSection('mini-podcast', 100), (error) => error.status === 502);
  // Archive ranking/search operate across the full set before slicing pages.
  const ranked = Array.from({ length: 25 }, (_, i) => ({
    ...dto,
    id: i + 1,
    title: i === 24 ? 'كیان' : `Track ${i + 1}`,
    isPremium: i % 2 === 0,
  }));
  respond = (url) => {
    if (url.includes('/latest?') || url.includes('/popular?')) return ok([...ranked].reverse());
    const page = Number(new URL(url, 'http://test').searchParams.get('Page'));
    return ok({
      items: ranked.slice((page - 1) * 12, page * 12),
      paging: { currentPage: page, take: 12, totalPage: 3, totalItem: 25 },
    });
  };
  const rankedPage = await music.getArchiveMusic(2, '', 'popular', 'test-token');
  assert.equal(rankedPage.items[0].id, 15);
  assert.equal(rankedPage.items.length, 10);
  assert.equal(rankedPage.paging.totalItem, 25);
  assert.equal(rankedPage.paging.totalPage, 3);
  assert.equal(calls.at(-1).url, '/api/backend/Music/popular?Take=25');
  assert.equal(calls.at(-1).options.headers.Authorization, 'Bearer test-token');
  const customRankedPage = await music.getArchiveMusic(2, '', 'popular', undefined, undefined, 5);
  assert.equal(customRankedPage.items[0].id, 20);
  assert.equal(customRankedPage.items.length, 5);
  assert.equal(customRankedPage.paging.totalPage, 5);
  const highlights = await music.getPremiumHighlights('test-token');
  assert.equal(highlights.length, 13);
  assert.equal(highlights[0].id, 25);
  assert.equal(highlights.at(-1).id, 1);
  assert.ok(highlights.every((track) => track.isPremium && track.source === 'music-v1'));
  assert.equal(highlights[0].duration, '۰۳:۰۵');
  assert.equal(calls.at(-1).url, '/api/backend/Music/latest?Take=25');
  const searchedRank = await music.getArchiveMusic(1, 'کیان', 'latest');
  assert.equal(searchedRank.items[0].id, 25);
  assert.equal(searchedRank.paging.totalItem, 1);
  const exclusivePage = await music.getArchiveMusic(2, '', 'exclusive');
  assert.equal(exclusivePage.paging.totalItem, 13);
  assert.equal(exclusivePage.items[0].id, 21);
  assert.equal(exclusivePage.items.length, 3);
  assert.equal(exclusivePage.items[0].source, 'music-v1');
  const emptyRank = await music.getArchiveMusic(1, 'missing', 'popular');
  assert.equal(emptyRank.items.length, 0);
  assert.equal(emptyRank.paging.totalPage, 0);
  assert.equal(music.parseArchiveFilter('unexpected'), 'all');
  assert.equal(music.parseArchiveFilter('exclusive'), 'exclusive');
  await music.getArchiveMusic(2, 'artist', 'all');
  assert.equal(calls.at(-1).url, '/api/backend/Music?Page=2&Take=10&Search=artist');
  await music.getArchiveMusic(2, 'artist', 'all', undefined, undefined, 5);
  assert.equal(calls.at(-1).url, '/api/backend/Music?Page=2&Take=5&Search=artist');
  const abort = new AbortController();
  respond = (_url, options) => {
    assert.equal(options.signal, abort.signal);
    throw new DOMException('Aborted', 'AbortError');
  };
  abort.abort();
  await assert.rejects(music.getArchiveMusic(1, '', 'latest', undefined, abort.signal), {
    name: 'AbortError',
  });
  respond = () =>
    ok({
      items: [{ id: 77, title: 'Premium', musicUrl: '/demo.mp3', isPay: false }],
      paging: { currentPage: 2, totalPage: 2, totalItem: 13 },
    });
  const premiumPage = await music.getPremium(2);
  assert.equal(premiumPage.items[0].source, 'premium-v1');
  assert.equal(premiumPage.items[0].id, 77);
  assert.equal(calls.at(-1).url, '/api/backend/Music/premium?Page=2&Take=12');
  respond = () => ok(null);
  await music.setMusicFavorite(42, true, 'test-token');
  assert.equal(calls.at(-1).url, '/api/backend/Music/42/favorite');
  assert.equal(calls.at(-1).options.headers.Authorization, 'Bearer test-token');
  assert.equal(calls.at(-1).options.method, 'POST');
  assert.equal(calls.at(-1).options.body, undefined);
  await music.setMusicFavorite(42, false, 'test-token');
  assert.equal(calls.at(-1).options.method, 'DELETE');
  assert.equal(calls.at(-1).options.headers.Authorization, 'Bearer test-token');
  await music.countMusicPlay(42);
  assert.equal(calls.at(-1).url, '/api/backend/Music/42/play-count');
  assert.equal(calls.at(-1).options.method, 'POST');
  const premium = music.mapPremium(
    {
      title: 'Premium',
      artist: null,
      imageUrl: null,
      musicUrl: '/demo.mp3',
      id: 88,
      price: 50,
      isPay: false,
    },
    '1:0',
  );
  assert.equal(premium.id, 88);
  assert.equal(premium.isPay, false);
  assert.equal(premium.previewDurationSeconds, undefined);
  assert.notEqual(music.musicKey(premium), music.musicKey(music.mapPremium({ ...dto }, '1:1')));
  const premiumWithoutId = music.mapPremium(
    { title: 'Premium without ID', price: 50, isPay: false },
    '1:2',
  );
  assert.equal(premiumWithoutId.id, 0);
  assert.throws(
    () => music.mapPremium({ id: -2, title: 'Invalid', price: 50, isPay: false }, '1:3'),
    /شناسهٔ موسیقی ویژه/,
  );
  console.log(
    'Music contract checks passed: paths, auth, mapping, envelopes, paging, favorites, play count, premium IDs and purchase state.',
  );
} finally {
  globalThis.fetch = originalFetch;
}
