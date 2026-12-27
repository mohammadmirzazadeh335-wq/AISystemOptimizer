// Minesweeper rules: mine counts per difficulty, the first click is always
// safe, a loss reveals every mine, and clearing every safe cell wins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../public/js/games/logic.js';
import { MINE_LEVELS } from '../public/js/games/views.js';

const seeded = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

test('difficulty table matches the classic sizes', () => {
  assert.deepEqual(MINE_LEVELS.beginner, { label: 'Beginner', w: 9, h: 9, mines: 10 });
  assert.deepEqual(MINE_LEVELS.intermediate, { label: 'Intermediate', w: 16, h: 16, mines: 40 });
  assert.deepEqual(MINE_LEVELS.expert, { label: 'Expert', w: 30, h: 16, mines: 99 });
});

for (const [name, lv] of Object.entries(MINE_LEVELS)) {
  test(`minesweeper ${name}: exact mine count and first click is safe`, () => {
    for (let seed = 1; seed <= 20; seed++) {
      const first = Math.floor(seeded(seed)() * lv.w * lv.h);
      const s = L.mineCreate(lv.w, lv.h, lv.mines, first, seeded(seed));
      assert.equal(s.mine.filter(Boolean).length, lv.mines);
      assert.equal(s.mine[first], false, 'first click must never be a mine');
    }
  });
}

test('minesweeper: losing reveals every mine and keeps the state lost', () => {
  const s0 = L.mineCreate(9, 9, 10, -1, seeded(3));
  const mineIdx = s0.mine.findIndex(Boolean);
  const s1 = L.mineReveal(s0, mineIdx);
  assert.equal(s1.state, 'lost');
  assert.equal(s1.revealedMine, mineIdx);
  s0.mine.forEach((m, k) => { if (m) assert.equal(s1.open[k], true, `mine ${k} should be shown`); });
});

test('minesweeper: flags are kept after a loss', () => {
  const s0 = L.mineCreate(9, 9, 10, -1, seeded(5));
  const safe = s0.mine.findIndex((m) => !m);
  const flagged = L.mineToggleFlag(s0, safe);
  const mineIdx = s0.mine.findIndex(Boolean);
  const lost = L.mineReveal(flagged, mineIdx);
  assert.equal(lost.flag[safe], true);
});

test('minesweeper: revealing every safe cell wins', () => {
  let s = L.mineCreate(9, 9, 10, 0, seeded(11));
  s.mine.forEach((m, k) => { if (!m && s.state === 'playing') s = L.mineReveal(s, k); });
  assert.equal(s.state, 'won');
});
