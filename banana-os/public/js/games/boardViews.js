// DOM views for Chess, Connect Four and Solitaire. Each mount function takes
// the window body and returns { destroy(), onPad(event) }. All three accept
// mouse, keyboard and gamepad input and remove their listeners in destroy().
import * as Chess from './chess.js';
import * as C4 from './connect4.js';
import * as Sol from './solitaire.js';
import { choose } from '../shell/dialog.js';
import { escapeHtml } from '../core/format.js';

const DIR_KEYS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right',
};

const focusedHere = (body) => !!body.closest('.win.focused');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Shared frame: a stage with a board area and a side panel. */
function frame(body, { title, hint }) {
  body.innerHTML = `
    <div class="gv-stage" tabindex="-1">
      <div class="gv-main"><div class="gv-board-wrap" data-role="board"></div></div>
      <aside class="gv-side">
        <div class="gv-status" data-role="status"></div>
        <div class="gv-moves" data-role="side"></div>
        <div class="gv-actions" data-role="actions"></div>
        <div class="gv-hint">${hint}</div>
      </aside>
    </div>`;
  body.dataset.game = title;
  const stage = body.querySelector('.gv-stage');
  return {
    stage,
    board: body.querySelector('[data-role="board"]'),
    status: body.querySelector('[data-role="status"]'),
    side: body.querySelector('[data-role="side"]'),
    actions: body.querySelector('[data-role="actions"]'),
  };
}

const button = (id, label, { primary = false, icon = '' } = {}) =>
  `<button class="btn small ${primary ? 'primary' : ''}" data-act="${id}">${icon}${escapeHtml(label)}</button>`;

/* ======================================================================
   Chess
   ====================================================================== */
const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };

