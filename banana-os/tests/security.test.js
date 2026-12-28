// Security tests for the backend: request guard, bind address, filesystem sandbox.
// Every test works in a temporary directory tree. A rejected request must not
// create, modify, move or delete anything; each rejection test compares a full
// snapshot of the tree before and after.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createServer } from '../server/index.js';
import { createFsService } from '../server/lib/fsService.js';
import { createGuard, resolveBind, isLoopbackHost, newSessionToken, SESSION_HEADER } from '../server/lib/security.js';

const TOKEN = 'test-token-0123456789abcdefghijklmnopqrstuvwxyz';

/** Creates home/ (the sandbox root), outside/ (must never be reachable) and symlinks between them. */
function sandbox() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-sec-'));
  const home = path.join(base, 'home');
  const outside = path.join(base, 'outside');
  fs.mkdirSync(path.join(home, 'work'), { recursive: true });
  fs.mkdirSync(path.join(outside, 'secretdir'), { recursive: true });
  fs.writeFileSync(path.join(home, 'work', 'notes.txt'), 'inside');
  fs.writeFileSync(path.join(outside, 'secret.txt'), 'TOP SECRET');
  fs.writeFileSync(path.join(outside, 'secretdir', 'inner.txt'), 'inner secret');
  fs.symlinkSync(outside, path.join(home, 'escape-dir'));
  fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(home, 'escape-file'));
  fs.symlinkSync(path.join(base, 'nowhere'), path.join(home, 'dangling'));
  fs.symlinkSync(path.join(home, 'work', 'notes.txt'), path.join(home, 'inside-link'));
  return { base, home, outside, cleanup: () => fs.rmSync(base, { recursive: true, force: true }) };
}

/** Full picture of a tree: names, types, sizes, content hashes and link targets. */
function snapshot(dir) {
  const out = [];
  const walk = (d) => {
    for (const name of fs.readdirSync(d).sort()) {
      const full = path.join(d, name);
      const st = fs.lstatSync(full);
      if (st.isSymbolicLink()) out.push(`L ${full} -> ${fs.readlinkSync(full)}`);
      else if (st.isDirectory()) {
        out.push(`D ${full}`);
        walk(full);
      } else out.push(`F ${full} ${st.size} ${crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex')}`);
    }
  };
  walk(dir);
  return out.join('\n');
}

const NO_LAUNCH = { status: () => ({ id: 'chrome', installed: false }), launch: async () => ({}) };

/** Starts the real server on loopback with a known token and runs `fn(port)`. */
async function withServer(fn, { roots, host = '127.0.0.1', token = TOKEN } = {}) {
  const sb = sandbox();
  const fsService = createFsService({ roots: roots || [sb.home] });
  const server = createServer({ fsService, guard: createGuard({ token }), launcher: NO_LAUNCH });
  await new Promise((r) => server.listen(0, host, r));
  const { port } = server.address();
  try {
    return await fn({ port, sb, host });
  } finally {
    server.close();
    sb.cleanup();
  }
}

/** Sends a raw request with exactly the given headers (so Host and Origin can be forged). */
function send({ port, host = '127.0.0.1', method = 'GET', path: p = '/api/health', headers = {}, body }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host, port, method, path: p, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    if (body !== undefined) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });
}

const authorised = (port, extra = {}) => ({
  Origin: `http://127.0.0.1:${port}`,
  'Content-Type': 'application/json',
  [SESSION_HEADER]: TOKEN,
  ...extra,
});

/** Asserts a rejected request left the whole tree unchanged. */
async function assertRejectedNoChange(sb, fn) {
  const before = snapshot(sb.base);
  const res = await fn();
  assert.equal(snapshot(sb.base), before, 'a rejected request changed the file system');
  return res;
}

// ---------- 1. Origin ----------

