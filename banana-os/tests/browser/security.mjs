// Browser security checks. Not part of `npm test` (needs Chrome and puppeteer-core).
// Run: CHROME_PATH=/path/to/chrome node tests/browser/security.mjs
// Needs puppeteer-core installed with --no-save.
//
// Everything runs against a temporary HOME, so the real home folder is never touched.
//  A. A real cross-site page (different origin) tries to create and delete files
//     with a classic form POST and a fetch. Nothing on disk may change.
//  B. The legitimate UI (same origin, session token) can still create a folder.
//  C. After the backend restarts (new session token), the open page's action is
//     refused, and the user sees the reason in a notification.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
    s.on('error', reject);
  });
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-browser-sec-'));
const home = path.join(tmp, 'home');
fs.mkdirSync(path.join(home, 'victim'), { recursive: true });
fs.writeFileSync(path.join(home, 'victim', 'keep.txt'), 'keep me');

let backend = null;
function startBackend(port) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['server/index.js'], {
      cwd: ROOT,
      env: { ...process.env, HOME: home, PORT: String(port), HOST: '127.0.0.1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    const timer = setTimeout(() => reject(new Error('backend did not start: ' + out)), 8000);
    child.stdout.on('data', (d) => {
      out += d;
      if (out.includes('running at')) {
        clearTimeout(timer);
        resolve(child);
      }
    });
    child.stderr.on('data', (d) => (out += d));
    child.on('exit', () => {});
  });
}
const stopBackend = () =>
  new Promise((resolve) => {
    if (!backend) return resolve();
    backend.once('exit', () => resolve());
    backend.kill();
    backend = null;
  });

const BACKEND_PORT = await freePort();
const ATTACKER_PORT = await freePort();
const BACKEND = `http://127.0.0.1:${BACKEND_PORT}`;
const ATTACKER = `http://127.0.0.1:${ATTACKER_PORT}`;

// The hostile page: a classic cross-site form POST and a no-cors fetch.
const attackerPage = `<!doctype html><meta charset="utf-8"><title>attacker</title>
<form id="f1" action="${BACKEND}/api/fs/mkdir" method="POST" enctype="text/plain">
  <input name='{"parent":"${home}","name":"form-hit","x":"' value='"}'>
</form>
<form id="f2" action="${BACKEND}/api/fs/delete" method="POST" enctype="text/plain">
  <input name='{"path":"${path.join(home, 'victim', 'keep.txt')}","x":"' value='"}'>
</form>
<script>
  fetch('${BACKEND}/api/fs/mkdir', { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({ parent: '${home}', name: 'fetch-hit' }) }).catch(() => {});
  fetch('${BACKEND}/api/fs/delete', { method: 'POST', mode: 'no-cors', body: JSON.stringify({ path: '${path.join(home, 'victim')}', recursive: true }) }).catch(() => {});
  setTimeout(() => { document.getElementById('f1').submit(); }, 300);
  setTimeout(() => { document.getElementById('f2').submit(); }, 900);
</script>`;
const attacker = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(attackerPage);
});
await new Promise((r) => attacker.listen(ATTACKER_PORT, '127.0.0.1', r));

backend = await startBackend(BACKEND_PORT);
const browser = await puppeteer.launch({
  args: ['--no-sandbox', '--disable-gpu', '--disable-gpu-compositing'],
  executablePath: process.env.CHROME_PATH,
  headless: true,
  defaultViewport: { width: 1280, height: 800 },
});

