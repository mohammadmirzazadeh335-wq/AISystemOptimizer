// Klondike rules: deal shape, stacking rules, stock cycling, auto-flip, win.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../public/js/games/solitaire.js';

const card = (s, r, up = true) => ({ s, r, up });

function blank() {
  return {
    tableau: Array.from({ length: 7 }, () => []),
    stock: [],
    waste: [],
    foundations: { S: [], H: [], D: [], C: [] },
    drawCount: 1,
    moves: 0,
  };
}

test('deal: 28 tableau cards with one face-up per column, 24 in stock, 52 total', () => {
  const g = S.newGame({ rng: () => 0.42 });
  const onTable = g.tableau.reduce((n, c) => n + c.length, 0);
  assert.equal(onTable, 28);
  g.tableau.forEach((col, i) => {
    assert.equal(col.length, i + 1);
    assert.equal(col[col.length - 1].up, true);
    assert.ok(col.slice(0, -1).every((c) => !c.up));
  });
  assert.equal(g.stock.length, 24);
  assert.equal(onTable + g.stock.length, 52);
});

test('tableau stacking: alternating colours, descending rank; kings only on empty columns', () => {
  assert.equal(S.canStackOnTableau(card('H', 6), card('S', 7)), true);
  assert.equal(S.canStackOnTableau(card('S', 6), card('H', 7)), true);
  assert.equal(S.canStackOnTableau(card('S', 6), card('C', 7)), false);
  assert.equal(S.canStackOnTableau(card('H', 6), card('D', 7)), false); // same colour
  assert.equal(S.canStackOnTableau(card('H', 5), card('S', 7)), false); // wrong rank
  assert.equal(S.canStackOnTableau(card('H', 13), null), true);
  assert.equal(S.canStackOnTableau(card('H', 12), null), false);
});

test('foundations: aces first, then same suit ascending', () => {
  assert.equal(S.canStackOnFoundation(card('H', 1), []), true);
  assert.equal(S.canStackOnFoundation(card('H', 2), []), false);
  assert.equal(S.canStackOnFoundation(card('H', 2), [card('H', 1)]), true);
  assert.equal(S.canStackOnFoundation(card('D', 2), [card('H', 1)]), false);
});

test('an invalid run cannot be picked up as a unit', () => {
  const g = blank();
  g.tableau[0] = [card('S', 9), card('D', 7)];
  g.tableau[1] = [card('H', 8)];
  assert.equal(S.move(g, { from: 'tab', col: 0, n: 2 }, { to: 'tab', col: 1 }), null);
});

test('moving a run between columns, and the illegal move returns null', () => {
  const g = blank();
  g.tableau[0] = [card('S', 9), card('H', 8)];
  g.tableau[1] = [card('H', 10)];
  const next = S.move(g, { from: 'tab', col: 0, n: 2 }, { to: 'tab', col: 1 });
  assert.ok(next);
  assert.equal(next.tableau[0].length, 0);
  assert.deepEqual(next.tableau[1].map((c) => `${c.s}${c.r}`), ['H10', 'S9', 'H8']);
  assert.equal(S.move(g, { from: 'tab', col: 0, n: 2 }, { to: 'tab', col: 0 }), null);
  assert.equal(S.move(g, { from: 'tab', col: 0, n: 1 }, { to: 'tab', col: 1 }), null);
});

test('moving a card reveals the face-down card beneath it', () => {
  const g = blank();
  g.tableau[0] = [card('S', 13, false), card('H', 5)];
  g.tableau[1] = [card('C', 6)];
  const next = S.move(g, { from: 'tab', col: 0, n: 1 }, { to: 'tab', col: 1 });
  assert.equal(next.tableau[0][0].up, true);
});

test('stock draws to the waste; an empty stock recycles the waste', () => {
  const g = blank();
  g.stock = [card('S', 2, false), card('S', 3, false)];
  const d1 = S.drawCards(g);
  assert.equal(d1.stock.length, 1);
  assert.equal(d1.waste[0].up, true);
  const d2 = S.drawCards(d1);
  assert.equal(d2.stock.length, 0);
  assert.equal(d2.waste.length, 2);
  const recycled = S.drawCards(d2);
  assert.equal(recycled.waste.length, 0);
  assert.equal(recycled.stock.length, 2);
  assert.ok(recycled.stock.every((c) => !c.up));
  assert.equal(S.drawCards(blank()), null);
});

test('auto-play finds the right foundation for a double-click', () => {
  const g = blank();
  g.tableau[0] = [card('H', 1)];
  assert.deepEqual(S.autoTarget(g, { from: 'tab', col: 0, n: 1 }), { to: 'found', suit: 'H' });
});

test('winning: 52 cards on the foundations', () => {
  const g = blank();
  for (const s of S.SUITS) g.foundations[s] = Array.from({ length: 13 }, (_, i) => card(s, i + 1));
  assert.equal(S.isWon(g), true);
  g.foundations.H.pop();
  assert.equal(S.isWon(g), false);
});

test('a fresh deal is playable', () => {
  assert.equal(S.hasAnyMove(S.newGame({ rng: () => 0.7 })), true);
});
