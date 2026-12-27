// Properties dialog data: stat() must report real values for files and folders
// and must refuse paths outside the sandbox.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createFsService, FsError } from '../server/lib/fsService.js';

function setup() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-stat-'));
  const root = path.join(base, 'root');
  const outside = path.join(base, 'outside');
  fs.mkdirSync(root);
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, 'secret.txt'), 'nope');
  fs.writeFileSync(path.join(root, 'a.txt'), 'hello');
  fs.mkdirSync(path.join(root, 'docs'));
  return { base, root, outside, svc: createFsService({ roots: [root] }), cleanup: () => fs.rmSync(base, { recursive: true, force: true }) };
}

test('stat reports size and modified time for a file', () => {
  const t = setup();
  try {
    const st = t.svc.stat(path.join(t.root, 'a.txt'));
    assert.equal(st.type, 'file');
    assert.equal(st.size, 5);
    assert.ok(!Number.isNaN(Date.parse(st.mtime)));
    assert.equal(st.link, false);
  } finally { t.cleanup(); }
});

test('stat reports a folder with no size (size is not calculated)', () => {
  const t = setup();
  try {
    const st = t.svc.stat(path.join(t.root, 'docs'));
    assert.equal(st.type, 'dir');
    assert.equal(st.size, null);
  } finally { t.cleanup(); }
});

test('stat refuses paths outside the sandbox', () => {
  const t = setup();
  try {
    assert.throws(() => t.svc.stat(path.join(t.outside, 'secret.txt')), (err) => err instanceof FsError);
  } finally { t.cleanup(); }
});
