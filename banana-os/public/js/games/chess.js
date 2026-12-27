// Chess rules engine: full legal move generation (castling, en passant,
// promotion), check / checkmate / stalemate, draw by 50-move rule and
// insufficient material, and a small alpha-beta search for the computer.
// Pure functions only - no DOM - so the rules are covered by unit tests.
//
// Board: array of 64 squares, index = rank * 8 + file, rank 0 = black's back
// rank (rank 8 in chess notation), file 0 = 'a'. A square holds null or
// { t: 'p'|'n'|'b'|'r'|'q'|'k', c: 'w'|'b' }.

export const FILES = 'abcdefgh';
const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const MATE = 100000;
export const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const PROMO = ['q', 'r', 'b', 'n'];

export const sqOf = (r, f) => r * 8 + f;
export const rankOf = (sq) => sq >> 3;
export const fileOf = (sq) => sq & 7;
export const inside = (r, f) => r >= 0 && r < 8 && f >= 0 && f < 8;
export const algebraic = (sq) => `${FILES[fileOf(sq)]}${8 - rankOf(sq)}`;
export const parseSq = (s) => sqOf(8 - Number(s[1]), FILES.indexOf(s[0]));

export function initialState() {
  const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const board = Array(64).fill(null);
  back.forEach((t, f) => {
    board[sqOf(0, f)] = { t, c: 'b' };
    board[sqOf(7, f)] = { t, c: 'w' };
    board[sqOf(1, f)] = { t: 'p', c: 'b' };
    board[sqOf(6, f)] = { t: 'p', c: 'w' };
  });
  return {
    board,
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    ep: null,          // square a pawn may capture onto en passant
    halfmove: 0,       // plies since last capture or pawn move
    fullmove: 1,
    history: [],       // algebraic moves, e.g. "e2e4"
  };
}

/** Is square `sq` attacked by any piece of colour `by`? */
export function isAttacked(board, sq, by) {
  const r = rankOf(sq);
  const f = fileOf(sq);
  const pawnRow = by === 'w' ? r + 1 : r - 1;
  for (const df of [-1, 1]) {
    if (inside(pawnRow, f + df)) {
      const p = board[sqOf(pawnRow, f + df)];
      if (p && p.c === by && p.t === 'p') return true;
    }
  }
  for (const [dr, df] of KNIGHT) {
    if (!inside(r + dr, f + df)) continue;
    const p = board[sqOf(r + dr, f + df)];
    if (p && p.c === by && p.t === 'n') return true;
  }
  for (const [dr, df] of KING) {
    if (!inside(r + dr, f + df)) continue;
    const p = board[sqOf(r + dr, f + df)];
    if (p && p.c === by && p.t === 'k') return true;
  }
  const ray = (dirs, types) => {
    for (const [dr, df] of dirs) {
      let rr = r + dr;
      let ff = f + df;
      while (inside(rr, ff)) {
        const p = board[sqOf(rr, ff)];
        if (p) {
          if (p.c === by && types.includes(p.t)) return true;
          break;
        }
        rr += dr;
        ff += df;
      }
    }
    return false;
  };
  return ray(DIAG, ['b', 'q']) || ray(ORTHO, ['r', 'q']);
}

export function findKing(board, c) {
  return board.findIndex((p) => p && p.t === 'k' && p.c === c);
}

export function inCheck(state, c = state.turn) {
  const k = findKing(state.board, c);
  return k >= 0 && isAttacked(state.board, k, c === 'w' ? 'b' : 'w');
}

