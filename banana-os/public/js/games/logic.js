// Pure game rules for Banana Arcade. No DOM access here, so every rule is
// unit-tested in Node (tests/games.test.js). Randomness is injected via `rng`.

export const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};
const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

/* ---------- Snake ---------- */

export function snakeCreate(w = 20, h = 20, rng = Math.random) {
  const mid = Math.floor(h / 2);
  const x0 = Math.floor(w / 2);
  const snake = [{ x: x0, y: mid }, { x: x0 - 1, y: mid }, { x: x0 - 2, y: mid }];
  const s = { w, h, snake, dir: 'right', queued: 'right', food: null, score: 0, alive: true };
  s.food = snakeFood(s, rng);
  return s;
}

export function snakeFood(state, rng = Math.random) {
  const taken = new Set(state.snake.map((p) => `${p.x},${p.y}`));
  const free = [];
  for (let y = 0; y < state.h; y++) for (let x = 0; x < state.w; x++) if (!taken.has(`${x},${y}`)) free.push({ x, y });
  if (!free.length) return null;
  return free[Math.floor(rng() * free.length)];
}

/** Queues a turn. A reversal into the body is ignored, as in classic Snake. */
export function snakeTurn(state, dir) {
  if (!state.alive || !DIRS[dir]) return state;
  // Compare with the queued direction so two quick key presses cannot
  // make a 180-degree turn into the body.
  if (OPPOSITE[state.queued] === dir) return state;
  return { ...state, queued: dir };
}

export function snakeTick(state, rng = Math.random) {
  if (!state.alive) return state;
  const d = DIRS[state.queued];
  const head = state.snake[0];
  const nx = head.x + d.x;
  const ny = head.y + d.y;
  const eats = state.food && nx === state.food.x && ny === state.food.y;
  const body = eats ? state.snake : state.snake.slice(0, -1);
  const hitsWall = nx < 0 || ny < 0 || nx >= state.w || ny >= state.h;
  const hitsSelf = body.some((p) => p.x === nx && p.y === ny);
  if (hitsWall || hitsSelf) return { ...state, alive: false, dir: state.queued };
  const next = { ...state, dir: state.queued, snake: [{ x: nx, y: ny }, ...body] };
  if (eats) {
    next.score = state.score + 10;
    next.food = snakeFood(next, rng);
    if (!next.food) next.alive = false; // board full: the player wins by filling it
  }
  return next;
}

/* ---------- 2048 ---------- */

/** Slides and merges one line toward index 0. Returns the new line and points gained. */
export function slideLine(line) {
  const tiles = line.filter((v) => v);
  const out = [];
  let gained = 0;
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] && tiles[i] === tiles[i + 1]) {
      const v = tiles[i] * 2;
      out.push(v);
      gained += v;
      i++;
    } else {
      out.push(tiles[i]);
    }
  }
  while (out.length < line.length) out.push(0);
  return { line: out, gained };
}

/** Board is a flat array of 16 numbers (0 = empty). Returns { board, gained, moved }. */
export function move2048(board, dir) {
  const next = board.slice();
  let gained = 0;
  for (let i = 0; i < 4; i++) {
    const idx = [];
    for (let j = 0; j < 4; j++) {
      if (dir === 'left') idx.push(i * 4 + j);
      if (dir === 'right') idx.push(i * 4 + (3 - j));
      if (dir === 'up') idx.push(j * 4 + i);
      if (dir === 'down') idx.push((3 - j) * 4 + i);
    }
    const res = slideLine(idx.map((k) => board[k]));
    gained += res.gained;
    idx.forEach((k, j) => {
      next[k] = res.line[j];
    });
  }
  const moved = next.some((v, k) => v !== board[k]);
  return { board: next, gained, moved };
}

export function addRandomTile(board, rng = Math.random) {
  const empty = [];
  board.forEach((v, i) => {
    if (!v) empty.push(i);
  });
  if (!empty.length) return board;
  const idx = empty[Math.floor(rng() * empty.length)];
  const next = board.slice();
  next[idx] = rng() < 0.9 ? 2 : 4;
  return next;
}

export function canMove2048(board) {
  if (board.some((v) => !v)) return true;
  return ['left', 'right', 'up', 'down'].some((d) => move2048(board, d).moved);
}