try {
  // ---- A. Cross-site attack ----
  const evil = await browser.newPage();
  const evilErrors = [];
  evil.on('pageerror', (e) => evilErrors.push(e.message));
  await evil.goto(ATTACKER, { waitUntil: 'load' });
  await sleep(3000);
  const hitForm = fs.existsSync(path.join(home, 'form-hit'));
  const hitFetch = fs.existsSync(path.join(home, 'fetch-hit'));
  const keep = fs.existsSync(path.join(home, 'victim', 'keep.txt'));
  const victimDir = fs.existsSync(path.join(home, 'victim'));
  check('A1 cross-site form POST creates nothing', !hitForm);
  check('A2 cross-site fetch POST creates nothing', !hitFetch);
  check('A3 cross-site POST cannot delete a file', keep, keep ? '' : 'keep.txt was deleted');
  check('A4 cross-site POST cannot delete a folder', victimDir);
  await evil.close();

  // ---- B. Legitimate UI ----
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) pageErrors.push('CONSOLE ' + m.text());
  });
  await page.goto(BACKEND, { waitUntil: 'networkidle0' });
  await page.waitForSelector('#su-name', { timeout: 20000 });
  await page.type('#su-name', 'Player');
  await page.type('#su-pass', 'banana');
  await page.type('#su-pass2', 'banana');
  await page.click('#lg-setup button[type=submit]');
  await page.waitForSelector('.dock-item[data-app="files"]', { timeout: 20000 });
  await sleep(1200);
  const token = await page.evaluate(() => document.querySelector('meta[name="banana-session"]')?.getAttribute('content') || '');
  check('B1 page carries a session token', token.length >= 40, `length ${token.length}`);

  const openFiles = async () => {
    await page.evaluate(() => document.querySelector('.dock-item[data-app="files"]').click());
    await page.waitForFunction(() => document.querySelector('#fm-new'), { timeout: 8000 });
    await sleep(600);
  };
  // Navigate the File Manager to the victim folder so the new folder appears there.
  const filesReady = async () => {
    await openFiles();
    await page.evaluate((p) => {
      const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#fm-new'));
      const crumb = [...w.querySelectorAll('[data-path]')].find((x) => x.getAttribute('data-path') === p);
      if (crumb) crumb.click();
    }, home);
    await sleep(700);
  };
  await filesReady();

  const createFolderViaUi = async (name) => {
    await page.evaluate(() => document.querySelector('#fm-new').click());
    await page.waitForSelector('.shell-modal-backdrop input', { timeout: 5000 });
    await page.evaluate((n) => {
      const input = document.querySelector('.shell-modal-backdrop input');
      input.value = n;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, name);
    await page.evaluate(() => document.querySelector('.shell-modal-backdrop button[type=submit]').click());
    await sleep(900);
  };

  await createFolderViaUi('UI Folder');
  check('B2 legitimate UI create folder works', fs.existsSync(path.join(home, 'UI Folder')));
  check('B3 the attacker did not get a folder of its own', !fs.existsSync(path.join(home, 'form-hit')) && !fs.existsSync(path.join(home, 'fetch-hit')));

  // Select an entry in the open File Manager by its path.
  const selectEntry = async (full) => {
    const ok = await page.evaluate((p) => {
      const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#fm-new'));
      const el = [...w.querySelectorAll('[data-path]')].find((x) => x.getAttribute('data-path') === p);
      if (!el) return false;
      el.click();
      return true;
    }, full);
    await sleep(300);
    return ok;
  };

  // B4: rename through the UI (toolbar button, prompt, backend).
  const folder = path.join(home, 'UI Folder');
  const renamedTo = path.join(home, 'UI Renamed');
  if (await selectEntry(folder)) {
    await page.evaluate(() => document.querySelector('#fm-rename').click());
    await page.waitForSelector('.shell-modal-backdrop input', { timeout: 5000 });
    await page.evaluate(() => {
      const input = document.querySelector('.shell-modal-backdrop input');
      input.value = 'UI Renamed';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.evaluate(() => document.querySelector('.shell-modal-backdrop button[type=submit]').click());
    await sleep(900);
  }
  check('B4 legitimate UI rename works', fs.existsSync(renamedTo) && !fs.existsSync(folder));

  // B5: delete through the UI (select, Delete button, confirm).
  if (await selectEntry(renamedTo)) {
    await page.evaluate(() => document.querySelector('#fm-delete').click());
    await page.waitForSelector('.shell-modal-backdrop [data-value="yes"]', { timeout: 5000 });
    await page.evaluate(() => document.querySelector('.shell-modal-backdrop [data-value="yes"]').click());
    await sleep(900);
  }
  check('B5 legitimate UI delete works', !fs.existsSync(renamedTo));
  check('B6 the user file outside the test folder is untouched', fs.existsSync(path.join(home, 'victim', 'keep.txt')));

  // ---- C. Stale session after a backend restart ----
  await stopBackend();
  backend = await startBackend(BACKEND_PORT);
  await sleep(500);
  await createFolderViaUi('Stale Token Folder');
  const stored = await page.evaluate(() => localStorage.getItem('banana.notifications') || '');
  check('C1 stale-token action is not performed', !fs.existsSync(path.join(home, 'Stale Token Folder')));
  check(
    'C2 user sees the authorisation reason',
    /session token is invalid|Reload Banana OS/i.test(stored),
    stored.match(/Blocked[^"\\]*/)?.[0]?.slice(0, 120) || 'no blocked notification found',
  );
  await page.screenshot({ path: path.join(os.tmpdir(), 'banana-shots', 'security-stale-token.png') }).catch(() => {});
  check('C3 no page errors other than expected 401 responses', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
  await page.close();
} finally {
  await browser.close();
  await stopBackend();
  attacker.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