export function mountChess(body, mode = '2p') {
  const ui = frame(body, {
    title: 'Chess',
    hint: 'Click a piece, then a highlighted square. Keyboard: arrows move the cursor, Enter selects or moves, Esc clears. Gamepad: D-pad moves, A selects or moves, B clears. Pawns promote to the piece you choose.',
  });
  const vsComputer = mode === 'ai';
  const HUMAN = 'w';
  let state = Chess.initialState();
  let past = [];          // states before each move, for undo
  let selected = null;    // square index
  let legal = [];         // legal moves from `selected`
  let cursor = Chess.sqOf(6, 4);
  let lastMove = null;
  let resigned = null;    // colour that resigned
  let thinking = false;
  let timer = 0;
  let disposed = false;

  const humanTurn = () => !vsComputer || state.turn === HUMAN;
  const over = () => resigned || ['checkmate', 'stalemate', 'draw'].includes(Chess.status(state));

  function sideText() {
    const st = Chess.status(state);
    if (resigned) return `${resigned === 'w' ? 'White' : 'Black'} resigned. ${resigned === 'w' ? 'Black' : 'White'} wins.`;
    if (st === 'checkmate') return `Checkmate. ${state.turn === 'w' ? 'Black' : 'White'} wins.`;
    if (st === 'stalemate') return 'Stalemate. The game is a draw.';
    if (st === 'draw') return state.halfmove >= 100 ? 'Draw by the fifty-move rule.' : 'Draw by insufficient material.';
    const who = state.turn === 'w' ? 'White' : 'Black';
    const you = vsComputer ? (state.turn === HUMAN ? ' (you)' : ' (computer)') : '';
    if (thinking) return 'Computer is thinking…';
    return `${who} to move${you}${st === 'check' ? ' · Check!' : ''}`;
  }

  function renderBoard() {
    const kingInCheck = Chess.inCheck(state) ? Chess.findKing(state.board, state.turn) : -1;
    const targets = new Set(legal.map((m) => m.to));
    let html = '<div class="chess-board" role="grid" aria-label="Chess board">';
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const sq = Chess.sqOf(r, f);
        const p = state.board[sq];
        const classes = ['sq', (r + f) % 2 ? 'dark' : 'light'];
        if (sq === selected) classes.push('sel');
        if (targets.has(sq)) classes.push(state.board[sq] ? 'capture' : 'target');
        if (lastMove && (sq === lastMove.from || sq === lastMove.to)) classes.push('last');
        if (sq === kingInCheck) classes.push('check');
        if (sq === cursor) classes.push('cursor');
        const label = `${Chess.FILES[f]}${8 - r}${p ? `, ${p.c === 'w' ? 'white' : 'black'} ${pieceName(p.t)}` : ''}`;
        html += `<button class="${classes.join(' ')}" data-sq="${sq}" aria-label="${label}">
          ${p ? `<span class="pc ${p.c === 'w' ? 'white' : 'black'}">${GLYPH[p.t]}</span>` : ''}
          ${f === 0 ? `<i class="rk">${8 - r}</i>` : ''}${r === 7 ? `<i class="fl">${Chess.FILES[f]}</i>` : ''}</button>`;
      }
    }
    ui.board.innerHTML = `${html}</div>`;
  }

  const pieceName = (t) => ({ k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' })[t];

  function renderSide() {
    const pairs = [];
    for (let i = 0; i < state.history.length; i += 2) {
      pairs.push(`<div class="mv"><span class="n">${i / 2 + 1}.</span><span>${escapeHtml(prettyUci(state.history[i]))}</span><span>${state.history[i + 1] ? escapeHtml(prettyUci(state.history[i + 1])) : ''}</span></div>`);
    }
    ui.side.innerHTML = `<div class="gv-h">Moves</div><div class="mv-list">${pairs.join('') || '<div class="muted">No moves yet.</div>'}</div>`;
    ui.side.querySelector('.mv-list').scrollTop = 1e9;
  }

  const prettyUci = (u) => `${u.slice(0, 2)}–${u.slice(2, 4)}${u.slice(4) ? `=${u[4].toUpperCase()}` : ''}`;

  function renderStatus() {
    ui.status.innerHTML = `<div class="gv-turn ${state.turn === 'w' ? 'light' : 'dark'}"></div>
      <div><div class="gv-h">${escapeHtml(sideText())}</div>
      <div class="muted small">${vsComputer ? 'You: White · Computer: Black' : 'Two players share this board'} · move ${state.fullmove}</div></div>`;
    const gameOver = over();
    ui.actions.innerHTML = [
      button('new', 'New game', { primary: gameOver, icon: '' }),
      button('undo', 'Undo', { icon: '' }),
      button('resign', 'Resign', { icon: '' }),
    ].join('');
    ui.actions.querySelector('[data-act="undo"]').disabled = !past.length || thinking;
    ui.actions.querySelector('[data-act="resign"]').disabled = gameOver || thinking;
  }

  function renderAll() {
    renderBoard();
    renderSide();
    renderStatus();
  }

  function select(sq) {
    selected = sq;
    legal = sq == null ? [] : Chess.legalMovesFrom(state, sq);
    renderAll();
  }

  async function commit(candidates) {
    let m = candidates[0];
    if (candidates.length > 1) {
      const names = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };
      const choice = await choose({
        title: 'Promote pawn',
        message: 'Choose the piece to promote to.',
        options: ['q', 'r', 'b', 'n'].map((t) => ({ value: t, label: names[t] })),
      });
      if (disposed) return;
      m = candidates.find((c) => c.promo === choice) || candidates.find((c) => c.promo === 'q');
    }
    past.push(state);
    lastMove = { from: m.from, to: m.to };
    state = Chess.applyMove(state, m);
    selected = null;
    legal = [];
    cursor = m.to;
    renderAll();
    scheduleComputer();
  }

  function scheduleComputer() {
    if (!vsComputer || state.turn === HUMAN || over()) return;
    thinking = true;
    renderAll();
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (disposed) return;
      const m = Chess.bestMove(state, 2);
      thinking = false;
      if (!m) return renderAll();
      past.push(state);
      lastMove = { from: m.from, to: m.to };
      state = Chess.applyMove(state, m);
      cursor = m.to;
      renderAll();
    }, 350);
  }

  function activate(sq) {
    if (thinking || over() || !humanTurn()) return;
    const hit = legal.filter((m) => m.to === sq);
    if (selected != null && hit.length) return commit(hit);
    const p = state.board[sq];
    if (p && p.c === state.turn) return select(sq === selected ? null : sq);
    select(null);
  }

  function undo() {
    if (!past.length || thinking) return;
    clearTimeout(timer);
    // Against the computer, undo the computer's move and the player's move together.
    const steps = vsComputer ? Math.min(2, past.length) : 1;
    for (let i = 0; i < steps; i++) state = past.pop();
    lastMove = null;
    resigned = null;
    selected = null;
    legal = [];
    renderAll();
  }

  function newGame() {
    clearTimeout(timer);
    state = Chess.initialState();
    past = [];
    selected = null;
    legal = [];
    lastMove = null;
    resigned = null;
    thinking = false;
    renderAll();
  }

  ui.board.addEventListener('click', (e) => {
    const el = e.target.closest('[data-sq]');
    if (!el) return;
    cursor = Number(el.dataset.sq);
    activate(cursor);
  });
  ui.actions.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'new') newGame();
    if (act === 'undo') undo();
    if (act === 'resign' && !over()) {
      resigned = state.turn;
      renderAll();
    }
  });

  const move = (dr, df) => {
    const r = Chess.rankOf(cursor) + dr;
    const f = Chess.fileOf(cursor) + df;
    if (!Chess.inside(r, f)) return;
    cursor = Chess.sqOf(r, f);
    renderBoard();
  };

  const onKey = (e) => {
    if (!focusedHere(body)) return;
    const dir = DIR_KEYS[e.key];
    if (dir) {
      e.preventDefault();
      step(dir);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      activate(cursor);
    } else if (e.key === 'Escape') {
      select(null);
    }
  };
  function step(dir) {
    if (dir === 'up') move(-1, 0);
    if (dir === 'down') move(1, 0);
    if (dir === 'left') move(0, -1);
    if (dir === 'right') move(0, 1);
  }
  document.addEventListener('keydown', onKey);

  renderAll();
  return {
    destroy() {
      disposed = true;
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
    },
    onPad(ev) {
      if (ev.type === 'dir') step(ev.dir);
      if (ev.type === 'button' && ev.button === 'a') activate(cursor);
      if (ev.type === 'button' && ev.button === 'b') select(null);
    },
  };
}

