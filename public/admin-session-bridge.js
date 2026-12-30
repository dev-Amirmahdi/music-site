/* Only the configured admin origin can ask the website's shared worker to renew. */
const allowed = document.documentElement.dataset.adminOrigin;
const worker = new SharedWorker('/auth-session-worker.js', 'dj-puni-auth-v1');
const active = new Map();
worker.port.onmessage = ({ data }) => {
  if (data?.type !== 'result' || !active.has(data.id)) return;
  active.delete(data.id);
  if (data.user) {
    try {
      const key = 'user_token';
      const storage = data.user.rememberMe ? localStorage : sessionStorage;
      const previous = JSON.parse(storage.getItem(key) || 'null');
      if (!previous || previous.sessionId === data.user.sessionId) storage.setItem(key, JSON.stringify(data.user));
    } catch { /* Storage restrictions must not swallow the already rotated tokens. */ }
  }
  parent.postMessage({ ...data, type: 'puni-auth-result' }, allowed);
};
worker.port.start();
window.addEventListener('message', ({ origin, source, data }) => {
  if (origin !== allowed || source !== parent || data?.type !== 'puni-auth-refresh' || typeof data.id !== 'string') return;
  active.set(data.id, true);
  worker.port.postMessage({ type: 'refresh', id: data.id, user: data.user, rejectedToken: data.rejectedToken });
});
parent.postMessage({ type: 'puni-auth-ready' }, allowed);
