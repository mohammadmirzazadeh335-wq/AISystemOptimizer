import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../public/js/games/logic.js';

// Deterministic RNG for repeatable boards.
const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

test('snake moves, eats food and grows', () => {
  let s = L.snakeCreate(10, 10, seeded(1));
  s = { ...s, food: { x: s.snake[0].x + 1, y: s.snake[0].y } };
  const before = s.snake.length;
  s = L.snakeTick(s, seeded(2));
  assert.equal(s.snake.length, before + 1);
  assert.equal(s.score, 10);
  assert.equal(s.alive, true);
});

test('snake dies on walls and on its own body; reversal is ignored', () => {
  let s = L.snakeCreate(6, 6, seeded(3));
  s = L.snakeTurn(s, 'up');
  s = L.snakeTurn(s, 'down'); // reversal into body: ignored
  assert.equal(s.queued, 'up');
  for (let i = 0; i < 10 && s.alive; i++) s = L.snakeTick(s, seeded(4));
  assert.equal(s.alive, false, 'hits the top wall');
});

test('2048 slides and merges a row correctly', () => {
  assert.deepEqual(L.slideLine([2, 2, 4, 4]), { line: [4, 8, 0, 0], gained: 12 });
  assert.deepEqual(L.slideLine([2, 0, 2, 2]), { line: [4, 2, 0, 0], gained: 4 });
  assert.deepEqual(L.slideLine([0, 0, 0, 0]), { line: [0, 0, 0, 0], gained: 0 });
});

test('2048 move in every direction and detects no-op moves', () => {
  const board = [
    2, 0, 0, 2,
    2, 0, 0, 0,
    0, 0, 0, 0,
    0, 0, 0, 4,
  ];
  const left = L.move2048(board, 'left');
  assert.equal(left.moved, true);
  assert.equal(left.board[0], 4);
  const down = L.move2048(board, 'down');
  assert.equal(down.board[12], 4, 'column merge lands at the bottom');
  const noop = L.move2048([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2], 'left');
  assert.equal(noop.moved, false);
});

test('2048 game-over detection', () => {
  const full = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
  assert.equal(L.canMove2048(full), false);
  assert.equal(L.canMove2048([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 0]), true);
});

test('tic tac toe detects rows, columns, diagonals and draws', () => {
  assert.equal(L.tttResult(['X', 'X', 'X', '', '', '', '', '', '']).winner, 'X');
  assert.equal(L.tttResult(['O', '', '', 'O', '', '', 'O', '', '']).winner, 'O');
  assert.equal(L.tttResult(['X', '', '', '', 'X', '', '', '', 'X']).winner, 'X');
  assert.equal(L.tttResult(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X']).winner, 'draw');
  assert.equal(L.tttResult(['', '', '', '', '', '', '', '', '']).winner, null);
});

test('tic tac toe computer never loses', () => {
  // Play the computer (O) against random X moves across many games.
  for (let game = 0; game < 200; game++) {
    const rng = seeded(game + 11);
    let b = new Array(9).fill('');
    let turn = 'X';
    for (let guard = 0; guard < 9; guard++) {
      const r = L.tttResult(b);
      if (r.winner) break;
      let i;
      if (turn === 'X') {
        const free = b.map((v, k) => (v ? -1 : k)).filter((k) => k >= 0);
        i = free[Math.floor(rng() * free.length)];
      } else {
        i = L.tttBestMove(b, 'O');
      }
      assert.ok(b[i] === '', 'move on an empty cell');
      b[i] = turn;
      turn = turn === 'X' ? 'O' : 'X';
    }
    assert.notEqual(L.tttResult(b).winner, 'X', `game ${game} lost to random play`);
  }
});

test('minesweeper: first click is safe and flood-fills zeros', () => {
  const s0 = L.mineCreate(9, 9, 10, 40, seeded(7));
  assert.equal(s0.mine[40], false);
  const s1 = L.mineReveal(s0, 40);
  assert.ok(s1.open[40]);
  assert.notEqual(s1.state, 'lost');
  const opened = s1.open.filter(Boolean).length;
  assert.ok(opened >= 1);
});

test('minesweeper: revealing a mine loses; flags block reveals', () => {
  const s0 = L.mineCreate(5, 5, 3, -1, seeded(9));
  const mineIdx = s0.mine.findIndex(Boolean);
  const flagged = L.mineToggleFlag(s0, mineIdx);
  assert.equal(L.mineReveal(flagged, mineIdx).open[mineIdx], false, 'flagged cell stays closed');
  const lost = L.mineReveal(s0, mineIdx);
  assert.equal(lost.state, 'lost');
});

test('minesweeper: revealing every safe cell wins', () => {
  let s = L.mineCreate(4, 4, 2, 0, seeded(5));
  for (let i = 0; i < 16; i++) if (!s.mine[i]) s = L.mineReveal(s, i);
  assert.equal(s.state, 'won');
});

test('sudoku: generated solution is valid and puzzle matches it', () => {
  const { puzzle, solution } = L.sudokuPuzzle(40, seeded(21));
  assert.equal(solution.length, 81);
  for (let i = 0; i < 81; i++) {
    if (puzzle[i]) assert.equal(puzzle[i], solution[i]);
    const copy = solution.slice();
    copy[i] = 0;
    assert.equal(L.sudokuValid(copy, i, solution[i]), true, `cell ${i} valid in solution`);
  }
  assert.equal(L.sudokuConflicts(solution).size, 0);
  assert.equal(puzzle.filter((v) => v === 0).length, 40);
});

test('sudoku: conflicts are detected', () => {
  const { solution } = L.sudokuPuzzle(0, seeded(3));
  const bad = solution.slice();
  bad[0] = bad[1]; // duplicate in the same row
  assert.ok(L.sudokuConflicts(bad).has(0));
  assert.ok(L.sudokuConflicts(bad).has(1));
});

test('pong: ball bounces off walls and scores when it passes a paddle', () => {
  let s = L.pongCreate({ w: 200, h: 100, speed: 5 });
  s = { ...s, ball: { x: 100, y: 2, vx: 0, vy: -4 }, left: 0, right: 0 };
  s = L.pongStep(s, {});
  assert.ok(s.ball.vy > 0, 'bounced off the top wall');

  s = { ...s, ball: { x: 2, y: 90, vx: -5, vy: 0 }, left: 0 };
  s = L.pongStep(s, {});
  assert.deepEqual(s.score, [0, 1], 'right player scores when the left paddle misses');
});

test('pong: paddle hit reverses the ball and the game ends at 7 points', () => {
  let s = L.pongCreate({ w: 200, h: 100, speed: 5 });
  s = { ...s, ball: { x: 19, y: 50, vx: -5, vy: 0 }, left: 40 };
  s = L.pongStep(s, {});
  assert.ok(s.ball.vx > 0, 'returned to the right');

  // Right player is at 6 and scores again: the ball passes the left paddle, which is far away.
  s = { ...s, score: [0, 6], ball: { x: 2, y: 10, vx: -5, vy: 0 }, left: 30, right: 0 };
  s = L.pongStep(s, {});
  assert.equal(s.winner, 'right');
});
