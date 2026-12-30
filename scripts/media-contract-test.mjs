import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const { NextRequest } = require('next/server');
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
      name.startsWith('@/')
        ? load(path.join(root, name.slice(2) + '.ts'))
        : name.startsWith('.')
          ? load(path.resolve(path.dirname(file), name + '.ts'))
          : require(name),
    loaded,
    loaded.exports,
  );
  return loaded.exports;
}
const root = fileURLToPath(new URL('../', import.meta.url));
const session = load(path.join(root, 'app/api/media/session/route.ts'));
const publicMedia = load(path.join(root, 'app/api/media/[...path]/route.ts'));
const media = load(path.join(root, 'app/api/media/music/[id]/[kind]/route.ts'));
const client = load(path.join(root, 'lib/media.ts'));
const originalFetch = globalThis.fetch;
const originalBackend = process.env.BACKEND_URL;
const calls = [];
const sessionId = '00000000-0000-4000-8000-000000000001';
const otherSessionId = '00000000-0000-4000-8000-000000000002';
const request = (
  id,
  kind = 'file',
  cookie = '',
  query = '',
  marker = cookie ? sessionId : undefined,
) =>
  media.GET(
    new NextRequest(
      `https://website.example/api/media/music/${id}/${kind}${query}${marker ? (query ? '&' : '?') + 'session=' + marker : ''}`,
      {
        headers: { Range: 'bytes=100-131', ...(cookie ? { Cookie: cookie } : {}) },
      },
    ),
    { params: Promise.resolve({ id, kind }) },
  );