/* ======================================================================
   Connect Four
   ====================================================================== */
export function mountConnect4(body, mode = '2p') {
  const ui = frame(body, {
    title: 'Connect Four',
    hint: 'Click a column to drop a disc. Keyboard: ← → chooses the column, Enter drops. Gamepad: D-pad chooses, A drops. Four in a row horizontally, vertically or diagonally wins.',
  });
  const vsComputer = mode === 'ai';
  let board = C4.emptyBoard();
  let turn = 1;               // 1 = red, 2 = yellow
  let col = 3;
  let history = [];
  let outcome = null;
  let thinking = false;
  let timer = 0;
  let disposed = false;

  const humanCanPlay = () => !thinking && !outcome && (!vsComputer || turn === 1);

  function renderBoard() {
    const line = outcome?.line || [];
    const dropRow = C4.dropRow(board, col);
    let html = `<div class="c4" role="grid" aria-label="Connect Four board">`;
    for (let c = 0; c < C4.COLS; c++) {
      html += `<button class="c4-col ${c === col ? 'on' : ''}" data-col="${c}" aria-label="Column ${c + 1}">`;
      html += `<span class="c4-ghost ${c === col && humanCanPlay() && dropRow >= 0 ? `p${turn}` : ''}"></span>`;
      for (let r = 0; r < C4.ROWS; r++) {
        const v = board[r * C4.COLS + c];
        const win = line.includes(r * C4.COLS + c) ? ' win' : '';
        html += `<span class="c4-cell ${v ? `p${v}` : ''}${win}"></span>`;
      }
      html += '</button>';
    }
    ui.board.innerHTML = `${html}</div>`;
  }

  const playerName = (p) => (vsComputer ? (p === 1 ? 'You (red)' : 'Computer (yellow)') : (p === 1 ? 'Red' : 'Yellow'));

  function renderStatus() {
    let text;
    if (outcome?.status === 'draw') text = 'Draw. The board is full.';
    else if (outcome) text = `${outcome.status === 'red' ? 'Red' : 'Yellow'} wins!`;
    else if (thinking) text = 'Computer is thinking…';
    else text = `${playerName(turn)} to drop`;
    ui.status.innerHTML = `<div class="gv-turn ${turn === 1 ? 'red' : 'yellow'}"></div>
      <div><div class="gv-h">${escapeHtml(text)}</div><div class="muted small">${vsComputer ? 'You: red · Computer: yellow' : 'Two players share this screen'}</div></div>`;
    ui.side.innerHTML = `<div class="gv-h">Discs played</div><div class="gv-big">${history.length}<span class="muted"> / 42</span></div>`;
    ui.actions.innerHTML = [button('new', 'New game', { primary: !!outcome }), button('undo', 'Undo')].join('');
    ui.actions.querySelector('[data-act="undo"]').disabled = !history.length || thinking;
  }

  function renderAll() {
    renderBoard();
    renderStatus();
  }

  function drop(c) {
    if (!humanCanPlay()) return;
    play(c, turn);
    if (!outcome && vsComputer && turn === 2) scheduleComputer();
  }

  function play(c, player) {
    const next = C4.drop(board, c, player);
    if (!next) return false;
    history.push({ board, turn });
    board = next;
    const r = C4.result(board);
    outcome = r.status === 'ongoing' ? null : r;
    turn = player === 1 ? 2 : 1;
    renderAll();
    return true;
  }

  function scheduleComputer() {
    thinking = true;
    renderAll();
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (disposed) return;
      thinking = false;
      const c = C4.bestColumn(board, 2, 5);
      if (c >= 0) play(c, 2);
      else renderAll();
    }, 320);
  }

  function undo() {
    if (!history.length || thinking) return;
    const steps = vsComputer ? Math.min(2, history.length) : 1;
    let snap = null;
    for (let i = 0; i < steps; i++) snap = history.pop();
    board = snap.board;
    turn = snap.turn;
    outcome = null;
    renderAll();
  }

  function newGame() {
    clearTimeout(timer);
    board = C4.emptyBoard();
    turn = 1;
    history = [];
    outcome = null;
    thinking = false;
    renderAll();
  }

  ui.board.addEventListener('click', (e) => {
    const el = e.target.closest('[data-col]');
    if (!el) return;
    col = Number(el.dataset.col);
    drop(col);
  });
  ui.actions.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'new') newGame();
    if (act === 'undo') undo();
  });

  const onKey = (e) => {
    if (!focusedHere(body)) return;
    const dir = DIR_KEYS[e.key];
    if (dir === 'left') { e.preventDefault(); col = Math.max(0, col - 1); renderBoard(); }
    else if (dir === 'right') { e.preventDefault(); col = Math.min(C4.COLS - 1, col + 1); renderBoard(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); drop(col); }
  };
  document.addEventListener('keydown', onKey);

  renderAll();
  return {
    destroy() {
      disposed = true;
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
    },
    onPad(ev) {
      if (ev.type === 'dir' && (ev.dir === 'left' || ev.dir === 'right')) {
        col = Math.min(C4.COLS - 1, Math.max(0, col + (ev.dir === 'left' ? -1 : 1)));
        renderBoard();
      }
      if (ev.type === 'button' && ev.button === 'a') drop(col);
    },
  };
}