test('security: untrusted Origin is rejected before any file change', async () => {
  await withServer(async ({ port, sb }) => {
    for (const origin of ['https://evil.example', 'http://evil.example:8080', 'null', `http://localhost:${port + 1}`, `https://localhost:${port}`]) {
      const res = await assertRejectedNoChange(sb, () =>
        send({ port, method: 'POST', path: '/api/fs/mkdir', headers: authorised(port, { Origin: origin }), body: { parent: sb.home, name: 'hacked' } }),
      );
      assert.equal(res.status, 403, origin);
      assert.equal(JSON.parse(res.text).code, 'origin', origin);
      assert.match(JSON.parse(res.text).error, /not allowed/);
    }
  });
});

test('security: missing Origin is rejected with a clear message', async () => {
  await withServer(async ({ port, sb }) => {
    const headers = authorised(port);
    delete headers.Origin;
    const res = await assertRejectedNoChange(sb, () =>
      send({ port, method: 'POST', path: '/api/fs/mkdir', headers, body: { parent: sb.home, name: 'hacked' } }),
    );
    assert.equal(res.status, 403);
    assert.equal(JSON.parse(res.text).code, 'origin-missing');
    assert.match(JSON.parse(res.text).error, /no Origin header/);
  });
});

// ---------- 2. Session token ----------

test('security: missing session token is rejected', async () => {
  await withServer(async ({ port, sb }) => {
    const headers = authorised(port);
    delete headers[SESSION_HEADER];
    const res = await assertRejectedNoChange(sb, () =>
      send({ port, method: 'POST', path: '/api/fs/mkdir', headers, body: { parent: sb.home, name: 'hacked' } }),
    );
    assert.equal(res.status, 401);
    assert.equal(JSON.parse(res.text).code, 'token-missing');
  });
});

test('security: invalid session tokens are rejected (wrong, prefix, longer, empty)', async () => {
  await withServer(async ({ port, sb }) => {
    for (const bad of ['wrong-token', TOKEN.slice(0, -1), TOKEN + 'x', '', TOKEN.toUpperCase()]) {
      const res = await assertRejectedNoChange(sb, () =>
        send({ port, method: 'POST', path: '/api/fs/mkdir', headers: authorised(port, { [SESSION_HEADER]: bad }), body: { parent: sb.home, name: 'hacked' } }),
      );
      assert.equal(res.status, 401, `token "${bad}"`);
      assert.equal(JSON.parse(res.text).code, 'token-invalid', `token "${bad}"`);
    }
  });
});

test('security: a token from another session is rejected', async () => {
  const otherToken = newSessionToken();
  assert.notEqual(otherToken, TOKEN);
  await withServer(async ({ port, sb }) => {
    const res = await assertRejectedNoChange(sb, () =>
      send({ port, method: 'POST', path: '/api/fs/mkdir', headers: authorised(port, { [SESSION_HEADER]: otherToken }), body: { parent: sb.home, name: 'hacked' } }),
    );
    assert.equal(res.status, 401);
  });
});

test('security: session tokens are random and long enough', () => {
  const tokens = new Set(Array.from({ length: 200 }, () => newSessionToken()));
  assert.equal(tokens.size, 200);
  for (const t of tokens) assert.ok(t.length >= 43, 'token shorter than 256 bits of base64url');
});

test('security: the token is delivered only inside the served index page', async () => {
  await withServer(async ({ port }) => {
    const page = await send({ port, path: '/' });
    assert.equal(page.status, 200);
    assert.ok(page.text.includes(`<meta name="banana-session" content="${TOKEN}">`));
    const asset = await send({ port, path: '/js/core/api.js' });
    assert.ok(!asset.text.includes(TOKEN), 'token leaked into a static asset');
  });
});

// ---------- 3. Content-Type ----------

test('security: wrong Content-Type is rejected even with a valid token and Origin', async () => {
  await withServer(async ({ port, sb }) => {
    for (const ct of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x', undefined]) {
      const headers = authorised(port);
      if (ct === undefined) delete headers['Content-Type'];
      else headers['Content-Type'] = ct;
      const res = await assertRejectedNoChange(sb, () =>
        send({ port, method: 'POST', path: '/api/fs/mkdir', headers, body: JSON.stringify({ parent: sb.home, name: 'hacked' }) }),
      );
      assert.equal(res.status, 415, String(ct));
      assert.equal(JSON.parse(res.text).code, 'content-type');
    }
  });
});

