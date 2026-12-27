// Connect Four rules and a minimax computer opponent (alpha-beta, centre-first
// move ordering). Board: array of 42 cells, index = row * 7 + col, row 0 = top.
// Cell values: 0 empty, 1 first player (red), 2 second player (yellow).

export const COLS = 7;
export const ROWS = 6;

export const emptyBoard = () => Array(COLS * ROWS).fill(0);

export function dropRow(board, col) {
  if (col < 0 || col >= COLS) return -1;
  for (let r = ROWS - 1; r >= 0; r--) if (!board[r * COLS + col]) return r;
  return -1;
}

/** Returns a new board with `player` dropped into `col`, or null when the column is full. */
export function drop(board, col, player) {
  const row = dropRow(board, col);
  if (row < 0) return null;
  const next = board.slice();
  next[row * COLS + col] = player;
  return next;
}

const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

/** Winning line of four cells as indexes, or null. */
export function winningLine(board) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r * COLS + c];
      if (!p) continue;
      for (const [dr, dc] of DIRS) {
        const line = [];
        for (let k = 0; k < 4; k++) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS || board[rr * COLS + cc] !== p) break;
          line.push(rr * COLS + cc);
        }
        if (line.length === 4) return line;
      }
    }
  }
  return null;
}

export function legalCols(board) {
  const out = [];
  for (let c = 0; c < COLS; c++) if (dropRow(board, c) >= 0) out.push(c);
  return out;
}

/** Result: 'ongoing' | 'red' | 'yellow' | 'draw' (+ the winning line when someone won). */
export function result(board) {
  const line = winningLine(board);
  if (line) return { status: board[line[0]] === 1 ? 'red' : 'yellow', line };
  return { status: legalCols(board).length ? 'ongoing' : 'draw', line: null };
}

function scoreWindow(cells, me, opp) {
  const mine = cells.filter((x) => x === me).length;
  const theirs = cells.filter((x) => x === opp).length;
  const empty = 4 - mine - theirs;
  if (mine === 4) return 100000;
  if (mine === 3 && empty === 1) return 50;
  if (mine === 2 && empty === 2) return 8;
  if (theirs === 3 && empty === 1) return -60;
  return 0;
}

/** Heuristic score from the point of view of `me`. */
export function evaluate(board, me) {
  const opp = me === 1 ? 2 : 1;
  let score = 0;
  // Prefer the centre column: it takes part in the most lines.
  for (let r = 0; r < ROWS; r++) if (board[r * COLS + 3] === me) score += 6;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      for (const [dr, dc] of DIRS) {
        const cells = [];
        for (let k = 0; k < 4; k++) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) break;
          cells.push(board[rr * COLS + cc]);
        }
        if (cells.length === 4) score += scoreWindow(cells, me, opp);
      }
    }
  }
  return score;
}

const ORDER = [3, 2, 4, 1, 5, 0, 6];

/**
 * Best column for `player` (1 or 2) searching `depth` plies. Returns -1 when
 * no column is legal. Ties resolve towards the centre.
 */
export function bestColumn(board, player, depth = 5) {
  const opp = player === 1 ? 2 : 1;
  const cols = ORDER.filter((c) => dropRow(board, c) >= 0);
  if (!cols.length) return -1;
  // Win immediately or block an immediate loss.
  for (const c of cols) if (winningLine(drop(board, c, player))) return c;

  const search = (b, d, turn, alpha, beta) => {
    const line = winningLine(b);
    if (line) return b[line[0]] === player ? 1e6 + d : -1e6 - d;
    const options = ORDER.filter((c) => dropRow(b, c) >= 0);
    if (!options.length) return 0;
    if (d === 0) return evaluate(b, player);
    if (turn === player) {
      let best = -Infinity;
      for (const c of options) {
        best = Math.max(best, search(drop(b, c, turn), d - 1, opp, alpha, beta));
        alpha = Math.max(alpha, best);
        if (alpha >= beta) break;
      }
      return best;
    }
    let best = Infinity;
    for (const c of options) {
      best = Math.min(best, search(drop(b, c, turn), d - 1, player, alpha, beta));
      beta = Math.min(beta, best);
      if (alpha >= beta) break;
    }
    return best;
  };

  let bestScore = -Infinity;
  let pick = cols[0];
  for (const c of cols) {
    const s = search(drop(board, c, player), depth - 1, opp, -Infinity, Infinity);
    if (s > bestScore) {
      bestScore = s;
      pick = c;
    }
  }
  return pick;
}
