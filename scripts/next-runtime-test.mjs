// Requires npm run build. All backend traffic is isolated to the loopback fixture.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = fileURLToPath(new URL('../', import.meta.url));
const compressedBody = Buffer.from(
  JSON.stringify({ message: 'پاسخ آزمایشی', value: 'x'.repeat(2048) }),
);
const compressed = gzipSync(compressedBody);
const publicImage = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7foAAAAASUVORK5CYII=',
  'base64',
);
const compressedImage = gzipSync(publicImage);
const backend = http.createServer((request, response) => {
  const pathname = new URL(request.url, 'http://fixture').pathname;
  if (pathname === '/uploads/fixture.png') {
    response.writeHead(200, {
      'Content-Type': 'image/png',
      'Content-Encoding': 'gzip',
      'Content-Length': compressedImage.length,
    });
    response.end(compressedImage);
    return;
  }
  if (pathname === '/api/v1/compressed' || pathname === '/compressed') {
    response.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Encoding': 'gzip',
      'Content-Length': compressed.length,
    });
    response.end(compressed);
    return;
  }
  if (pathname === '/api/v1/Media/43/file') {
    response.writeHead(302, { Location: 'https://redirect.invalid/audio.mp3' });
    response.end();
    return;
  }
  if (pathname.startsWith('/api/v1/Media/42/')) {
    const token = request.headers.authorization;
    if (pathname.endsWith('/original') && token !== 'Bearer first-token') {
      response.writeHead(token ? 403 : 401);
      response.end();
      return;
    }
    const body = Buffer.from('0123456789|' + (token || 'anonymous'));
    const range = /^bytes=(\d+)-(\d+)$/.exec(request.headers.range || '');
    const start = range ? Number(range[1]) : 0;
    const end = range ? Number(range[2]) : body.length - 1;
    const selected = body.subarray(start, end + 1);
    response.writeHead(range ? 206 : 200, {
      'Content-Type': 'audio/mpeg',
      'Content-Length': selected.length,
      'Accept-Ranges': 'bytes',
      'Content-Disposition': 'inline; filename="fixture.mp3"',
      ...(range ? { 'Content-Range': `bytes ${start}-${end}/${body.length}` } : {}),
    });
    response.end(selected);
    return;
  }
  response.writeHead(404);
  response.end();
});
backend.listen(0, '127.0.0.1');
await once(backend, 'listening');
const portReservation = http.createServer();
portReservation.listen(0, '127.0.0.1');
await once(portReservation, 'listening');
const port = portReservation.address().port;
await new Promise((resolve) => portReservation.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const child = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)],
  {
    cwd: root,
    env: {
      ...process.env,
      BACKEND_URL: `http://127.0.0.1:${backend.address().port}/api/v1`,
      NODE_ENV: 'production',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  },
);
let logs = '';
for (const stream of [child.stdout, child.stderr])
  stream.on('data', (chunk) => {
    logs = (logs + chunk).slice(-6000);
  });