test('security: a text/plain body carrying the token is still rejected (no reliance on one check)', async () => {
  await withServer(async ({ port, sb }) => {
    const res = await assertRejectedNoChange(sb, () =>
      send({
        port,
        method: 'POST',
        path: '/api/fs/delete',
        headers: { Origin: `http://127.0.0.1:${port}`, 'Content-Type': 'text/plain', [SESSION_HEADER]: TOKEN },
        body: JSON.stringify({ path: path.join(sb.home, 'work', 'notes.txt') }),
      }),
    );
    assert.equal(res.status, 415);
    assert.equal(fs.readFileSync(path.join(sb.home, 'work', 'notes.txt'), 'utf8'), 'inside');
  });
});

// ---------- 4. Valid request ----------

test('security: an authorised local request succeeds and creates the folder inside the sandbox', async () => {
  await withServer(async ({ port, sb }) => {
    const res = await send({ port, method: 'POST', path: '/api/fs/mkdir', headers: authorised(port), body: { parent: sb.home, name: 'fine' } });
    assert.equal(res.status, 201, res.text);
    assert.ok(fs.statSync(path.join(sb.home, 'fine')).isDirectory());
  });
});

test('security: application/json with a charset parameter is accepted', async () => {
  await withServer(async ({ port, sb }) => {
    const res = await send({
      port,
      method: 'POST',
      path: '/api/fs/mkdir',
      headers: authorised(port, { 'Content-Type': 'application/json; charset=utf-8' }),
      body: { parent: sb.home, name: 'charset' },
    });
    assert.equal(res.status, 201, res.text);
  });
});

test('security: an authorised rename, copy, move and delete work inside the sandbox', async () => {
  await withServer(async ({ port, sb }) => {
    const file = path.join(sb.home, 'work', 'notes.txt');
    let r = await send({ port, method: 'POST', path: '/api/fs/rename', headers: authorised(port), body: { path: file, name: 'renamed.txt' } });
    assert.equal(r.status, 200, r.text);
    const renamed = path.join(sb.home, 'work', 'renamed.txt');
    r = await send({ port, method: 'POST', path: '/api/fs/copy', headers: authorised(port), body: { path: renamed, destination: sb.home } });
    assert.equal(r.status, 201, r.text);
    r = await send({ port, method: 'POST', path: '/api/fs/move', headers: authorised(port), body: { path: renamed, destination: path.join(sb.home, 'work') } });
    assert.equal(r.status, 200, r.text);
    r = await send({ port, method: 'POST', path: '/api/fs/delete', headers: authorised(port), body: { path: path.join(sb.home, 'renamed.txt') } });
    assert.equal(r.status, 200, r.text);
    assert.ok(!fs.existsSync(path.join(sb.home, 'renamed.txt')));
  });
});

// ---------- 5. Path traversal ----------

test('security: path traversal with .. cannot reach files outside the sandbox', async () => {
  await withServer(async ({ port, sb }) => {
    const traversal = `${sb.home}/../outside/secret.txt`;
    const del = await assertRejectedNoChange(sb, () =>
      send({ port, method: 'POST', path: '/api/fs/delete', headers: authorised(port), body: { path: traversal } }),
    );
    assert.equal(del.status, 403);
    assert.equal(fs.readFileSync(path.join(sb.outside, 'secret.txt'), 'utf8'), 'TOP SECRET');

    const read = await send({ port, path: `/api/fs/text?path=${encodeURIComponent(traversal)}` });
    assert.equal(read.status, 403);
    assert.ok(!read.text.includes('TOP SECRET'));

    const list = await send({ port, path: `/api/fs/list?path=${encodeURIComponent(`${sb.home}/..`)}` });
    assert.equal(list.status, 403);
  });
});

test('security: traversal in name fields and copy/move destinations is refused', async () => {
  await withServer(async ({ port, sb }) => {
    const file = path.join(sb.home, 'work', 'notes.txt');
    await assertRejectedNoChange(sb, async () => {
      for (const name of ['../escaped.txt', '..', '.', 'a/b', 'a\\b']) {
        const r = await send({ port, method: 'POST', path: '/api/fs/rename', headers: authorised(port), body: { path: file, name } });
        assert.equal(r.status, 400, name);
      }
      const r = await send({ port, method: 'POST', path: '/api/fs/copy', headers: authorised(port), body: { path: file, destination: `${sb.home}/../outside` } });
      assert.equal(r.status, 403);
      return r;
    });
  });
});