/* ---------- Tic Tac Toe ---------- */

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

/** Returns { winner: 'X'|'O'|'draw'|null, line: number[] | null }. */
export function tttResult(b) {
  for (const line of LINES) {
    const [a, c, d] = line;
    if (b[a] && b[a] === b[c] && b[a] === b[d]) return { winner: b[a], line };
  }
  if (b.every((v) => v)) return { winner: 'draw', line: null };
  return { winner: null, line: null };
}

/** Perfect-play move for `player` (minimax). Returns an index 0-8 or -1. */
export function tttBestMove(b, player) {
  const other = player === 'X' ? 'O' : 'X';
  const score = (board, turn, depth) => {
    const r = tttResult(board);
    if (r.winner === player) return 10 - depth;
    if (r.winner === other) return depth - 10;
    if (r.winner === 'draw') return 0;
    const nextTurn = turn === 'X' ? 'O' : 'X';
    const scores = [];
    board.forEach((v, i) => {
      if (!v) {
        const copy = board.slice();
        copy[i] = turn;
        scores.push(score(copy, nextTurn, depth + 1));
      }
    });
    return turn === player ? Math.max(...scores) : Math.min(...scores);
  };
  let best = -1;
  let bestScore = -Infinity;
  b.forEach((v, i) => {
    if (v) return;
    const copy = b.slice();
    copy[i] = player;
    const s = score(copy, other, 1);
    if (s > bestScore) {
      bestScore = s;
      best = i;
    }
  });
  return best;
}

/* ---------- Minesweeper ---------- */

export function mineCreate(w, h, mines, safeIndex = -1, rng = Math.random) {
  const total = w * h;
  const mine = new Array(total).fill(false);
  let placed = 0;
  while (placed < mines) {
    const i = Math.floor(rng() * total);
    if (mine[i] || i === safeIndex) continue;
    mine[i] = true;
    placed++;
  }
  const near = new Array(total).fill(0);
  for (let i = 0; i < total; i++) {
    near[i] = neighbours(i, w, h).filter((n) => mine[n]).length;
  }
  return {
    w, h, mines,
    mine, near,
    open: new Array(total).fill(false),
    flag: new Array(total).fill(false),
    state: 'playing',
  };
}

export function neighbours(i, w, h) {
  const x = i % w;
  const y = Math.floor(i / w);
  const out = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) out.push(ny * w + nx);
    }
  }
  return out;
}

/** Reveals a cell (flood-fill for zeros). Returns a new state. */
export function mineReveal(state, i) {
  if (state.state !== 'playing' || state.open[i] || state.flag[i]) return state;
  const open = state.open.slice();
  if (state.mine[i]) {
    // Losing reveals every mine so the player can see the whole board.
    state.mine.forEach((isMine, k) => { if (isMine) open[k] = true; });
    open[i] = true;
    return { ...state, open, state: 'lost', revealedMine: i };
  }
  const queue = [i];
  while (queue.length) {
    const c = queue.pop();
    if (open[c] || state.flag[c]) continue;
    open[c] = true;
    if (state.near[c] === 0) {
      neighbours(c, state.w, state.h).forEach((n) => {
        if (!open[n] && !state.mine[n]) queue.push(n);
      });
    }
  }
  const next = { ...state, open };
  if (isMineWin(next)) return { ...next, state: 'won' };
  return next;
}

export function mineToggleFlag(state, i) {
  if (state.state !== 'playing' || state.open[i]) return state;
  const flag = state.flag.slice();
  flag[i] = !flag[i];
  return { ...state, flag };
}

export function isMineWin(state) {
  return state.open.every((o, i) => o || state.mine[i]);
}

/* ---------- Sudoku ---------- */

export function sudokuSolve(grid, rng = Math.random) {
  const g = grid.slice();
  const i = g.indexOf(0);
  if (i < 0) return g;
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (let k = digits.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [digits[k], digits[j]] = [digits[j], digits[k]];
  }
  for (const d of digits) {
    if (sudokuValid(g, i, d)) {
      g[i] = d;
      const res = sudokuSolve(g, rng);
      if (res) return res;
      g[i] = 0;
    }
  }
  return null;
}

