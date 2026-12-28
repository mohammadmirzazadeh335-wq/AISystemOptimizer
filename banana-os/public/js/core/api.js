// Client for the Banana OS backend (server/index.js). When the backend is not
// reachable, `status.online` is false and apps show an honest "not connected"
// state instead of substituting fake data.
import { bus } from './bus.js';

const TIMEOUT_MS = 6000;

/** Per-session token written into the page by the server. Only this page can read it. */
const SESSION_TOKEN = typeof document !== 'undefined'
  ? document.querySelector('meta[name="banana-session"]')?.getAttribute('content') || ''
  : '';

export const status = { online: false, version: null, checkedAt: null };

async function request(method, path, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  // Changes must carry the session token; reads do not need it.
  if (method === 'POST') headers['X-Banana-Session'] = SESSION_TOKEN;
  try {
    const res = await fetch(path, {
      method,
      headers: Object.keys(headers).length ? headers : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
      cache: 'no-store',
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const err = new Error(data?.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.code = data?.code || null;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body || {}),
  /** Absolute-path URL for images served by the backend. */
  rawUrl: (path) => `/api/fs/raw?path=${encodeURIComponent(path)}`,
  mediaUrl: (p) => `/api/media?path=${encodeURIComponent(p)}`,
};

/** Checks the backend and broadcasts changes of connection state. */
export async function checkBackend() {
  let next;
  try {
    const h = await request('GET', '/api/health');
    next = { online: true, version: h.version, checkedAt: Date.now() };
  } catch {
    next = { online: false, version: null, checkedAt: Date.now() };
  }
  const changed = next.online !== status.online;
  Object.assign(status, next);
  if (changed) bus.emit('backend:status', { ...status });
  return { ...status };
}