try {
  process.env.BACKEND_URL = 'https://backend.example/api/v1';
  let publicCalls = 0;
  let publicStatus = 200;
  let publicType = 'image/jpeg';
  let publicFile = 'cover.jpg';
  globalThis.fetch = async (url, options) => {
    publicCalls++;
    assert.equal(url.href, 'https://backend.example/uploads/' + publicFile);
    assert.equal(options.redirect, 'manual');
    assert.equal(options.headers.has('authorization'), false);
    assert.equal(options.headers.has('cookie'), false);
    assert.equal(options.headers.get('range'), 'bytes=0-1');
    return new Response(new Uint8Array([1, 2]), {
      status: publicStatus,
      headers: { 'Content-Type': publicType, 'Content-Range': 'bytes 0-1/2' },
    });
  };
  const publicRequest = (path) =>
    publicMedia.GET(
      new NextRequest('https://website.example/api/media/uploads/cover.jpg?ignored=1', {
        headers: { Range: 'bytes=0-1', Authorization: 'Bearer dummy', Cookie: 'dummy=value' },
      }),
      { params: Promise.resolve({ path }) },
    );
  for (const path of [
    ['api', 'v1', 'Media', '1', 'original'],
    ['uploads', '..', 'cover.jpg'],
    ['uploads', '%2e%2e', 'cover.jpg'],
    ['uploads', 'a/b.jpg'],
    ['uploads', '.hidden.jpg'],
  ])
    assert.equal((await publicRequest(path)).status, 400);
  for (const file of ['payload.html', 'payload.svg', 'file.json', 'cover.jpg.html'])
    assert.equal((await publicRequest(['uploads', file])).status, 415);
  assert.equal(publicCalls, 0);
  const publicImage = await publicRequest(['uploads', 'cover.jpg']);
  assert.equal(publicImage.status, 200);
  assert.equal(publicImage.headers.get('x-content-type-options'), 'nosniff');
  assert.match(publicImage.headers.get('content-security-policy'), /sandbox/);
  assert.deepEqual(new Uint8Array(await publicImage.arrayBuffer()), new Uint8Array([1, 2]));
  // Each supported family must keep streaming; MIME/extension agreement remains mandatory.
  for (const [file, type] of [
    ['cover.png', 'image/png'],
    ['cover.webp', 'image/webp'],
    ['cover.gif', 'image/gif'],
    ['cover.avif', 'image/avif'],
    ['track.mp3', 'audio/mpeg'],
    ['track.wav', 'audio/wav'],
    ['track.ogg', 'audio/ogg'],
    ['track.m4a', 'audio/mp4'],
    ['track.flac', 'audio/flac'],
    ['clip.mp4', 'video/mp4'],
    ['clip.webm', 'video/webm'],
  ]) {
    publicFile = file;
    publicType = type;
    publicStatus = 206;
    const response = await publicRequest(['uploads', file]);
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('content-type'), type);
    assert.equal(response.headers.get('content-range'), 'bytes 0-1/2');
    assert.equal((await response.arrayBuffer()).byteLength, 2);
  }
  publicFile = 'cover.jpg';
  publicStatus = 200;
  for (const type of [
    'text/html',
    'image/svg+xml',
    'application/json',
    'application/octet-stream',
  ]) {
    publicType = type;
    assert.equal((await publicRequest(['uploads', 'cover.jpg'])).status, 415);
  }
  publicType = 'image/jpeg';
  for (const status of [301, 302, 307, 308]) {
    publicStatus = status;
    assert.equal((await publicRequest(['uploads', 'cover.jpg'])).status, 502);
  }
  for (const status of [206, 401, 403, 416]) {
    publicStatus = status;
    const result = await publicRequest(['uploads', 'cover.jpg']);
    assert.equal(result.status, status);
    if (status === 416) assert.equal(result.headers.get('content-range'), 'bytes 0-1/2');
  }
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    const signed = options.headers.get('authorization') === 'Bearer test-token';
    const original = url.endsWith('/original');
    if (original && (!signed || url.includes('/3/')))
      return Response.json({ message: 'Purchase required' }, { status: signed ? 403 : 401 });
    return new Response(new Uint8Array(32), {
      status: 206,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': '32',
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes 100-131/${signed && url.includes('/4/') ? 70000000 : 2000000}`,
        'Cache-Control': 'public, max-age=86400',
      },
    });
  };
  const login = await session.POST(
    new NextRequest('https://website.example/api/media/session', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-token', 'X-Media-Session': sessionId },
    }),
  );
  assert.equal(login.status, 204);
  const cookie = login.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=strict/i);
  assert.match(cookie, /Secure/i);
  assert.match(cookie, /Path=\/api\/media\/music/i);
  assert.equal(
    (
      await session.POST(
        new NextRequest('https://website.example/api/media/session', { method: 'POST' }),
      )
    ).status,
    401,
  );
  const cookieHeader = cookie.split(';')[0];
  assert.match(
    (await request('4', 'file', cookieHeader, '', null)).headers.get('content-range'),
    /\/2000000$/,
  );
  assert.match(
    (await request('4', 'file', cookieHeader, '', otherSessionId)).headers.get('content-range'),
    /\/2000000$/,
  );
  const guest = await request('4');
  assert.match(guest.headers.get('content-range'), /\/2000000$/);
  assert.equal(calls.at(-1).options.headers.has('authorization'), false);
  const purchased = await request('4', 'file', cookieHeader);
  assert.equal(purchased.status, 206);
  assert.match(purchased.headers.get('content-range'), /\/70000000$/);
  assert.equal(calls.at(-1).url, 'https://backend.example/api/v1/Media/4/file');
  assert.equal(calls.at(-1).options.headers.get('range'), 'bytes=100-131');
  assert.equal(calls.at(-1).options.cache, 'no-store');
  assert.match(purchased.headers.get('cache-control'), /private.*no-store/);
  assert.equal(purchased.headers.get('vary'), 'Cookie');
  const download = await request('4', 'original', cookieHeader, '?download=1');
  assert.match(download.headers.get('content-disposition'), /attachment/);
  assert.equal(calls.at(-1).url, 'https://backend.example/api/v1/Media/4/original');
  assert.equal((await request('4', 'original')).status, 401);
  const denied = await request('3', 'original', cookieHeader, '?download=1');
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.has('content-disposition'), false);
  assert.equal((await denied.json()).message, 'Purchase required');
  assert.match(
    (await request('3', 'file', cookieHeader)).headers.get('content-range'),
    /\/2000000$/,
  );
  const count = calls.length;
  assert.equal((await request('9007199254740992')).status, 400);
  assert.equal((await request('4', 'admin')).status, 400);
  assert.equal(calls.length, count);
  globalThis.fetch = async () =>
    new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */1000' } });
  const invalidRange = await request('4', 'file', cookieHeader);
  assert.equal(invalidRange.status, 416);
  assert.equal(invalidRange.headers.get('content-range'), 'bytes */1000');
  globalThis.fetch = async () =>
    new Response(null, { status: 302, headers: { Location: 'https://another.example' } });
  assert.equal((await request('4')).status, 502);
  globalThis.fetch = async () => {
    throw Error('offline');
  };
  assert.equal((await request('4')).status, 502);
  delete process.env.BACKEND_URL;
  assert.equal((await request('4')).status, 503);
  const logout = await session.DELETE(
    new NextRequest('https://website.example/api/media/session', {
      method: 'DELETE',
      headers: { 'X-Media-Session': sessionId },
    }),
  );
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/i);

  const clientCalls = [];
  globalThis.fetch = async (url, options) => {
    clientCalls.push({ url, options });
    return new Response(null, { status: 204 });
  };
  await Promise.all([
    client.syncMediaSession('old-token', sessionId),
    client.syncMediaSession('new-token', sessionId),
    client.syncMediaSession(undefined, sessionId),
  ]);
  assert.deepEqual(
    clientCalls.map((c) => c.options.method),
    ['POST', 'POST', 'DELETE'],
  );
  assert.equal(clientCalls[1].options.headers.Authorization, 'Bearer new-token');
  assert.equal(clientCalls[1].options.headers['X-Media-Session'], sessionId);
  await assert.rejects(client.syncMediaSession('token'), (error) => error.status === 401);
  assert.equal(client.musicMediaUrl(4), '/api/media/music/4/file');
  assert.equal(client.musicMediaUrl(4, 'original'), '/api/media/music/4/original');
  assert.equal(
    client.musicMediaUrl(4, 'file', sessionId),
    '/api/media/music/4/file?session=' + sessionId,
  );
  assert.throws(() => client.musicMediaUrl(0));
  globalThis.fetch = async () => Response.json({ message: 'Purchase required' }, { status: 403 });
  await assert.rejects(
    client.checkMediaAccess('/api/media/music/3/original'),
    (error) => error.status === 403,
  );
  globalThis.fetch = async () => new Response(new Uint8Array(1), { status: 206 });
  await client.checkMediaAccess('/api/media/music/4/original');
  console.log(
    'Media contract checks passed: identity, backend selection, purchase enforcement, Range, private caching, download, logout and session ordering.',
  );
} finally {
  globalThis.fetch = originalFetch;
  if (originalBackend === undefined) delete process.env.BACKEND_URL;
  else process.env.BACKEND_URL = originalBackend;
}
