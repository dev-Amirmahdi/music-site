/* One owner for rotating refresh tokens across the website and admin-panel bridge. */
const sessions = new Map();
const pending = new Map();
const refreshAt = new Map();
const ports = new Set();

function send(port, message) {
  try { port.postMessage(message); } catch { ports.delete(port); }
}

function publish(user) {
  for (const port of ports) send(port, { type: 'session-updated', user });
}

async function renew(seed, rejectedToken) {
  const key = seed.sessionId;
  if (!key || !seed.token || !seed.refreshToken) throw { status: 401, message: 'نشست قابل تمدید نیست.' };
  if (pending.has(key)) return pending.get(key);
  const current = sessions.get(key);
  const user = current && Date.parse(current.accessTokenExpiresAtUtc) >= Date.parse(seed.accessTokenExpiresAtUtc) ? current : seed;
  sessions.set(key, user);
  const deadline = current === user && refreshAt.has(key) ? refreshAt.get(key) : Date.parse(user.accessTokenExpiresAtUtc) - 60000;
  if ((rejectedToken && user.token !== rejectedToken) || (!rejectedToken && deadline > Date.now())) return user;
  if (Date.parse(user.refreshTokenExpiresAtUtc) <= Date.now()) throw { status: 401, message: 'نشست شما منقضی شده است.' };
  const task = (async () => {
    let response;
    try {
      response = await fetch('/api/backend/Auth/refresh', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refreshToken: user.refreshToken }), cache: 'no-store',
        signal: AbortSignal.timeout(20000),
      });
    } catch { throw { status: 0, message: 'ارتباط با سرور برای تمدید نشست برقرار نشد.' }; }
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.isSuccess) throw { status: response.ok ? 401 : response.status, message: result?.message || 'تمدید نشست انجام نشد.' };
    const value = result.value;
    if (!value?.accessToken || !value.refreshToken || !Number.isFinite(Date.parse(value.accessTokenExpiresAtUtc)) || Date.parse(value.accessTokenExpiresAtUtc) <= Date.now() || !Number.isFinite(Date.parse(value.refreshTokenExpiresAtUtc))) throw { status: 502, message: 'پاسخ تمدید نشست کامل نیست.' };
    if (sessions.get(key) !== user) throw { status: 409, message: 'نشست در حین تمدید تغییر کرد.' };
    const updated = { ...user, token: value.accessToken, refreshToken: value.refreshToken, accessTokenExpiresAtUtc: value.accessTokenExpiresAtUtc, refreshTokenExpiresAtUtc: value.refreshTokenExpiresAtUtc };
    sessions.set(key, updated);
    const expires = Date.parse(updated.accessTokenExpiresAtUtc);
    refreshAt.set(key, expires - Math.min(60000, Math.max(1000, (expires - Date.now()) / 2)));
    publish(updated);
    return updated;
  })();
  pending.set(key, task);
  try { return await task; } finally { pending.delete(key); }
}

self.onconnect = ({ ports: connected }) => {
  const port = connected[0];
  ports.add(port);
  port.onmessage = async ({ data }) => {
    if (data?.type === 'logout') { sessions.delete(data.sessionId); refreshAt.delete(data.sessionId); return; }
    if (data?.type !== 'refresh') return;
    try { send(port, { type: 'result', id: data.id, user: await renew(data.user, data.rejectedToken) }); }
    catch (error) { send(port, { type: 'result', id: data.id, error: { status: error.status ?? 0, message: error.message ?? 'تمدید نشست انجام نشد.' } }); }
  };
  port.start();
};