/* ======================================================================
   Solitaire (Klondike)
   ====================================================================== */
export function mountSolitaire(body, { drawCount = 1 } = {}) {
  const ui = frame(body, {
    title: 'Solitaire',
    hint: 'Click the stock to deal. Click a face-up card (with the cards on it) and then a column or foundation to move it. Double-click a card to send it to a foundation. Gamepad: D-pad moves between piles, A picks up or drops, B clears.',
  });
  let game = Sol.newGame({ drawCount });
  let past = [];
  let sel = null;               // { from: {...}, label }
  let pile = 0;                 // gamepad / keyboard cursor over piles
  let startedAt = Date.now();
  let elapsed = 0;
  let won = false;
  let disposed = false;
  let lastClick = { key: null, at: 0 };
  // Piles: 0 stock, 1 waste, 2..5 foundations, 6..12 tableau columns.
  const PILES = 13;

  const suitGlyph = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const cardHtml = (c, extra = '') => `<div class="sol-card ${Sol.isRed(c) ? 'red' : 'black'} ${c.up ? '' : 'down'} ${extra}">
      ${c.up ? `<span class="rk">${Sol.RANK_LABEL[c.r]}</span><span class="su">${suitGlyph[c.s]}</span><span class="rk br">${Sol.RANK_LABEL[c.r]}</span>` : ''}
    </div>`;

  function renderBoard() {
    const selMatch = (type, idx) => sel && sel.from.from === type && (type !== 'tab' || sel.from.col === idx);
    const top = (arr) => arr[arr.length - 1];
    const stockHtml = game.stock.length
      ? `<div class="sol-card back" data-pile="0" role="button" aria-label="Stock, ${game.stock.length} cards"></div>`
      : `<div class="sol-slot" data-pile="0" role="button" aria-label="Reset stock">${game.waste.length ? '↺' : ''}</div>`;
    const wasteTop = top(game.waste);
    const wasteHtml = wasteTop
      ? `<div data-pile="1" data-from="waste" class="${selMatch('waste') ? 'selected' : ''}">${cardHtml(wasteTop)}</div>`
      : '<div class="sol-slot" data-pile="1"></div>';
    const found = Sol.SUITS.map((s, i) => {
      const t = top(game.foundations[s]);
      return `<div data-pile="${2 + i}" data-found="${s}" class="${selMatch('found') && sel.from.suit === s ? 'selected' : ''}">${t ? cardHtml(t) : `<div class="sol-slot foundation">${suitGlyph[s]}</div>`}</div>`;
    }).join('');
    const cols = game.tableau.map((col, c) => {
      const cards = col.map((card, i) => {
        const isSel = sel && sel.from.from === 'tab' && sel.from.col === c && i >= col.length - sel.from.n;
        // Face-down cards overlap a little; face-up cards show their rank and suit.
        const offset = i === 0 ? 0 : col[i - 1].up ? -74 : -92;
        return `<div class="sol-stack-card ${isSel ? 'selected' : ''}" data-col="${c}" data-i="${i}" style="margin-top:${offset}px">${cardHtml(card)}</div>`;
      }).join('');
      return `<div class="sol-col ${pile === 6 + c ? 'cursor' : ''}" data-pile="${6 + c}" data-col-empty="${col.length === 0}">${col.length ? cards : '<div class="sol-slot"></div>'}</div>`;
    }).join('');
    ui.board.innerHTML = `<div class="sol">
      <div class="sol-top">
        <div class="sol-left">${stockHtml}${wasteHtml}</div>
        <div class="sol-right">${found}</div>
      </div>
      <div class="sol-tableau">${cols}</div>
      ${won ? `<div class="sol-win"><div class="h2">Solved!</div><div>Completed in ${game.moves} moves · ${fmt(elapsed)}</div></div>` : ''}
    </div>`;
    ui.board.querySelectorAll('[data-pile]').forEach((el) => el.classList.toggle('cursor', Number(el.dataset.pile) === pile));
  }

  const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  function renderStatus() {
    const found = Sol.foundationCount(game);
    ui.status.innerHTML = `<div class="gv-turn gold"></div>
      <div><div class="gv-h">${won ? 'You won!' : sel ? 'Choose a destination' : 'Your move'}</div>
      <div class="muted small">${found} / 52 on foundations · ${game.moves} moves · <span data-clock>${fmt(elapsed)}</span></div></div>`;
    const stuck = !won && !Sol.hasAnyMove(game) && !game.stock.length;
    ui.side.innerHTML = stuck ? '<div class="notice err">No moves are left. Undo or start a new game.</div>' : '';
    ui.actions.innerHTML = [
      button('new', 'New game', { primary: won || stuck }),
      button('undo', 'Undo'),
      `<label class="gv-select">Draw <select data-act="draw">
         <option value="1" ${game.drawCount === 1 ? 'selected' : ''}>1 card</option>
         <option value="3" ${game.drawCount === 3 ? 'selected' : ''}>3 cards</option></select></label>`,
    ].join('');
    ui.actions.querySelector('[data-act="undo"]').disabled = !past.length;
  }

  function renderAll() {
    renderBoard();
    renderStatus();
  }

  function commitState(next) {
    past.push(game);
    if (past.length > 200) past.shift();
    game = next;
    sel = null;
    if (Sol.isWon(game)) {
      won = true;
      clearInterval(clock);
    }
    renderAll();
  }

  /** Apply a move from the current selection to a destination. */
  function tryMove(to) {
    if (!sel) return false;
    const next = Sol.move(game, sel.from, to);
    if (!next) return false;
    commitState(next);
    return true;
  }

  function pileDescriptor(p) {
    if (p === 0) return { kind: 'stock' };
    if (p === 1) return { kind: 'waste' };
    if (p >= 2 && p <= 5) return { kind: 'found', suit: Sol.SUITS[p - 2] };
    return { kind: 'tab', col: p - 6 };
  }

  function activatePile(p) {
    if (won) return;
    if (p === 0) {
      sel = null;
      if (game.stock.length || game.waste.length) {
        const next = Sol.drawCards(game);
        if (next) {
          past.push(game);
          game = next;
        }
      }
      return renderAll();
    }
    const d = pileDescriptor(p);
    if (sel) {
      const to = d.kind === 'found' ? { to: 'found', suit: d.suit } : d.kind === 'tab' ? { to: 'tab', col: d.col } : null;
      if (to && tryMove(to)) return;
      sel = null;
    }
    // Select the top face-up card of a pile.
    if (d.kind === 'waste' && game.waste.length) sel = { from: { from: 'waste' } };
    else if (d.kind === 'found' && game.foundations[d.suit].length) sel = { from: { from: 'found', suit: d.suit } };
    else if (d.kind === 'tab') {
      const col = game.tableau[d.col];
      const up = col.filter((c) => c.up).length;
      if (up) sel = { from: { from: 'tab', col: d.col, n: 1 } };
    }
    renderAll();
  }

  function clickCard(c, i) {
    const col = game.tableau[c];
    if (!col[i].up) return;
    if (sel && sel.from.from === 'tab' && sel.from.col === c && i >= col.length - sel.from.n) {
      sel = null;
      return renderAll();
    }
    if (sel && tryMove({ to: 'tab', col: c })) return;
    sel = { from: { from: 'tab', col: c, n: col.length - i } };
    renderAll();
  }

  function autoPlay(from) {
    const target = Sol.autoTarget(game, from);
    if (target) commitState(Sol.move(game, from, target));
  }

  ui.board.addEventListener('click', (e) => {
    if (won) return;
    const cardEl = e.target.closest('.sol-stack-card');
    const now = Date.now();
    if (cardEl) {
      const c = Number(cardEl.dataset.col);
      const i = Number(cardEl.dataset.i);
      const key = `t${c}:${i}`;
      if (lastClick.key === key && now - lastClick.at < 450) {
        lastClick = { key: null, at: 0 };
        sel = null;
        if (i === game.tableau[c].length - 1) autoPlay({ from: 'tab', col: c, n: 1 });
        else renderAll();
        return;
      }
      lastClick = { key, at: now };
      pile = 6 + c;
      return clickCard(c, i);
    }
    const pileEl = e.target.closest('[data-pile]');
    if (!pileEl) return;
    const p = Number(pileEl.dataset.pile);
    const key = `p${p}`;
    if (p === 1 && lastClick.key === key && now - lastClick.at < 450) {
      lastClick = { key: null, at: 0 };
      sel = null;
      autoPlay({ from: 'waste' });
      return;
    }
    lastClick = { key, at: now };
    pile = p;
    activatePile(p);
  });

  ui.actions.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'new') newGame(game.drawCount);
    if (act === 'undo' && past.length) {
      game = past.pop();
      sel = null;
      won = false;
      renderAll();
    }
  });
  ui.actions.addEventListener('change', (e) => {
    if (e.target.dataset.act === 'draw') newGame(Number(e.target.value));
  });

  function newGame(draw = game.drawCount) {
    game = Sol.newGame({ drawCount: draw });
    past = [];
    sel = null;
    won = false;
    startedAt = Date.now();
    elapsed = 0;
    renderAll();
  }

  const clock = setInterval(() => {
    if (disposed || won) return;
    elapsed = Math.floor((Date.now() - startedAt) / 1000);
    const el = ui.status.querySelector('[data-clock]');
    if (el) el.textContent = fmt(elapsed);
  }, 1000);

  const onKey = (e) => {
    if (!focusedHere(body)) return;
    const dir = DIR_KEYS[e.key];
    if (dir === 'left' || dir === 'right') { e.preventDefault(); movePile(dir === 'left' ? -1 : 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activatePile(pile); }
    else if (e.key === 'Escape') { sel = null; renderAll(); }
  };
  function movePile(d) {
    pile = (pile + d + PILES) % PILES;
    renderBoard();
  }
  document.addEventListener('keydown', onKey);

  renderAll();
  return {
    destroy() {
      disposed = true;
      clearInterval(clock);
      document.removeEventListener('keydown', onKey);
    },
    onPad(ev) {
      if (ev.type === 'dir' && (ev.dir === 'left' || ev.dir === 'right')) movePile(ev.dir === 'left' ? -1 : 1);
      if (ev.type === 'button' && ev.button === 'a') activatePile(pile);
      if (ev.type === 'button' && ev.button === 'b') { sel = null; renderAll(); }
    },
  };
}
