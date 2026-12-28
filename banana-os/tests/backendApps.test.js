// Backend for Terminal, media streaming and host application launching.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createFsService } from '../server/lib/fsService.js';
import { createTerminal, tokenize } from '../server/lib/terminal.js';
import { createLauncher, findExecutable, validateUrl } from '../server/lib/launchers.js';
import { createServer } from '../server/index.js';
import { createGuard } from '../server/lib/security.js';

function sandbox() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-app-'));
  const root = path.join(base, 'home');
  fs.mkdirSync(path.join(root, 'Music'), { recursive: true });
  fs.writeFileSync(path.join(root, 'notes.txt'), 'line one\nline two');
  fs.writeFileSync(path.join(root, '.secret'), 'x');
  fs.writeFileSync(path.join(base, 'outside.txt'), 'outside');
  // A 10-byte "audio" file: the media route only checks the extension and type.
  fs.writeFileSync(path.join(root, 'Music', 'tone.mp3'), '0123456789');
  const svc = createFsService({ roots: [root] });
  return { base, root, svc, cleanup: () => fs.rmSync(base, { recursive: true, force: true }) };
}

test('tokenize keeps quoted strings together', () => {
  assert.deepEqual(tokenize('echo "hello world" x'), ['echo', 'hello world', 'x']);
  assert.deepEqual(tokenize("cat 'my file.txt'"), ['cat', 'my file.txt']);
});

test('terminal: ls, cd, pwd and cat stay inside the sandbox', () => {
  const { root, svc, cleanup } = sandbox();
  try {
    const t = createTerminal({ fsService: svc, homeDir: () => root });
    const ls = t.run('ls', root);
    assert.ok(ls.lines.includes('Music/'));
    assert.ok(ls.lines.includes('notes.txt'));
    assert.ok(!ls.lines.includes('.secret'), 'hidden files need ls -a');
    assert.ok(t.run('ls -a', root).lines.includes('.secret'));

    const cd = t.run('cd Music', root);
    assert.equal(cd.cwd, path.join(root, 'Music'));
    assert.equal(t.run('pwd', cd.cwd).lines[0], path.join(root, 'Music'));
    assert.deepEqual(t.run('cat ../notes.txt', cd.cwd).lines, ['line one', 'line two']);

    // Escaping the sandbox is refused by the file service.
    assert.throws(() => t.run('cd ../..', root), /outside|not allowed|access|escape/i);
    assert.throws(() => t.run('cat ../../outside.txt', root));
    // Unknown commands never run a process.
    assert.match(t.run('rm -rf /', root).lines[0], /command not found/);
    assert.equal(t.run('cd', cd.cwd).cwd, root);
  } finally {
    cleanup();
  }
});

test('terminal: help lists only built-in commands and states it is not a shell', () => {
  const { root, svc, cleanup } = sandbox();
  try {
    const out = createTerminal({ fsService: svc, homeDir: () => root }).run('help', root).lines.join('\n');
    assert.match(out, /not a system shell/);
    assert.match(out, /ls/);
    assert.doesNotMatch(out, /sudo|bash|python/);
  } finally {
    cleanup();
  }
});

test('launcher: finds binaries on PATH and reports missing ones honestly', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-bin-'));
  try {
    assert.equal(findExecutable(['no-such-binary-xyz'], { PATH: dir }), null);
    const fake = path.join(dir, 'chromium');
    fs.writeFileSync(fake, '#!/bin/sh\n');
    fs.chmodSync(fake, 0o755);
    assert.equal(findExecutable(['chromium'], { PATH: dir }), fake);
    const l = createLauncher({ env: { PATH: dir } });
    assert.equal(l.status('chrome').installed, true);
    const none = createLauncher({ env: { PATH: fs.mkdtempSync(path.join(os.tmpdir(), 'empty-')) } });
    assert.equal(none.status('chrome').installed, false);
    assert.ok(none.status('chrome').hint);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('launcher: only http(s) addresses are accepted', () => {
  assert.equal(validateUrl('https://example.com/a'), 'https://example.com/a');
  assert.equal(validateUrl(''), null);
  assert.throws(() => validateUrl('file:///etc/passwd'), /http and https/);
  assert.throws(() => validateUrl('javascript:alert(1)'), /http and https/);
  assert.throws(() => validateUrl('not a url'), /not a valid URL/);
});

test('launcher: launching a missing application is refused, not faked', async () => {
  const l = createLauncher({ env: { PATH: '' } });
  await assert.rejects(() => l.launch('chrome', {}), /not installed/);
  await assert.rejects(() => l.launch('nope', {}), /unknown application/);
});

test('HTTP: media streaming supports Range requests for seeking', async () => {
  const { root, svc, cleanup } = sandbox();
  const server = createServer({ fsService: svc });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const get = (p, headers = {}) => new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: p, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
    }).on('error', reject);
  });
  try {
    const file = encodeURIComponent(path.join(root, 'Music', 'tone.mp3'));
    const full = await get(`/api/media?path=${file}`);
    assert.equal(full.status, 200);
    assert.equal(full.headers['content-type'], 'audio/mpeg');
    assert.equal(full.body, '0123456789');
    const part = await get(`/api/media?path=${file}`, { Range: 'bytes=2-4' });
    assert.equal(part.status, 206);
    assert.equal(part.body, '234');
    assert.equal(part.headers['content-range'], 'bytes 2-4/10');
    const tail = await get(`/api/media?path=${file}`, { Range: 'bytes=-3' });
    assert.equal(tail.body, '789');
    const bad = await get(`/api/media?path=${encodeURIComponent(path.join(root, 'notes.txt'))}`);
    assert.equal(bad.status, 415);
  } finally {
    server.close();
    cleanup();
  }
});

test('HTTP: terminal endpoint runs a command and returns lines', async () => {
  const { root, svc, cleanup } = sandbox();
  const guard = createGuard({ token: 'test-session-token' });
  const server = createServer({ fsService: svc, guard, terminal: createTerminal({ fsService: svc, homeDir: () => root }) });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const authorised = {
    'Content-Type': 'application/json',
    Origin: `http://127.0.0.1:${port}`,
    'X-Banana-Session': 'test-session-token',
  };
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/terminal`, {
      method: 'POST',
      headers: authorised,
      body: JSON.stringify({ line: 'ls', cwd: root }),
    });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.ok(body.lines.includes('notes.txt'));
    const bad = await fetch(`http://127.0.0.1:${port}/api/terminal`, {
      method: 'POST',
      headers: authorised,
      body: JSON.stringify({ line: 'cat ../../etc/passwd', cwd: root }),
    });
    assert.ok(bad.status >= 400);
  } finally {
    server.close();
    cleanup();
  }
});
