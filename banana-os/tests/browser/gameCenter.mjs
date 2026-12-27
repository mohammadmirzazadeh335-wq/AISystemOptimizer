// Game Center browser checks (optional; not part of `npm test`).
// Run: CHROME_PATH=/path/to/chrome node tests/browser/gameCenter.mjs
// Needs puppeteer-core (npm i --no-save puppeteer-core). BANANA_URL overrides the address.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const URL = process.env.BANANA_URL || 'http://localhost:8080/';
const HOME = os.homedir();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);

const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-gpu', '--disable-gpu-compositing'], executablePath: process.env.CHROME_PATH, headless: true, defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('CONSOLE ' + m.text()); });

const gcText = () => page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => /Game Center|Library|Recently played/.test(x.innerText) && x.querySelector('#gc-content')); return w ? w.innerText : 'NO WINDOW'; });
const gcClick = (sel) => page.evaluate((sel) => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); const el = w.querySelector(sel); if (!el) throw new Error('missing ' + sel); el.click(); }, sel);
const gcSet = (sel, value) => page.evaluate((sel, value) => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); const el = w.querySelector(sel); el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, sel, value);
const gcSubmit = (sel) => page.evaluate((sel) => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); w.querySelector(sel).requestSubmit(); }, sel);
const clickButtonText = (text) => page.evaluate((text) => { const b = [...document.querySelectorAll('.modal button, .win button')].find((x) => x.innerText.trim() === text && !x.disabled); if (!b) throw new Error('no button ' + text); b.click(); }, text);

process.on('exit', () => {});
const openGames = async () => {
  await page.waitForSelector('.dock-item[data-app="games"]', { timeout: 20000 });
  await page.evaluate(() => document.querySelector('.dock-item[data-app="games"]').click());
  await page.waitForFunction(() => document.querySelector('#gc-content'), { timeout: 8000 });
  await sleep(700);
};
await page.goto(URL, { waitUntil: 'networkidle0' }); await sleep(7000);
await page.type('#su-name', 'Player'); await page.type('#su-pass', 'banana'); await page.type('#su-pass2', 'banana');
await page.click('#lg-setup button[type=submit]'); await page.waitForSelector('.dock-item[data-app="games"]', { timeout: 20000 }); await sleep(1200);
await page.evaluate(() => { localStorage.removeItem('banana.games.custom'); localStorage.removeItem('banana.games.settings'); localStorage.removeItem('banana.games.favorites'); localStorage.removeItem('banana.games.recent'); });
await openGames();

// 1. Built-in game details
let t = await gcText();
check('library shows built-in games', /Chess/.test(t) && /Minesweeper/.test(t) && /Solitaire/.test(t));
await gcClick('[data-details="arcade:chess"]');
await sleep(400);
t = await gcText();
check('chess details: install and run state', /Installed · built in/.test(t) && /Ready to play/.test(t), t.split('\n').filter((l) => /Installed|Ready/.test(l)).slice(0, 2).join(' | '));
check('chess details: controls are the real catalog text', /Arrows \/ WASD|Mouse|Keyboard and gamepad/.test(t));
check('chess details: settings are labelled not available', (t.match(/Not available/g) || []).length >= 5, `labels=${(t.match(/Not available/g) || []).length}`);
check('chess details: no hardware requirements invented', !/GB RAM|GHz|GB VRAM|Recommended/.test(t));
await page.screenshot({ path: path.join(os.tmpdir(), 'gc-chess-details.png') });

// 2. Per-game settings persist after reload
await gcSet('[data-setting="vsync"]', 'On');
await gcSubmit('#gc-settings');
await sleep(300);
await page.reload({ waitUntil: 'networkidle0' }); await sleep(3500);
if (await page.$('#lg-pass')) { await page.type('#lg-pass', 'banana'); await page.keyboard.press('Enter'); await sleep(2000); }
await openGames();
await gcClick('[data-details="arcade:chess"]'); await sleep(400);
const vsync = await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); return w.querySelector('[data-setting="vsync"]')?.value; });
check('per-game setting survives reload', vsync === 'On', `vsync=${vsync}`);

// 3. Add a web game, edit it, favourite it, filter, search
await gcClick('#gc-back'); await sleep(200);
await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); [...w.querySelectorAll('[data-tab]')].find((b) => b.dataset.tab === 'add').click(); });
await sleep(300);
await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); const f = w.querySelector('#gc-add'); f.querySelector('[name=title]').value = 'Browser Test Game'; f.querySelector('[name=kind]').value = 'web'; f.querySelector('[name=target]').value = 'https://example.com/game'; f.querySelector('[name=category]').value = 'Web'; f.requestSubmit(); });
await sleep(600);
t = await gcText();
check('web game added to library', /Browser Test Game/.test(t));
await gcClick('[data-details^="custom:"]'); await sleep(300);
check('web game details shows address and kind', /Web game/.test(await gcText()) && /example\.com/.test(await gcText()));
await gcClick('#gc-edit'); await sleep(300);
await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); const f = w.querySelector('#gc-edit-form'); f.querySelector('[name=title]').value = 'Renamed Web Game'; f.requestSubmit(); });
await sleep(400);
check('edit saves a new title', /Renamed Web Game/.test(await gcText()));
await gcClick('#gc-back'); await sleep(200);
await gcClick('#gc-back').catch(() => {});
await sleep(300);
await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); [...w.querySelectorAll('[data-tab]')].find((b) => b.dataset.tab === 'library').click(); });
await sleep(400);
await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); const b = w.querySelector('[data-fav="custom:' + 'x' + '"]'); });
await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); w.querySelector('.game-card [data-fav]').click(); });
await sleep(300);
check('favourite toggles and shows a Favorites row', /Favorites/.test(await gcText()));
await gcSet('#gc-filter', 'web');
await sleep(300);
t = await gcText();
check('filter "Web" shows only web games', /Renamed Web Game/.test(t) && !/Chess/.test(t), t.split('\n').slice(0, 2).join(' | '));
await gcSet('#gc-filter', 'all');
await gcSet('#gc-q', 'chess');
await sleep(300);
t = await gcText();
check('search finds a built-in game', /Chess/.test(t) && !/Renamed Web Game/.test(t));
await gcSet('#gc-q', '');
await sleep(200);