export function sudokuValid(grid, idx, d) {
  const r = Math.floor(idx / 9);
  const c = idx % 9;
  for (let k = 0; k < 9; k++) {
    if (grid[r * 9 + k] === d && r * 9 + k !== idx) return false;
    if (grid[k * 9 + c] === d && k * 9 + c !== idx) return false;
  }
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;
  for (let i = br; i < br + 3; i++) {
    for (let j = bc; j < bc + 3; j++) {
      const p = i * 9 + j;
      if (p !== idx && grid[p] === d) return false;
    }
  }
  return true;
}

/** Creates a puzzle (0 = blank) with `holes` cells removed from a random solution. */
export function sudokuPuzzle(holes = 42, rng = Math.random) {
  const solution = sudokuSolve(new Array(81).fill(0), rng);
  const puzzle = solution.slice();
  const order = [...Array(81).keys()];
  for (let k = order.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [order[k], order[j]] = [order[j], order[k]];
  }
  order.slice(0, holes).forEach((i) => {
    puzzle[i] = 0;
  });
  return { puzzle, solution };
}

/** Indexes of filled cells that break Sudoku rules. */
export function sudokuConflicts(grid) {
  const bad = new Set();
  grid.forEach((v, i) => {
    if (!v) return;
    const copy = grid.slice();
    copy[i] = 0;
    if (!sudokuValid(copy, i, v)) bad.add(i);
  });
  return bad;
}

/* ---------- Pong ---------- */

export function pongCreate({ w = 640, h = 360, speed = 5 } = {}) {
  const s = {
    w, h, speed,
    paddleH: 70,
    ball: { x: w / 2, y: h / 2, vx: 0, vy: 0 },
    left: h / 2 - 35,
    right: h / 2 - 35,
    score: [0, 0],
    serveDir: 1,
    winner: null,
  };
  return pongServe(s);
}

export function pongServe(s) {
  const angle = (Math.random() * 0.6 - 0.3);
  return {
    ...s,
    ball: { x: s.w / 2, y: s.h / 2, vx: s.serveDir * s.speed * Math.cos(angle), vy: s.speed * Math.sin(angle) },
  };
}

/**
 * Advances one frame. `input` = { left: -1|0|1, right: -1|0|1 } paddle directions.
 * AI for the right paddle is applied by the caller when there is no second player.
 */
export function pongStep(s, input = {}) {
  if (s.winner) return s;
  const clampPaddle = (y) => Math.max(0, Math.min(s.h - s.paddleH, y));
  const speed = 6;
  const left = clampPaddle(s.left + (input.left || 0) * speed);
  const right = clampPaddle(s.right + (input.right || 0) * speed);
  let { x, y, vx, vy } = s.ball;
  x += vx;
  y += vy;
  if (y < 0) {
    y = -y;
    vy = -vy;
  }
  if (y > s.h) {
    y = 2 * s.h - y;
    vy = -vy;
  }
  const margin = 18;
  // Left paddle contact.
  if (vx < 0 && x <= margin && x >= margin - 12 && y >= left && y <= left + s.paddleH) {
    x = margin;
    vx = -vx * 1.04;
    vy += ((y - (left + s.paddleH / 2)) / (s.paddleH / 2)) * 2.2;
  }
  // Right paddle contact.
  const rx = s.w - margin;
  if (vx > 0 && x >= rx && x <= rx + 12 && y >= right && y <= right + s.paddleH) {
    x = rx;
    vx = -vx * 1.04;
    vy += ((y - (right + s.paddleH / 2)) / (s.paddleH / 2)) * 2.2;
  }
  let score = s.score;
  let serveDir = s.serveDir;
  let winner = null;
  if (x < 0) {
    score = [score[0], score[1] + 1];
    serveDir = -1;
  } else if (x > s.w) {
    score = [score[0] + 1, score[1]];
    serveDir = 1;
  }
  if (score[0] >= 7 || score[1] >= 7) winner = score[0] > score[1] ? 'left' : 'right';
  const next = { ...s, left, right, score, serveDir, winner, ball: { x, y, vx, vy } };
  if (x < 0 || x > s.w) return winner ? next : pongServe(next);
  return next;
}
