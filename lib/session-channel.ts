import type { User } from './types';
import { createUuid } from './uuid';

let worker: SharedWorker | null = null;
const listeners = new Set<(user: User) => void>();
const requests = new Map<
  string,
  {
    resolve: (user: User) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }
>();

function connect() {
  if (worker) return worker;
  if (typeof SharedWorker === 'undefined')
    throw new Error('مرورگر از تمدید مشترک نشست پشتیبانی نمی‌کند.');
  worker = new SharedWorker('/auth-session-worker.js', 'dj-puni-auth-v1');
  worker.onerror = () => {
    for (const request of requests.values()) {
      clearTimeout(request.timer);
      request.reject(new Error('ارتباط با هماهنگ‌کننده نشست برقرار نشد.'));
    }
    requests.clear();
    worker?.port.close();
    worker = null;
  };
  worker.port.onmessage = ({ data }) => {
    if (data?.type === 'session-updated') for (const listener of listeners) listener(data.user);
    if (data?.type !== 'result') return;
    const request = requests.get(data.id);
    if (!request) return;
    requests.delete(data.id);
    clearTimeout(request.timer);
    if (data.error)
      request.reject(Object.assign(new Error(data.error.message), { status: data.error.status }));
    else request.resolve(data.user);
  };
  worker.port.start();
  return worker;
}

export function watchSession(listener: (user: User) => void) {
  listeners.add(listener);
  try {
    connect();
  } catch {
    /* The renewal request reports unsupported browsers. */
  }
  return () => {
    listeners.delete(listener);
  };
}

export function renewCoordinated(user: User, rejectedToken?: string): Promise<User> {
  return new Promise((resolve, reject) => {
    const id = createUuid();
    const channel = connect();
    const timer = setTimeout(() => {
      requests.delete(id);
      reject(new Error('مهلت تمدید نشست پایان یافت.'));
    }, 25000);
    requests.set(id, { resolve, reject, timer });
    channel.port.postMessage({ type: 'refresh', id, user, rejectedToken });
  });
}

export function forgetCoordinated(sessionId?: string) {
  if (sessionId) worker?.port.postMessage({ type: 'logout', sessionId });
}