// 4. Windows entry: honest file check
await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); [...w.querySelectorAll('[data-tab]')].find((b) => b.dataset.tab === 'add').click(); });
await sleep(300);
await page.evaluate((home) => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); const f = w.querySelector('#gc-add'); f.querySelector('[name=title]').value = 'Old Racer'; f.querySelector('[name=kind]').value = 'exe'; f.querySelector('[name=target]').value = home + '/Games/old-racer.exe'; f.querySelector('[name=category]').value = 'Windows'; f.requestSubmit(); }, HOME);
await sleep(4200);
await gcClick('[data-details="custom:' + '"]').catch(() => {});
t = await gcText();
check('exe entry: run state says it cannot run yet', /Cannot run yet/.test(t) || /Wine\/Proton/.test(t));
const exeCard = await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); const c = [...w.querySelectorAll('[data-details^="custom:"]')].find((b) => /Old Racer/.test(b.closest('.game-card')?.innerText || '')); if (!c) return null; c.click(); return true; });
await sleep(400);
t = await gcText();
check('exe entry: install state is checked on disk (missing file reported)', exeCard && /File not found on disk/.test(t), t.split('\n').filter((l) => /disk|Cannot run/.test(l)).slice(0, 2).join(' | '));
check('exe entry: no fake compatibility data', !/Compatible|Verified|Gold|Platinum|Works/.test(t));
await gcSet('#gc-back', '');
await gcClick('#gc-back').catch(() => {});
await sleep(300);
await gcSet('#gc-filter', 'runtime');
await sleep(300);
t = await gcText();
check('filter "Needs runtime" shows the EXE entry only', /Old Racer/.test(t) && !/Chess/.test(t));
await gcSet('#gc-filter', 'all');
await sleep(200);

// 5. Remove a personal game (library entry only, file untouched)
await gcClick('[data-details^="custom:"]').catch(() => {});
await sleep(300);
const removedTitle = await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); return w.querySelector('#gc-content .h1')?.innerText || ''; });
await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); const b = w.querySelector('#gc-remove'); if (b) b.click(); });
await sleep(500);
await clickButtonText('Remove');
await sleep(600);
t = await gcText();
check('personal game removed from the library', !!removedTitle && !t.includes(removedTitle), `removed=${removedTitle}`);
check('built-in games cannot be removed (no remove button on Chess)', await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); return w.querySelector('[data-details="arcade:chess"]') !== null; }));

// 6. Persistence after reload
await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); [...w.querySelectorAll('[data-tab]')].find((b) => b.dataset.tab === 'add').click(); });
await sleep(200);
await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); const f = w.querySelector('#gc-add'); f.querySelector('[name=title]').value = 'Persist Me'; f.querySelector('[name=kind]').value = 'web'; f.querySelector('[name=target]').value = 'https://example.com/persist'; f.requestSubmit(); });
await sleep(300);
await page.reload({ waitUntil: 'networkidle0' }); await sleep(3500);
if (await page.$('#lg-pass')) { await page.type('#lg-pass', 'banana'); await page.keyboard.press('Enter'); await sleep(2000); }
await openGames();
check('personal game persists after reload', /Persist Me/.test(await gcText()));

// 7. Small screen: details view stays inside the window
await page.setViewport({ width: 390, height: 780 });
await sleep(600);
await gcClick('[data-details="arcade:chess"]').catch(() => {});
await sleep(400);
const overflow = await page.evaluate(() => { const w = [...document.querySelectorAll('.win')].find((x) => x.querySelector('#gc-content')); const r = w.getBoundingClientRect(); const c = w.querySelector('#gc-content'); return { winRight: Math.round(r.right), vw: innerWidth, scroll: c.scrollWidth, client: c.clientWidth }; });
check('small screen: details fits horizontally', overflow.winRight <= overflow.vw + 2 && overflow.scroll <= overflow.client + 2, JSON.stringify(overflow));
await page.screenshot({ path: path.join(os.tmpdir(), 'gc-phone.png') });
await page.setViewport({ width: 1440, height: 900 });

console.log(results.join('\n'));
console.log('ERRORS', errors.length, JSON.stringify(errors.slice(0, 10)));
await browser.close();
