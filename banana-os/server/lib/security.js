// Request guard for the Banana OS backend. Every request passes through here
// before any route runs, so a rejected request never reaches the file system,
// the launcher or the terminal.
//
// Defence in depth, in the order checked:
//   1. Host header must name this server (blocks DNS rebinding).
//   2. Cross-site requests (Sec-Fetch-Site: cross-site) are refused.
//   3. State-changing requests (POST) must carry an Origin that is exactly one
//      of the allowed origins. A missing Origin is refused.
//   4. State-changing requests must use Content-Type application/json.
//      This is a check of the request shape, NOT CSRF protection on its own.
//   5. State-changing requests must carry the per-process session token in the
//      X-Banana-Session header. The token is random, is compared in constant
//      time, and is delivered only inside the HTML the server itself serves.
// No CORS headers are ever sent, so browsers never allow another origin to
// read responses.
import crypto from 'node:crypto';

export const SESSION_HEADER = 'x-banana-session';
const LOOPBACK_NAMES = ['localhost', '127.0.0.1', '[::1]'];

export function isLoopbackHost(host) {
  const h = String(host).toLowerCase();
  return h === 'localhost' || h === '::1' || h === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(h);
}

/** Splits a comma-separated environment value into trimmed, non-empty entries. */
export function parseList(value) {
  return String(value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Decides the bind address. Loopback is the default. Any other address needs
 * BANANA_ALLOW_NON_LOCAL=1, otherwise the server refuses to start, so the API
 * is never exposed to the network by accident.
 */
export function resolveBind(env = process.env) {
  const host = (env.HOST || '127.0.0.1').trim();
  const remote = !isLoopbackHost(host);
  if (remote && env.BANANA_ALLOW_NON_LOCAL !== '1') {
    throw new Error(
      `Refusing to bind to "${host}": the API would be reachable from other machines. ` +
        'Keep the default 127.0.0.1, or set BANANA_ALLOW_NON_LOCAL=1 and BANANA_ALLOWED_ORIGINS / ' +
        'BANANA_ALLOWED_HOSTS to acknowledge the risk. See docs/ARCHITECTURE.md §10.',
    );
  }
  return { host, remote };
}

export function newSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function sameSecret(given, expected) {
  if (typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Media type of a Content-Type header, lower-cased, without parameters. */
function mediaType(value) {
  return String(value || '').split(';')[0].trim().toLowerCase();
}

/**
 * Creates a guard. `extraOrigins` are full origins (for example
 * `https://files.example:8443`) and `extraHosts` are full Host values
 * (for example `192.168.1.20:8080`). Both are used only when the operator set them.
 */
export function createGuard({ token = newSessionToken(), extraOrigins = [], extraHosts = [] } = {}) {
  const extraOriginSet = new Set(extraOrigins.map((o) => o.toLowerCase()));
  const extraHostSet = new Set(extraHosts.map((h) => h.toLowerCase()));

  function allowedHosts(port) {
    return new Set([...LOOPBACK_NAMES.map((n) => `${n}:${port}`), ...extraHostSet]);
  }

  function allowedOrigins(port) {
    return new Set([...LOOPBACK_NAMES.map((n) => `http://${n}:${port}`), ...extraOriginSet]);
  }

  /**
   * Returns null when the request may continue, or { status, code, message }.
   * `method` decides which checks apply; `port` is the local port the request
   * arrived on, so the guard works for any port (including port 0 in tests).
   */
  function check(req, port) {
    const method = req.method;
    const headers = req.headers;

    if (method === 'OPTIONS') {
      return { status: 405, code: 'method', message: 'Blocked: preflight requests are not supported. No cross-origin access is allowed.' };
    }

    const host = String(headers.host || '').toLowerCase();
    if (!host || !allowedHosts(port).has(host)) {
      return {
        status: 403,
        code: 'host',
        message: `Blocked: unexpected Host header "${host || '(none)'}". Open Banana OS at http://localhost:${port}.`,
      };
    }

    if (String(headers['sec-fetch-site'] || '').toLowerCase() === 'cross-site') {
      return { status: 403, code: 'cross-site', message: 'Blocked: cross-site requests are not allowed.' };
    }

    if (method !== 'POST') return null;

    const origin = headers.origin;
    if (!origin) {
      return { status: 403, code: 'origin-missing', message: 'Blocked: this change has no Origin header. Reload Banana OS and try again.' };
    }
    if (!allowedOrigins(port).has(String(origin).toLowerCase())) {
      return { status: 403, code: 'origin', message: `Blocked: origin "${origin}" is not allowed to change files or run apps here.` };
    }

    if (mediaType(headers['content-type']) !== 'application/json') {
      return { status: 415, code: 'content-type', message: 'Blocked: changes must be sent as application/json.' };
    }

    const given = headers[SESSION_HEADER];
    if (given === undefined) {
      return { status: 401, code: 'token-missing', message: 'Blocked: session token is missing. Reload Banana OS to start a new session.' };
    }
    if (!sameSecret(given, token)) {
      return { status: 401, code: 'token-invalid', message: 'Blocked: session token is invalid or expired. Reload Banana OS to start a new session.' };
    }
    return null;
  }

  /** Puts the session token into the HTML the server serves to its own pages. */
  function injectToken(html) {
    const tag = `<meta name="banana-session" content="${token}">`;
    return html.includes('</head>') ? html.replace('</head>', `${tag}\n</head>`) : tag + html;
  }

  return { check, injectToken, token };
}
