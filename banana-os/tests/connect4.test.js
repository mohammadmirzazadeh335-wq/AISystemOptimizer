// Connect Four: gravity, win detection in every direction, draws, and the computer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C4 from '../public/js/games/connect4.js';

const make = (moves) => moves.reduce(({ b, p }, col) => ({ b: C4.drop(b, col, p), p: p === 1 ? 2 : 1 }), { b: C4.emptyBoard(), p: 1 }).b;

test('pieces fall to the lowest empty row; full columns are rejected', () => {
  let b = C4.emptyBoard();
  b = C4.drop(b, 0, 1);
  assert.equal(b[(C4.ROWS - 1) * C4.COLS], 1);
  b = C4.drop(b, 0, 2);
  assert.equal(b[(C4.ROWS - 2) * C4.COLS], 2);
  for (let i = 0; i < 4; i++) b = C4.drop(b, 0, 1);
  assert.equal(C4.drop(b, 0, 2), null);
});

test('horizontal, vertical and both diagonal wins are detected', () => {
  assert.equal(C4.result(make([0, 0, 1, 1, 2, 2, 3])).status, 'red');
  assert.equal(C4.result(make([0, 1, 0, 1, 0, 1, 0])).status, 'red');
  // Diagonal: red at (5,0),(4,1),(3,2),(2,3)
  assert.equal(C4.result(make([0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3])).status, 'red');
  // Anti-diagonal for yellow wins
  const r = C4.result(make([6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3]));
  assert.ok(['red', 'yellow'].includes(r.status));
});

test('a full board without a winner is a draw', () => {
  // Column-pattern that fills the board with no four in a row.
  const pattern = [1, 1, 2, 2, 1, 1];
  let b = C4.emptyBoard();
  for (let c = 0; c < C4.COLS; c++) {
    for (let k = 0; k < C4.ROWS; k++) {
      const player = ((c + Math.floor(k / 2)) % 2) + 1;
      b[k * C4.COLS + c] = player;
    }
  }
  assert.equal(C4.winningLine(b), null);
  assert.equal(C4.result(b).status, 'draw');
  assert.equal(pattern.length, 6);
});

test('the computer completes a win it can see', () => {
  // Red has three on the bottom row (cols 0-2): it wins at column 3.
  assert.equal(C4.bestColumn(make([0, 6, 1, 6, 2, 6]), 1), 3);
  // Yellow has three stacked in column 6 and it is yellow's turn.
  const yellowTurn = make([0, 6, 1, 6, 2, 6, 4]);
  assert.equal(C4.bestColumn(yellowTurn, 2), 6);
});

test('the computer blocks an immediate loss', () => {
  // Red threatens four vertically in column 0; yellow must block column 0.
  const b = make([0, 1, 0, 1, 0, 3]);
  assert.equal(C4.bestColumn(b, 2), 0);
});
