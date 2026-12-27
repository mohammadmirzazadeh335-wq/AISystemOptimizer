// Game Center rules: entry validation, filtering, per-game settings and recents.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Lib from '../public/js/games/library.js';

test('validateEntry accepts a web game with an https address', () => {
  const r = Lib.validateEntry({ title: ' Tetris ', kind: 'web', target: 'https://example.com/tetris', category: 'Web' });
  assert.equal(r.ok, true);
  assert.equal(r.value.title, 'Tetris');
});

test('validateEntry rejects web addresses that are not http(s)', () => {
  const r = Lib.validateEntry({ title: 'X', kind: 'web', target: 'javascript:alert(1)' });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(' '), /http/);
});

test('validateEntry requires a .exe path for Windows entries', () => {
  assert.equal(Lib.validateEntry({ title: 'Game', kind: 'exe', target: '/home/u/Games/game.exe' }).ok, true);
  const bad = Lib.validateEntry({ title: 'Game', kind: 'exe', target: '/home/u/Games/game.zip' });
  assert.equal(bad.ok, false);
});

test('validateEntry rejects an empty title and built-in kinds from the form', () => {
  assert.equal(Lib.validateEntry({ title: '  ', kind: 'web', target: 'https://a.b' }).ok, false);
  assert.equal(Lib.validateEntry({ title: 'A', kind: 'arcade', target: 'x' }).ok, false);
});

test('validateEntry caps the title and the note length', () => {
  assert.equal(Lib.validateEntry({ title: 'x'.repeat(61), kind: 'web', target: 'https://a.b' }).ok, false);
  const r = Lib.validateEntry({ title: 'A', kind: 'web', target: 'https://a.b', note: 'n'.repeat(500) });
  assert.equal(r.value.note.length, 300);
});

test('settings default to the documented values and drop unknown values', () => {
  const d = Lib.defaultSettings();
  assert.deepEqual(d, { resolution: 'Native', windowMode: 'Windowed', vsync: 'Off', fpsLimit: 'Unlimited', preset: 'Medium' });
  const s = Lib.sanitizeSettings({ resolution: '4K', vsync: 'On', fpsLimit: '999', preset: 'Ultra', extra: 1 });
  assert.equal(s.resolution, 'Native');
  assert.equal(s.vsync, 'On');
  assert.equal(s.fpsLimit, 'Unlimited');
  assert.equal(s.preset, 'Ultra');
  assert.equal('extra' in s, false);
});

const games = [
  { key: 'arcade:chess', title: 'Chess', category: 'Strategy', kind: 'arcade', installed: true },
  { key: 'custom:w1', title: 'Puzzle Hub', category: 'Web', kind: 'web', installed: true, note: 'daily puzzles' },
  { key: 'custom:e1', title: 'Old Racer', category: 'Windows', kind: 'exe', installed: false },
];

test('filterGames matches title, category and note text', () => {
  assert.deepEqual(Lib.filterGames(games, { query: 'chess' }).map((g) => g.key), ['arcade:chess']);
  assert.deepEqual(Lib.filterGames(games, { query: 'daily' }).map((g) => g.key), ['custom:w1']);
  assert.deepEqual(Lib.filterGames(games, { query: 'windows' }).map((g) => g.key), ['custom:e1']);
});

test('filterGames applies installed, favourites, web and runtime filters', () => {
  assert.deepEqual(Lib.filterGames(games, { filter: 'installed' }).map((g) => g.key), ['arcade:chess', 'custom:w1']);
  assert.deepEqual(Lib.filterGames(games, { filter: 'favorites', favorites: ['custom:e1'] }).map((g) => g.key), ['custom:e1']);
  assert.deepEqual(Lib.filterGames(games, { filter: 'web' }).map((g) => g.key), ['custom:w1']);
  assert.deepEqual(Lib.filterGames(games, { filter: 'runtime' }).map((g) => g.key), ['custom:e1']);
});

test('pushRecent keeps newest first, no duplicates, capped', () => {
  let list = [];
  for (const k of ['a', 'b', 'a', 'c']) list = Lib.pushRecent(list, k, 3);
  assert.deepEqual(list, ['c', 'a', 'b']);
  let long = [];
  for (let i = 0; i < 15; i++) long = Lib.pushRecent(long, 'k' + i);
  assert.equal(long.length, 10);
  assert.equal(long[0], 'k14');
});

test('checkCover accepts images up to 300 KB only', () => {
  assert.equal(Lib.checkCover({ type: 'image/png', size: 1000 }).ok, true);
  assert.equal(Lib.checkCover({ type: 'image/svg+xml', size: 1000 }).ok, false);
  assert.equal(Lib.checkCover({ type: 'image/png', size: 400 * 1024 }).ok, false);
  assert.equal(Lib.checkCover(null).ok, false);
});
