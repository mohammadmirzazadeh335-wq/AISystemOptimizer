// Optional browser checks. Not part of `npm test` (needs a browser).
// Run: BANANA_URL=http://localhost:8080 CHROME_PATH=/path/to/chrome npm run test:browser
// Requires puppeteer-core (not a dependency): npm i --no-save puppeteer-core
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const URL = process.env.BANANA_URL || 'http://localhost:8080/';
const HOME = os.homedir();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(path.join(os.tmpdir(), 'banana-shots'), { recursive: true });
fs.mkdirSync(path.join(HOME, 'dnd-check', 'Dnd Target'), { recursive: true });
fs.writeFileSync(path.join(HOME, 'dnd-check', 'dnd-file.txt'), 'hi');
const results = [];
const check = (n, ok, x = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`);
const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-gpu', '--disable-gpu-compositing'], executablePath: process.env.CHROME_PATH, headless: true, defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('CONSOLE ' + m.text()); });
const winText = (title) => page.evaluate((title) => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('.win-title-text')?.textContent.trim() === title); return w ? w.innerText : 'NO WINDOW ' + title; }, title => title);
const last = (sel) => `[...document.querySelectorAll('.win')].pop().querySelector('${sel}')`;
const openApp = async (id) => { await page.evaluate((id) => document.querySelector(`.dock-item[data-app="${id}"]`)?.click(), id); await sleep(800); };
await page.goto(URL, { waitUntil: 'networkidle0' }); await sleep(7000);
await page.type('#su-name', 'Player'); await page.type('#su-pass', 'banana'); await page.type('#su-pass2', 'banana');
await page.click('#lg-setup button[type=submit]'); await sleep(2500);

// 1. Minesweeper: difficulty, counter, reset, first click
await openApp('arcade');
await page.evaluate(() => document.querySelector('[data-play="minesweeper"]').click()); await sleep(600);
let cells = await page.evaluate(() => [...document.querySelectorAll('.win')].pop().querySelectorAll('.mine-grid button').length);
check('minesweeper: beginner has 81 cells', cells === 81, `cells=${cells}`);
await page.evaluate(() => { const s = [...document.querySelectorAll('.win')].pop().querySelector('#mw-level'); s.value = 'expert'; s.dispatchEvent(new Event('change')); });
await sleep(400);
const expert = await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].pop(); return { cells: w.querySelectorAll('.mine-grid button').length, mines: w.querySelector('#mw-left').textContent }; });
check('minesweeper: expert board 480 cells, 99 mines', expert.cells === 480 && expert.mines === '99', JSON.stringify(expert));
await page.evaluate(() => [...document.querySelectorAll('.win')].pop().querySelector('.mine-grid button[data-i="0"]').click());
await sleep(300);
const opened = await page.evaluate(() => [...document.querySelectorAll('.win')].pop().querySelectorAll('.mine-grid button.open').length);
check('minesweeper: first click reveals cells', opened > 0, `open=${opened}`);
await page.evaluate(() => [...document.querySelectorAll('.win')].pop().querySelector('#mw-new').click()); await sleep(200);
const reset = await page.evaluate(() => [...document.querySelectorAll('.win')].pop().querySelectorAll('.mine-grid button.open').length);
check('minesweeper: New game clears the board', reset === 0);
// Force a loss: reveal a known mine through the view by reloading the arcade view is not possible
// deterministically, so the loss path is covered by tests/minesweeper.test.js.
await page.screenshot({ path: path.join(os.tmpdir(), 'banana-shots', 's26-minesweeper.png') });

// 2. File manager: real drag & drop moves a file on the backend
await openApp('files'); await sleep(800);
await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].pop(); w.querySelector('[data-root]')?.click(); });
await sleep(600);
const nav = await page.evaluate(() => [...document.querySelectorAll('.win')].pop().innerText);
check('file manager: can open the home folder', /Home|user/.test(nav));
await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].pop(); const b = [...w.querySelectorAll('.side-item')].find((x) => /Home/.test(x.innerText)); b?.click(); });
await sleep(400);
await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].pop(); const b = [...w.querySelectorAll('[data-path]')].find((x) => /dnd-check/.test(x.getAttribute('data-path'))); b?.click(); b?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); });
await sleep(700);
const inDnd = await page.evaluate(() => [...document.querySelectorAll('.win')].pop().innerText);
check('file manager: opens dnd-check folder', /dnd-file/.test(inDnd) && /Dnd Target/.test(inDnd), inDnd.split('\n').slice(0, 8).join(' | ').slice(0, 160));
const dragOk = await page.evaluate(() => {
  const w = [...document.querySelectorAll('.win')].pop();
  const src = [...w.querySelectorAll('[data-path]')].find((x) => /dnd-file\.txt$/.test(x.getAttribute('data-path')));
  const dst = [...w.querySelectorAll('[data-path]')].find((x) => /Dnd Target$/.test(x.getAttribute('data-path')));
  if (!src || !dst) return 'missing:' + !!src + ',' + !!dst;
  const dt = new DataTransfer();
  src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
  dst.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }));
  dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  src.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: dt }));
  return 'dispatched';
});
check('file manager: drag events dispatched', dragOk === 'dispatched', dragOk);
await sleep(1200);
const movedOnDisk = fs.existsSync(path.join(HOME, 'dnd-check', 'Dnd Target', 'dnd-file.txt')) && !fs.existsSync(path.join(HOME, 'dnd-check', 'dnd-file.txt'));
check('file manager: drag & drop moved the file on disk (backend)', movedOnDisk);
const afterDrop = await page.evaluate(() => [...document.querySelectorAll('.win')].pop().innerText);
check('file manager: list refreshed after drop', !/dnd-file\.txt/.test(afterDrop));
await page.screenshot({ path: path.join(os.tmpdir(), 'banana-shots', 's26-dnd.png') });

// 3. Backend off: the File Manager must show an explicit error, not crash
await page.setRequestInterception(true);
const blocked = [];
page.removeAllListeners('request');
page.on('request', (req) => { if (req.url().includes('/api/')) { blocked.push(req.url().split('?')[0]); req.abort(); } else req.continue(); });
await openApp('monitor'); await sleep(1200);
const perfOff = await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => /Performance/.test(x.querySelector('.win-title-text')?.textContent || '')); return w ? w.innerText : 'NO WINDOW'; });
check('performance: backend off shows N/A or an offline notice', /N\/A|offline|Offline|unavailable|not reachable|Backend/i.test(perfOff), perfOff.split('\n').slice(0, 4).join(' | ').slice(0, 160));
const fmWin = () => page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => /QUICK ACCESS|FAVORITES/i.test(x.innerText)); return w ? w.querySelector('.app-content, .app-main')?.innerText || '' : 'NO WINDOW'; });
await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => /QUICK ACCESS|FAVORITES/i.test(x.innerText)); w.querySelector('#fm-refresh').click(); });
await sleep(900);
const fmOff = await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => /QUICK ACCESS|FAVORITES/i.test(x.innerText)); return w ? w.innerText : 'NO WINDOW'; });
check('file manager: backend off shows an explicit offline or error notice', /Could not open this location|Start it with npm start/.test(fmOff), fmOff.split('\n').filter((l) => /Could not|fetch|backend/i.test(l)).slice(0, 2).join(' | ').slice(0, 160));
await page.setRequestInterception(false);
await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => /QUICK ACCESS|FAVORITES/i.test(x.innerText)); w.querySelector('#fm-refresh').click(); });
await sleep(900);
const fmBack = await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => /QUICK ACCESS|FAVORITES/i.test(x.innerText)); return w ? w.innerText : 'NO WINDOW'; });
check('file manager: recovers when the backend returns', !/Could not open this location/.test(fmBack) && /AISystemOptimizer|Music/.test(fmBack));
check('backend-off test: requests were blocked', blocked.length > 0, `blocked=${blocked.length}`);

// 4. Responsive: no window, dock or menubar may leave the viewport
const sizes = [[390, 780], [820, 600], [1280, 720], [1366, 768], [1920, 1080], [2560, 1440]];
for (const [w, h] of sizes) {
  await page.setViewport({ width: w, height: h }); await sleep(700);
  const bad = await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight; const out = [];
    const chk = (el, name) => { if (!el) return; const r = el.getBoundingClientRect(); if (r.width && (r.left < -2 || r.top < -2 || r.right > vw + 2 || r.bottom > vh + 2)) out.push(name + ' ' + Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.right) + ',' + Math.round(r.bottom)); };
    chk(document.getElementById('dock'), 'dock'); chk(document.getElementById('menubar'), 'menubar');
    document.querySelectorAll('.win').forEach((el, i) => chk(el, 'win' + i));
    return out;
  });
  check(`responsive ${w}x${h}: windows, dock and menubar inside viewport`, bad.length === 0, bad.join('; '));
  await page.screenshot({ path: `/tmp/browser/s26-${w}x${h}.png` });
}
await page.setViewport({ width: 1440, height: 900 });
console.log(results.join('\n'));
fs.rmSync(path.join(HOME, 'dnd-check'), { recursive: true, force: true });
console.log('ERRORS', errors.length, JSON.stringify(errors.slice(0, 10)));
await browser.close();