function read(pathname, headers = {}, method = 'GET') {
  return new Promise((resolve, reject) => {
    const request = http.request(
      origin + pathname,
      { method, headers, timeout: 10000 },
      (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('aborted', () => reject(new Error('Truncated response: ' + pathname)));
        response.on('error', reject);
        response.on('end', () =>
          resolve({
            status: response.statusCode,
            headers: response.headers,
            body: Buffer.concat(chunks),
          }),
        );
      },
    );
    request.on('error', reject);
    request.on('timeout', () => request.destroy(new Error('Request timed out: ' + pathname)));
    request.end();
  });
}
try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw new Error('Next server exited before becoming ready');
    try {
      ready = (await read('/')).status === 200;
    } catch {}
    if (ready) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(ready, 'Production server must start');
  const home = await read('/');
  assert.match(home.body.toString(), /data-scroll-behavior="smooth"/);
  const css = /href="([^\"]+\.css[^\"]*)"/.exec(home.body.toString())?.[1];
  assert.ok(css, 'Home must reference generated CSS');
  assert.equal((await read(css.replaceAll('&amp;', '&'))).status, 200);
  const imagePath = '/_next/image?url=%2Fapi%2Fmedia%2Fuploads%2Ffixture.png&w=640&q=';
  const optimizedImage = await read(imagePath + '75');
  assert.equal(optimizedImage.status, 200);
  assert.match(optimizedImage.headers['content-type'], /^image\//);
  assert.ok(optimizedImage.body.length > 0);
  assert.equal((await read(imagePath + '80')).status, 400);
  for (const route of [
    '/account/login',
    '/account/forgot-password',
    '/remixes',
    '/special-remixes',
    '/favorites',
    '/profile/information',
    '/profile/orders',
    '/profile/wallet',
    '/checkout',
    '/payments/callback?Authority=synthetic&Status=OK',
    '/aboutUs',
  ]) {
    assert.equal((await read(route)).status, 200, route + ' must render without a server error');
  }
  assert.equal((await read('/shop')).status, 404);
  assert.equal((await read('/basket')).status, 404);
  const register = await read('/account/register?returnUrl=%2Ffavorites');
  assert.equal(register.status, 307);
  assert.equal(register.headers.location, '/account/login?returnUrl=%2Ffavorites');
  const callback = await read('/api/v1/Payments/callback?Authority=synthetic&Status=OK');
  assert.equal(callback.status, 307);
  assert.match(callback.headers.location, /\/payments\/callback\?Authority=synthetic&Status=OK/);
  for (const pathname of ['/api/backend/compressed']) {
    const result = await read(pathname);
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, compressedBody, pathname + ' must preserve the decoded body');
    assert.equal(result.headers['content-encoding'], undefined);
    if (result.headers['content-length'])
      assert.equal(Number(result.headers['content-length']), result.body.length);
  }
  assert.equal((await read('/api/media/compressed')).status, 400);
  assert.equal((await read('/api/media/uploads/payload.svg')).status, 415);
  const uploadedImage = await read('/api/media/uploads/fixture.png');
  assert.equal(uploadedImage.status, 200);
  assert.deepEqual(uploadedImage.body, publicImage);
  assert.equal(uploadedImage.headers['content-encoding'], undefined);
  assert.equal(uploadedImage.headers['x-content-type-options'], 'nosniff');
  if (uploadedImage.headers['content-length'])
    assert.equal(Number(uploadedImage.headers['content-length']), publicImage.length);
  const first = '00000000-0000-4000-8000-000000000001';
  const second = '00000000-0000-4000-8000-000000000002';
  const cookies = [];
  for (const [session, token] of [
    [first, 'first-token'],
    [second, 'second-token'],
  ]) {
    const result = await read(
      '/api/media/session',
      { 'x-media-session': session, Authorization: 'Bearer ' + token },
      'POST',
    );
    assert.equal(result.status, 204);
    const cookie = result.headers['set-cookie'][0];
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=strict/i);
    assert.match(cookie, /Path=\/api\/media\/music/i);
    assert.equal(result.headers['x-middleware-set-cookie'], undefined);
    cookies.push(cookie.split(';')[0]);
  }
  const Cookie = cookies.join('; ');
  const signed = await read('/api/media/music/42/file?session=' + first, { Cookie });
  assert.equal(signed.body.toString(), '0123456789|Bearer first-token');
  assert.match(signed.headers['cache-control'], /private.*no-store/);
  assert.ok(signed.headers.vary.split(',').some((name) => name.trim().toLowerCase() === 'cookie'));
  const anonymous = await read('/api/media/music/42/file', { Cookie });
  assert.equal(anonymous.body.toString(), '0123456789|anonymous');
  assert.equal((await read('/api/media/music/42/original')).status, 401);
  assert.equal(
    (await read('/api/media/music/42/original?session=' + second, { Cookie })).status,
    403,
  );
  assert.equal(
    (await read('/api/media/music/42/original?session=' + first, { Cookie })).status,
    200,
  );
  const range = await read('/api/media/music/42/file?session=' + first, {
    Cookie,
    Range: 'bytes=2-5',
  });
  assert.equal(range.status, 206);
  assert.equal(range.body.toString(), '2345');
  assert.equal(range.body.length, 4);
  if (range.headers['content-length']) assert.equal(range.headers['content-length'], '4');
  assert.match(range.headers['content-range'], /^bytes 2-5\//);
  const download = await read('/api/media/music/42/file?download=1&session=' + first, { Cookie });
  assert.match(download.headers['content-disposition'], /^attachment;/);
  assert.equal((await read('/api/media/music/43/file')).status, 502);
  assert.equal((await read('/api/media/music/invalid/file')).status, 400);
  const removed = await read('/api/media/session', { 'x-media-session': first }, 'DELETE');
  assert.equal(removed.status, 204);
  assert.match(removed.headers['set-cookie'][0], /Max-Age=0/);
  console.log(
    'Next production runtime passed: metadata/CSS/images, route SSR, callback redirects, compressed framing, session cookies/account isolation, entitlement responses, Range, download and media-cookie removal.',
  );
} catch (error) {
  console.error(logs);
  throw error;
} finally {
  child.kill();
  if (child.exitCode === null) await once(child, 'exit');
  backend.closeAllConnections();
  await new Promise((resolve) => backend.close(resolve));
}