test('security: relative paths are refused (no dependence on the server working directory)', async () => {
  await withServer(async ({ port, sb }) => {
    const r = await send({ port, path: `/api/fs/text?path=${encodeURIComponent('work/notes.txt')}` });
    assert.equal(r.status, 400);
    assert.match(JSON.parse(r.text).error, /absolute/);
    const d = await assertRejectedNoChange(sb, () =>
      send({ port, method: 'POST', path: '/api/fs/delete', headers: authorised(port), body: { path: 'work/notes.txt' } }),
    );
    assert.equal(d.status, 400);
  });
});

// ---------- 6. Symlink escape ----------

test('security: a symlink to a folder outside the sandbox cannot be listed, written or moved through', async () => {
  await withServer(async ({ port, sb }) => {
    const link = path.join(sb.home, 'escape-dir');
    await assertRejectedNoChange(sb, async () => {
      let r = await send({ port, path: `/api/fs/list?path=${encodeURIComponent(link)}` });
      assert.equal(r.status, 403, 'list through symlink');
      r = await send({ port, method: 'POST', path: '/api/fs/mkdir', headers: authorised(port), body: { parent: link, name: 'planted' } });
      assert.equal(r.status, 403, 'mkdir through symlink');
      r = await send({ port, method: 'POST', path: '/api/fs/copy', headers: authorised(port), body: { path: path.join(sb.home, 'work', 'notes.txt'), destination: link } });
      assert.equal(r.status, 403, 'copy into symlink');
      r = await send({ port, method: 'POST', path: '/api/fs/move', headers: authorised(port), body: { path: path.join(sb.home, 'work'), destination: link } });
      assert.equal(r.status, 403, 'move into symlink');
      r = await send({ port, method: 'POST', path: '/api/fs/move', headers: authorised(port), body: { path: link, destination: path.join(sb.home, 'work') } });
      assert.equal(r.status, 403, 'move the symlink itself');
      r = await send({ port, method: 'POST', path: '/api/fs/delete', headers: authorised(port), body: { path: link, recursive: true } });
      assert.equal(r.status, 403, 'delete the symlink');
      r = await send({ port, method: 'POST', path: '/api/fs/rename', headers: authorised(port), body: { path: link, name: 'renamed' } });
      assert.equal(r.status, 403, 'rename the symlink');
      return r;
    });
    assert.ok(fs.existsSync(path.join(sb.outside, 'secretdir', 'inner.txt')));
    assert.ok(!fs.existsSync(path.join(sb.outside, 'planted')));
  });
});

test('security: a symlink to a file outside the sandbox cannot be read, copied, renamed or deleted', async () => {
  await withServer(async ({ port, sb }) => {
    const link = path.join(sb.home, 'escape-file');
    await assertRejectedNoChange(sb, async () => {
      let r = await send({ port, path: `/api/fs/text?path=${encodeURIComponent(link)}` });
      assert.equal(r.status, 403, 'read');
      assert.ok(!r.text.includes('TOP SECRET'));
      r = await send({ port, method: 'POST', path: '/api/fs/copy', headers: authorised(port), body: { path: link, destination: sb.home } });
      assert.equal(r.status, 403, 'copy');
      r = await send({ port, method: 'POST', path: '/api/fs/rename', headers: authorised(port), body: { path: link, name: 'x' } });
      assert.equal(r.status, 403, 'rename');
      r = await send({ port, method: 'POST', path: '/api/fs/delete', headers: authorised(port), body: { path: link } });
      assert.equal(r.status, 403, 'delete');
      r = await send({ port, path: `/api/fs/raw?path=${encodeURIComponent(link)}` });
      assert.equal(r.status, 403, 'raw');
      return r;
    });
    assert.equal(fs.readFileSync(path.join(sb.outside, 'secret.txt'), 'utf8'), 'TOP SECRET');
  });
});