/** Pseudo-legal moves for the side to move (king safety not yet checked). */
function pseudoMoves(state, color = state.turn) {
  const { board } = state;
  const enemy = color === 'w' ? 'b' : 'w';
  const moves = [];
  const push = (from, to, extra = {}) => moves.push({ from, to, ...extra });

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || p.c !== color) continue;
    const r = rankOf(sq);
    const f = fileOf(sq);

    if (p.t === 'p') {
      const dir = color === 'w' ? -1 : 1;
      const startRank = color === 'w' ? 6 : 1;
      const lastRank = color === 'w' ? 0 : 7;
      const fwd = r + dir;
      if (inside(fwd, f) && !board[sqOf(fwd, f)]) {
        if (fwd === lastRank) PROMO.forEach((pr) => push(sq, sqOf(fwd, f), { promo: pr }));
        else {
          push(sq, sqOf(fwd, f));
          const two = r + 2 * dir;
          if (r === startRank && !board[sqOf(two, f)]) push(sq, sqOf(two, f), { double: true });
        }
      }
      for (const df of [-1, 1]) {
        if (!inside(fwd, f + df)) continue;
        const to = sqOf(fwd, f + df);
        const target = board[to];
        if (target && target.c === enemy) {
          if (fwd === lastRank) PROMO.forEach((pr) => push(sq, to, { promo: pr }));
          else push(sq, to);
        } else if (state.ep === to) {
          push(sq, to, { ep: true });
        }
      }
    } else if (p.t === 'n' || p.t === 'k') {
      for (const [dr, df] of p.t === 'n' ? KNIGHT : KING) {
        if (!inside(r + dr, f + df)) continue;
        const to = sqOf(r + dr, f + df);
        if (!board[to] || board[to].c === enemy) push(sq, to);
      }
      if (p.t === 'k') addCastles(state, color, sq, push);
    } else {
      const dirs = [];
      if (p.t === 'b' || p.t === 'q') dirs.push(...DIAG);
      if (p.t === 'r' || p.t === 'q') dirs.push(...ORTHO);
      for (const [dr, df] of dirs) {
        let rr = r + dr;
        let ff = f + df;
        while (inside(rr, ff)) {
          const to = sqOf(rr, ff);
          if (!board[to]) push(sq, to);
          else {
            if (board[to].c === enemy) push(sq, to);
            break;
          }
          rr += dr;
          ff += df;
        }
      }
    }
  }
  return moves;
}

function addCastles(state, color, kingSq, push) {
  const { board, castling } = state;
  const enemy = color === 'w' ? 'b' : 'w';
  const row = color === 'w' ? 7 : 0;
  if (kingSq !== sqOf(row, 4) || isAttacked(board, kingSq, enemy)) return;
  const k = color === 'w' ? 'wK' : 'bK';
  const q = color === 'w' ? 'wQ' : 'bQ';
  const rook = (f) => board[sqOf(row, f)]?.t === 'r' && board[sqOf(row, f)].c === color;
  if (castling[k] && rook(7) && !board[sqOf(row, 5)] && !board[sqOf(row, 6)]
    && !isAttacked(board, sqOf(row, 5), enemy) && !isAttacked(board, sqOf(row, 6), enemy)) {
    push(kingSq, sqOf(row, 6), { castle: 'k' });
  }
  if (castling[q] && rook(0) && !board[sqOf(row, 1)] && !board[sqOf(row, 2)] && !board[sqOf(row, 3)]
    && !isAttacked(board, sqOf(row, 2), enemy) && !isAttacked(board, sqOf(row, 3), enemy)) {
    push(kingSq, sqOf(row, 2), { castle: 'q' });
  }
}

/** Applies a move and returns the next state (the input is not modified). */
export function applyMove(state, m) {
  const board = state.board.slice();
  const mover = board[m.from];
  const color = mover.c;
  let captured = board[m.to];
  board[m.from] = null;
  if (m.ep) {
    const capSq = m.to + (color === 'w' ? 8 : -8);
    captured = board[capSq];
    board[capSq] = null;
  }
  board[m.to] = m.promo ? { t: m.promo, c: color } : mover;
  if (m.castle) {
    const row = rankOf(m.from);
    if (m.castle === 'k') {
      board[sqOf(row, 5)] = board[sqOf(row, 7)];
      board[sqOf(row, 7)] = null;
    } else {
      board[sqOf(row, 3)] = board[sqOf(row, 0)];
      board[sqOf(row, 0)] = null;
    }
  }

  const castling = { ...state.castling };
  if (mover.t === 'k') {
    if (color === 'w') { castling.wK = false; castling.wQ = false; } else { castling.bK = false; castling.bQ = false; }
  }
  const dropRight = (sq) => {
    if (sq === sqOf(7, 0)) castling.wQ = false;
    if (sq === sqOf(7, 7)) castling.wK = false;
    if (sq === sqOf(0, 0)) castling.bQ = false;
    if (sq === sqOf(0, 7)) castling.bK = false;
  };
  dropRight(m.from);
  dropRight(m.to);

  const isPawnMove = mover.t === 'p';
  return {
    board,
    turn: color === 'w' ? 'b' : 'w',
    castling,
    ep: m.double ? (m.from + m.to) / 2 : null,
    halfmove: isPawnMove || captured ? 0 : state.halfmove + 1,
    fullmove: color === 'b' ? state.fullmove + 1 : state.fullmove,
    history: [...state.history, uci(m)],
  };
}

export function uci(m) {
  return `${algebraic(m.from)}${algebraic(m.to)}${m.promo || ''}`;
}

/** Fully legal moves for the side to move. */
export function legalMoves(state) {
  const color = state.turn;
  return pseudoMoves(state, color).filter((m) => {
    const next = applyMove(state, m);
    return !inCheck(next, color);
  });
}

