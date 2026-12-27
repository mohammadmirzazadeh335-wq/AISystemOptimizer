import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createFsService, FsError } from '../server/lib/fsService.js';

function sandbox() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-fs-'));
  const root = path.join(base, 'root');
  const outside = path.join(base, 'outside');
  fs.mkdirSync(root);
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, 'secret.txt'), 'nope');
  fs.writeFileSync(path.join(root, 'a.txt'), 'hello');
  fs.writeFileSync(path.join(root, '.hidden'), 'x');
  fs.mkdirSync(path.join(root, 'docs'));
  fs.writeFileSync(path.join(root, 'docs', 'b.md'), '# b');
  const svc = createFsService({ roots: [root] });
  return { base, root, outside, svc, cleanup: () => fs.rmSync(base, { recursive: true, force: true }) };
}

test('list hides dotfiles by default and sorts folders first', () => {
  const { root, svc, cleanup } = sandbox();
  try {
    const names = svc.list(root).entries.map((e) => e.name);
    assert.deepEqual(names, ['docs', 'a.txt']);
    const all = svc.list(root, { showHidden: true }).entries.map((e) => e.name);
    assert.ok(all.includes('.hidden'));
    assert.equal(svc.list(root).parent, null, 'root has no parent inside sandbox');
  } finally {
    cleanup();
  }
});

test('paths outside the roots are refused, including via symlinks', () => {
  const { root, outside, svc, cleanup } = sandbox();
  try {
    assert.throws(() => svc.list(outside), (e) => e instanceof FsError && e.status === 403);
    assert.throws(() => svc.readText(path.join(outside, 'secret.txt')), (e) => e.status === 403);
    fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(root, 'escape'));
    assert.throws(() => svc.readText(path.join(root, 'escape')), (e) => e.status === 403);
  } finally {
    cleanup();
  }
});

test('mkdir, rename, copy, move and delete work inside the sandbox', () => {
  const { root, svc, cleanup } = sandbox();
  try {
    const made = svc.mkdir(root, 'New Folder');
    assert.ok(fs.statSync(made.path).isDirectory());
    assert.equal(svc.mkdir(root, 'New Folder').path.endsWith('New Folder 2'), true);

    const renamed = svc.rename(path.join(root, 'a.txt'), 'c.txt');
    assert.equal(path.basename(renamed.path), 'c.txt');

    const copied = svc.copy(path.join(root, 'docs'), root);
    assert.ok(fs.existsSync(path.join(copied.path, 'b.md')));

    const moved = svc.move(renamed.path, made.path);
    assert.ok(fs.existsSync(moved.path));
    assert.ok(!fs.existsSync(path.join(root, 'c.txt')));

    assert.throws(() => svc.remove(path.join(root, 'docs')), (e) => e.status === 409);
    svc.remove(path.join(root, 'docs'), { recursive: true });
    assert.ok(!fs.existsSync(path.join(root, 'docs')));
  } finally {
    cleanup();
  }
});

test('invalid names and folder-into-itself operations are rejected', () => {
  const { root, svc, cleanup } = sandbox();
  try {
    for (const bad of ['../x', 'a/b', '..', '', '.']) {
      assert.throws(() => svc.mkdir(root, bad), (e) => e.status === 400, `name ${JSON.stringify(bad)}`);
    }
    assert.throws(() => svc.move(path.join(root, 'docs'), path.join(root, 'docs')), (e) => e.status === 400);
    assert.throws(() => svc.copy(path.join(root, 'docs'), path.join(root, 'docs')), (e) => e.status === 400);
    assert.throws(() => svc.rename(root, 'x'), (e) => e.status === 403, 'roots cannot be renamed');
  } finally {
    cleanup();
  }
});

test('text preview flags binary files and images are type-checked', () => {
  const { root, svc, cleanup } = sandbox();
  try {
    assert.equal(svc.readText(path.join(root, 'a.txt')).text, 'hello');
    fs.writeFileSync(path.join(root, 'bin.dat'), Buffer.from([0, 1, 2, 3]));
    assert.equal(svc.readText(path.join(root, 'bin.dat')).binary, true);
    assert.throws(() => svc.imagePath(path.join(root, 'a.txt')), (e) => e.status === 415);
  } finally {
    cleanup();
  }
});