test('security: creating a folder over a dangling symlink does not write through it', async () => {
  await withServer(async ({ port, sb }) => {
    // 'dangling' points to a path outside the root that does not exist yet.
    const r = await send({ port, method: 'POST', path: '/api/fs/mkdir', headers: authorised(port), body: { parent: sb.home, name: 'dangling' } });
    assert.equal(r.status, 201, r.text);
    assert.equal(JSON.parse(r.text).path, path.join(sb.home, 'dangling 2'));
    assert.ok(!fs.existsSync(path.join(sb.base, 'nowhere')), 'write went through the dangling symlink');
  });
});

test('security: a symlink that stays inside the sandbox still works (positive control)', async () => {
  await withServer(async ({ port, sb }) => {
    const r = await send({ port, path: `/api/fs/text?path=${encodeURIComponent(path.join(sb.home, 'inside-link'))}` });
    assert.equal(r.status, 200);
    assert.equal(JSON.parse(r.text).text, 'inside');
  });
});

test('security: a sandbox root that is itself a symlink is resolved and still enforced', async () => {
  const sb = sandbox();
  try {
    const rootLink = path.join(sb.base, 'root-link');
    fs.symlinkSync(sb.home, rootLink);
    const fsService = createFsService({ roots: [rootLink] });
    assert.equal(fsService.roots()[0].path, fs.realpathSync(sb.home));
    assert.throws(() => fsService.list(path.join(rootLink, '..', 'outside')), /outside the allowed roots/);
  } finally {
    sb.cleanup();
  }
});

// ---------- 7. Network interfaces and Host ----------

test('security: the server is not reachable from another network interface', async (t) => {
  const others = Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
  if (others.length === 0) {
    t.skip('no non-loopback IPv4 interface in this sandbox; the loopback-only bind is still checked below');
    return;
  }
  await withServer(async ({ port }) => {
    for (const address of others) {
      await assert.rejects(
        () => send({ port, host: address, path: '/api/health' }),
        (err) => err.code === 'ECONNREFUSED' || err.code === 'EHOSTUNREACH' || err.code === 'ENETUNREACH',
        `connected to ${address}`,
      );
    }
  });
});

test('security: default bind is loopback, and the server only accepts connections on it', async () => {
  const { host } = resolveBind({});
  assert.equal(host, '127.0.0.1');
  await withServer(async ({ port, host: bound }) => {
    assert.equal(bound, '127.0.0.1');
    const r = await send({ port, path: '/api/health' });
    assert.equal(r.status, 200);
  });
});

test('security: a forged Host header (DNS rebinding) is rejected for reads and changes', async () => {
  await withServer(async ({ port, sb }) => {
    const read = await send({ port, path: '/api/fs/list?path=' + encodeURIComponent(sb.home), headers: { Host: 'evil.example' } });
    assert.equal(read.status, 403);
    assert.equal(JSON.parse(read.text).code, 'host');
    assert.ok(!read.text.includes('work'));
    await assertRejectedNoChange(sb, async () => {
      const r = await send({ port, method: 'POST', path: '/api/fs/mkdir', headers: authorised(port, { Host: `evil.example:${port}` }), body: { parent: sb.home, name: 'hacked' } });
      assert.equal(r.status, 403);
      return r;
    });
  });
});

test('security: cross-site requests are refused for reads too', async () => {
  await withServer(async ({ port, sb }) => {
    const r = await send({ port, path: '/api/fs/list?path=' + encodeURIComponent(sb.home), headers: { 'Sec-Fetch-Site': 'cross-site' } });
    assert.equal(r.status, 403);
    assert.equal(JSON.parse(r.text).code, 'cross-site');
  });
});