export function legalMovesFrom(state, sq) {
  return legalMoves(state).filter((m) => m.from === sq);
}

/** Game status: 'ongoing' | 'check' | 'checkmate' | 'stalemate' | 'draw'. */
export function status(state) {
  const moves = legalMoves(state);
  const check = inCheck(state);
  if (!moves.length) return check ? 'checkmate' : 'stalemate';
  if (state.halfmove >= 100 || insufficientMaterial(state.board)) return 'draw';
  return check ? 'check' : 'ongoing';
}

export function insufficientMaterial(board) {
  const minors = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || p.t === 'k') continue;
    if (p.t === 'p' || p.t === 'r' || p.t === 'q') return false;
    minors.push({ t: p.t, squareColour: (rankOf(sq) + fileOf(sq)) % 2 });
  }
  if (minors.length <= 1) return true; // K v K, or K + one minor v K
  // Only bishops, all on one square colour: a dead draw.
  return minors.every((m) => m.t === 'b') && new Set(minors.map((m) => m.squareColour)).size === 1;
}

/** Material plus a small centre bonus, from White's point of view. */
export function evaluate(board) {
  let score = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p) continue;
    const centre = 3.5 - Math.abs(3.5 - rankOf(sq)) / 2 + (3.5 - Math.abs(3.5 - fileOf(sq))) / 2;
    const v = VALUE[p.t] + (p.t === 'p' ? 0 : centre * 4);
    score += p.c === 'w' ? v : -v;
  }
  return score;
}

/**
 * Computer move: alpha-beta search to `depth` plies. Ties are broken at
 * random so repeated games differ. Returns null when there is no legal move.
 */
export function bestMove(state, depth = 2, rng = Math.random) {
  const moves = legalMoves(state);
  if (!moves.length) return null;
  const maximising = state.turn === 'w';

  const ordered = (ms, s) =>
    ms.slice().sort((a, b) => (s.board[b.to] ? VALUE[s.board[b.to].t] : 0) - (s.board[a.to] ? VALUE[s.board[a.to].t] : 0));

  function search(s, d, alpha, beta) {
    const ms = legalMoves(s);
    if (!ms.length) return inCheck(s) ? (s.turn === 'w' ? -MATE : MATE) : 0;
    if (d === 0 || s.halfmove >= 100) return evaluate(s.board);
    if (s.turn === 'w') {
      let best = -Infinity;
      for (const m of ordered(ms, s)) {
        best = Math.max(best, search(applyMove(s, m), d - 1, alpha, beta));
        alpha = Math.max(alpha, best);
        if (alpha >= beta) break;
      }
      return best;
    }
    let best = Infinity;
    for (const m of ordered(ms, s)) {
      best = Math.min(best, search(applyMove(s, m), d - 1, alpha, beta));
      beta = Math.min(beta, best);
      if (alpha >= beta) break;
    }
    return best;
  }

  let bestScore = maximising ? -Infinity : Infinity;
  let picks = [];
  for (const m of ordered(moves, state)) {
    const score = search(applyMove(state, m), depth - 1, -Infinity, Infinity);
    if (maximising ? score > bestScore : score < bestScore) {
      bestScore = score;
      picks = [m];
    } else if (score === bestScore) picks.push(m);
  }
  return picks[Math.floor(rng() * picks.length)];
}

/** Human-readable move for the move list, e.g. "e4", "Nf3", "O-O", "exd5". */
export function sanLike(state, m) {
  const p = state.board[m.from];
  if (m.castle) return m.castle === 'k' ? 'O-O' : 'O-O-O';
  const capture = !!state.board[m.to] || m.ep;
  const dest = algebraic(m.to);
  const prefix = p.t === 'p' ? (capture ? FILES[fileOf(m.from)] : '') : p.t.toUpperCase();
  return `${prefix}${capture ? 'x' : ''}${dest}${m.promo ? `=${m.promo.toUpperCase()}` : ''}`;
}

/** Parses a FEN string (used by tests and for loading positions). */
export function fromFen(fen) {
  const [placement, turn, castle, ep, half, full] = fen.split(' ');
  const board = Array(64).fill(null);
  placement.split('/').forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) f += Number(ch);
      else {
        board[sqOf(r, f)] = { t: ch.toLowerCase(), c: ch === ch.toUpperCase() ? 'w' : 'b' };
        f++;
      }
    }
  });
  return {
    board,
    turn,
    castling: { wK: castle.includes('K'), wQ: castle.includes('Q'), bK: castle.includes('k'), bQ: castle.includes('q') },
    ep: ep === '-' ? null : parseSq(ep),
    halfmove: Number(half || 0),
    fullmove: Number(full || 1),
    history: [],
  };
}
