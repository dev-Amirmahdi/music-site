// In-memory ports and fetch only: no SharedWorker process, sockets or backend traffic.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(
  new URL('../public/auth-session-worker.js', import.meta.url),
  'utf8',
);
function fixture() {
  const self = {};
  const requests = [];
  vm.runInNewContext(source, {
    self,
    AbortSignal: { timeout: () => undefined },
    fetch: (url, options) => new Promise((resolve) => requests.push({ url, options, resolve })),
  });
  const connect = () => {
    const messages = [];
    const port = { postMessage: (message) => messages.push(message), start() {} };
    self.onconnect({ ports: [port] });
    return {
      messages,
      send: (data) => port.onmessage({ data }),
    };
  };
  return { requests, connect };
}
const seed = () => ({
  sessionId: 'dummy-session',
  token: 'old-access',
  refreshToken: 'old-refresh',
  accessTokenExpiresAtUtc: new Date(Date.now() - 60000).toISOString(),
  refreshTokenExpiresAtUtc: new Date(Date.now() + 3600000).toISOString(),
});
const tokens = () => ({
  accessToken: 'new-access',
  refreshToken: 'new-refresh',
  accessTokenExpiresAtUtc: new Date(Date.now() + 600000).toISOString(),
  refreshTokenExpiresAtUtc: new Date(Date.now() + 3600000).toISOString(),
});
const refresh = (user, id) => ({ type: 'refresh', user, id });

// Concurrent callers of the same session share exactly one rotating refresh request.
{
  const f = fixture(),
    a = f.connect(),
    b = f.connect(),
    user = seed();
  const first = a.send(refresh(user, 'first'));
  const second = b.send(refresh({ ...user }, 'second'));
  assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].url, '/api/backend/Auth/refresh');
  assert.equal(JSON.parse(f.requests[0].options.body).refreshToken, user.refreshToken);
  f.requests[0].resolve(Response.json({ isSuccess: true, value: tokens() }));
  await Promise.all([first, second]);
  for (const port of [a, b]) {
    const result = port.messages.find((message) => message.type === 'result');
    assert.equal(result.user.token, 'new-access');
    assert.equal(result.error, undefined);
  }
  await a.send(refresh(user, 'cached'));
  assert.equal(f.requests.length, 1);
  assert.equal(a.messages.at(-1).user.refreshToken, 'new-refresh');
}

// Logout invalidates a pending result before it can publish renewed credentials.
{
  const f = fixture(),
    a = f.connect(),
    user = seed();
  const pending = a.send(refresh(user, 'pending'));
  await a.send({ type: 'logout', sessionId: user.sessionId });
  f.requests[0].resolve(Response.json({ isSuccess: true, value: tokens() }));
  await pending;
  assert.equal(a.messages.at(-1).error.status, 409);
  assert.equal(
    a.messages.some((message) => message.type === 'session-updated'),
    false,
  );
}

// Expired seed and incomplete refresh responses must not publish success.
{
  const f = fixture(),
    a = f.connect();
  await a.send(
    refresh({ ...seed(), refreshTokenExpiresAtUtc: new Date(0).toISOString() }, 'expired'),
  );
  assert.equal(f.requests.length, 0);
  assert.equal(a.messages.at(-1).error.status, 401);
}
for (const value of [
  null,
  {},
  { ...tokens(), accessToken: '' },
  { ...tokens(), accessTokenExpiresAtUtc: 'invalid' },
  { ...tokens(), accessTokenExpiresAtUtc: new Date(0).toISOString() },
  { ...tokens(), refreshTokenExpiresAtUtc: 'invalid' },
]) {
  const f = fixture(),
    a = f.connect();
  const pending = a.send(refresh(seed(), 'malformed'));
  f.requests[0].resolve(Response.json({ isSuccess: true, value }));
  await pending;
  assert.equal(a.messages.at(-1).error.status, 502);
  assert.equal(
    a.messages.some((message) => message.type === 'session-updated'),
    false,
  );
}
{
  const f = fixture(),
    a = f.connect();
  const pending = a.send(refresh(seed(), 'revoked'));
  f.requests[0].resolve(Response.json({ isSuccess: false }, { status: 401 }));
  await pending;
  assert.equal(a.messages.at(-1).error.status, 401);
  assert.equal(
    a.messages.some((message) => message.type === 'session-updated'),
    false,
  );
}
console.log(
  'Session worker checks passed: concurrent renewal, cached rotation, logout race, expired seed and incomplete/revoked responses.',
);