test('security: no CORS headers are ever sent, so other origins cannot read responses', async () => {
  await withServer(async ({ port }) => {
    const get = await send({ port, path: '/api/health', headers: { Origin: 'https://evil.example' } });
    assert.equal(get.status, 200);
    assert.equal(get.headers['access-control-allow-origin'], undefined);
    const pre = await send({ port, method: 'OPTIONS', path: '/api/fs/mkdir', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' } });
    assert.equal(pre.status, 405);
    assert.equal(pre.headers['access-control-allow-origin'], undefined);
    assert.equal(pre.headers['access-control-allow-methods'], undefined);
  });
});

test('security: responses carry Cross-Origin-Resource-Policy same-origin', async () => {
  await withServer(async ({ port }) => {
    const r = await send({ port, path: '/api/health' });
    assert.equal(r.headers['cross-origin-resource-policy'], 'same-origin');
  });
});

test('security: the guard allows exactly the configured extra origins and hosts', async () => {
  const sb = sandbox();
  try {
    const fsService = createFsService({ roots: [sb.home] });
    const guard = createGuard({ token: TOKEN, extraOrigins: ['https://files.example:8443'], extraHosts: ['files.example:8443'] });
    const server = createServer({ fsService, guard, launcher: NO_LAUNCH });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const { port } = server.address();
    try {
      const ok = await send({ port, method: 'POST', path: '/api/fs/mkdir', headers: authorised(port, { Origin: 'https://files.example:8443', Host: 'files.example:8443' }), body: { parent: sb.home, name: 'allowed' } });
      assert.equal(ok.status, 201, ok.text);
      const other = await send({ port, method: 'POST', path: '/api/fs/mkdir', headers: authorised(port, { Origin: 'https://files.example:9999' }), body: { parent: sb.home, name: 'nope' } });
      assert.equal(other.status, 403);
    } finally {
      server.close();
    }
  } finally {
    sb.cleanup();
  }
});

// ---------- Bind configuration ----------

test('security: non-loopback bind is refused unless explicitly allowed', () => {
  assert.equal(resolveBind({}).host, '127.0.0.1');
  assert.equal(resolveBind({ HOST: '127.0.0.1' }).remote, false);
  assert.equal(resolveBind({ HOST: 'localhost' }).remote, false);
  assert.throws(() => resolveBind({ HOST: '0.0.0.0' }), /Refusing to bind/);
  assert.throws(() => resolveBind({ HOST: '192.168.1.20' }), /Refusing to bind/);
  assert.throws(() => resolveBind({ HOST: '0.0.0.0', BANANA_ALLOW_NON_LOCAL: '0' }), /Refusing to bind/);
  const allowed = resolveBind({ HOST: '0.0.0.0', BANANA_ALLOW_NON_LOCAL: '1' });
  assert.equal(allowed.host, '0.0.0.0');
  assert.equal(allowed.remote, true);
});

test('security: loopback detection covers the IPv4 and IPv6 loopback forms', () => {
  for (const h of ['127.0.0.1', '127.0.1.9', 'localhost', '::1', '[::1]']) assert.equal(isLoopbackHost(h), true, h);
  for (const h of ['0.0.0.0', '192.168.1.5', '::', 'example.com']) assert.equal(isLoopbackHost(h), false, h);
});

test('security: the session token is generated per guard and is not a constant', () => {
  assert.notEqual(createGuard().token, createGuard().token);
});

test('security: the guard reports the reason for every rejection in plain language', () => {
  const guard = createGuard({ token: TOKEN });
  const req = (headers, method = 'POST') => ({ method, headers: { host: '127.0.0.1:5000', ...headers } });
  const cases = [
    [req({}), 'origin-missing'],
    [req({ origin: 'https://evil.example' }), 'origin'],
    [req({ origin: 'http://127.0.0.1:5000' }), 'content-type'],
    [req({ origin: 'http://127.0.0.1:5000', 'content-type': 'application/json' }), 'token-missing'],
    [req({ origin: 'http://127.0.0.1:5000', 'content-type': 'application/json', [SESSION_HEADER]: 'nope' }), 'token-invalid'],
  ];
  for (const [r, code] of cases) {
    const d = guard.check(r, 5000);
    assert.ok(d, code);
    assert.equal(d.code, code);
    assert.match(d.message, /^Blocked: /);
  }
  assert.equal(guard.check(req({ origin: 'http://127.0.0.1:5000', 'content-type': 'application/json', [SESSION_HEADER]: TOKEN }), 5000), null);
});
