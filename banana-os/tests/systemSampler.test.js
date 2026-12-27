import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { parseMeminfo, parseProcNetDev, parseThermalZones, parseNvidiaSmi, createSystemSampler } from '../server/lib/systemSampler.js';
import { createServer } from '../server/index.js';
import { createFsService } from '../server/lib/fsService.js';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

test('parseMeminfo reads MemTotal and MemAvailable in bytes', () => {
  const m = parseMeminfo('MemTotal:       16000000 kB\nMemFree:  1000 kB\nMemAvailable:    4000000 kB\n');
  assert.equal(m.total, 16000000 * 1024);
  assert.equal(m.available, 4000000 * 1024);
  assert.equal(m.used, (16000000 - 4000000) * 1024);
  assert.equal(parseMeminfo('garbage'), null);
});

test('parseProcNetDev sums non-loopback traffic', () => {
  const text = [
    'Inter-|   Receive                                                |  Transmit',
    ' face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed',
    '    lo: 999 1 0 0 0 0 0 0 999 1 0 0 0 0 0 0',
    '  eth0: 100 1 0 0 0 0 0 0 200 1 0 0 0 0 0 0',
    ' wlan0: 50 1 0 0 0 0 0 0 25 1 0 0 0 0 0 0',
  ].join('\n');
  assert.deepEqual(parseProcNetDev(text), { rx: 150, tx: 225 });
});

test('parseThermalZones returns the hottest zone in Celsius or null', () => {
  assert.equal(parseThermalZones(['45000', '61500', '0']), 61.5);
  assert.equal(parseThermalZones([]), null);
});

test('parseNvidiaSmi decodes a driver line and rejects junk', () => {
  const gpu = parseNvidiaSmi('37, 55, 1024, 8192\n');
  assert.equal(gpu.usage, 37);
  assert.equal(gpu.temperature, 55);
  assert.equal(gpu.memoryTotal, 8192 * 1024 * 1024);
  assert.equal(parseNvidiaSmi('[Not Supported]'), null);
});

test('sampler reports real CPU/memory data for this host', async () => {
  const s = createSystemSampler({ gpuIntervalMs: 60000 });
  const sample = await s.sample();
  assert.equal(sample.cpu.cores, os.cpus().length);
  assert.ok(sample.memory.total > 0);
  assert.ok(sample.cpu.usage >= 0 && sample.cpu.usage <= 100);
});

test('HTTP API: health, system, fs list and fs guard', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-api-'));
  fs.writeFileSync(path.join(base, 'hi.txt'), 'hi');
  const server = createServer({ fsService: createFsService({ roots: [base] }), sampler: createSystemSampler() });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const get = (p) =>
    new Promise((resolve, reject) => {
      http.get({ host: '127.0.0.1', port, path: p }, (res) => {
        let d = '';
        res.on('data', (c) => (d += c));
        res.on('end', () => resolve({ status: res.statusCode, body: d }));
      }).on('error', reject);
    });
  try {
    const health = await get('/api/health');
    assert.equal(health.status, 200);
    assert.equal(JSON.parse(health.body).ok, true);

    const sys = await get('/api/system');
    assert.equal(sys.status, 200);
    assert.ok(JSON.parse(sys.body).memory);

    const list = JSON.parse((await get(`/api/fs/list?path=${encodeURIComponent(base)}`)).body);
    assert.deepEqual(list.entries.map((e) => e.name), ['hi.txt']);

    const denied = await get('/api/fs/list?path=/etc');
    assert.equal(denied.status, 403);

    const trav = await get('/index.html/../../package.json');
    assert.notEqual(trav.status, 200, 'static traversal must not escape public/');

    const index = await get('/');
    assert.equal(index.status, 200);
  } finally {
    server.close();
    fs.rmSync(base, { recursive: true, force: true });
  }
});
