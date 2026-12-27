// DOM/canvas views for Banana Arcade. Every game is playable: keyboard,
// mouse and gamepad (D-pad / left stick = move, A = confirm, B = secondary).
// Each mount function returns { destroy(), onPad(event) }.
import * as L from './logic.js';

/** Keyboard input only reaches the game whose window is focused. */
function focusedHere(body) {
  return !!body.closest('.win.focused');
}

function shell(body, { title, hint, extra = '' }) {
  body.innerHTML = `
    <div class="game-stage" style="padding:14px;height:100%;overflow:auto" tabindex="-1">
      <div class="game-hud">${extra}</div>
      <div class="game-area" style="display:flex;flex-direction:column;align-items:center;gap:12px"></div>
      <div class="muted" style="text-align:center;max-width:520px;line-height:1.5">${hint}</div>
    </div>`;
  body.dataset.game = title;
  return {
    hud: body.querySelector('.game-hud'),
    area: body.querySelector('.game-area'),
    root: body.querySelector('.game-stage'),
  };
}

/* ---------- Snake ---------- */
export function mountSnake(body) {
  const { hud, area, root } = shell(body, {
    title: 'Snake',
    hint: 'Arrow keys / WASD or D-pad to steer · A to restart · Eat the gold food to grow.',
    extra: `<div class="score">Score <b id="sn-score">0</b></div><div class="score">Best <b id="sn-best">${localStorage.getItem('banana.arcade.snake') || 0}</b></div>`,
  });
  const cell = 20;
  const canvas = document.createElement('canvas');
  canvas.className = 'arena';
  canvas.width = 20 * cell;
  canvas.height = 20 * cell;
  canvas.style.width = `${Math.min(440, canvas.width)}px`;
  canvas.style.height = `${Math.min(440, canvas.height)}px`;
  area.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let state = L.snakeCreate(20, 20);
  let timer = null;
  const best = () => Number(localStorage.getItem('banana.arcade.snake') || 0);

  function draw() {
    ctx.fillStyle = '#08080c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    for (let i = 0; i <= 20; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, canvas.height);
      ctx.moveTo(0, i * cell); ctx.lineTo(canvas.width, i * cell);
      ctx.stroke();
    }
    if (state.food) {
      const fx = state.food.x * cell + cell / 2;
      const fy = state.food.y * cell + cell / 2;
      const g = ctx.createRadialGradient(fx, fy, 2, fx, fy, cell);
      g.addColorStop(0, '#fff27a');
      g.addColorStop(1, 'rgba(255,225,53,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(fx, fy, cell, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe135';
      ctx.beginPath(); ctx.arc(fx, fy, cell * 0.36, 0, Math.PI * 2); ctx.fill();
    }
    state.snake.forEach((p, i) => {
      const t = i / Math.max(1, state.snake.length - 1);
      ctx.fillStyle = i === 0 ? '#ffe135' : `rgba(${Math.round(178 - 40 * t)},${Math.round(107 - 40 * t)},255,${1 - t * 0.5})`;
      const r = i === 0 ? 6 : 5;
      roundRect(ctx, p.x * cell + 2, p.y * cell + 2, cell - 4, cell - 4, r);
      ctx.fill();
    });
    if (!state.alive) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, canvas.height / 2 - 46, canvas.width, 92);
      ctx.fillStyle = '#fff';
      ctx.font = '700 26px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Game over', canvas.width / 2, canvas.height / 2 - 4);
      ctx.font = '500 14px Inter, system-ui, sans-serif';
      ctx.fillText('Press R or A to play again', canvas.width / 2, canvas.height / 2 + 22);
    }
    hud.querySelector('#sn-score').textContent = state.score;
    hud.querySelector('#sn-best').textContent = Math.max(best(), state.score);
  }

  function step() {
    const prev = state;
    state = L.snakeTick(state);
    if (!state.alive && prev.alive) {
      const b = Math.max(best(), state.score);
      localStorage.setItem('banana.arcade.snake', String(b));
      stop();
    }
    draw();
  }
  function start() {
    stop();
    timer = setInterval(step, 105);
  }
  function stop() {
    clearInterval(timer);
    timer = null;
  }
  function restart() {
    state = L.snakeCreate(20, 20);
    draw();
    start();
  }
  const keyMap = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
  const onKey = (e) => {
    if (!focusedHere(body)) return;
    const dir = keyMap[e.key];
    if (dir) {
      e.preventDefault();
      state = L.snakeTurn(state, dir);
      if (timer == null && state.alive) start();
    } else if (e.key === 'r' || e.key === 'R') restart();
  };
  document.addEventListener('keydown', onKey);
  draw();
  start();
  root.focus({ preventScroll: true });
  return {
    destroy() {
      stop();
      document.removeEventListener('keydown', onKey);
    },
    onPad(ev) {
      if (ev.type === 'dir') {
        state = L.snakeTurn(state, ev.dir);
        if (timer == null && state.alive) start();
      } else if (ev.button === 'a' && !state.alive) restart();
    },
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ---------- 2048 ---------- */
const TILE = {
  2: ['#2a2a36', '#fff'], 4: ['#33304a', '#fff'], 8: ['#5b3b8c', '#fff'], 16: ['#7c3aed', '#fff'],
  32: ['#9b5cff', '#fff'], 64: ['#c08cff', '#fff'], 128: ['#e8b923', '#1a1500'], 256: ['#ffd23f', '#1a1500'],
  512: ['#ffe135', '#1a1500'], 1024: ['#fff27a', '#1a1500'], 2048: ['#5fe3a1', '#04140c'],
};
export function mount2048(body) {
  const { hud, area, root } = shell(body, {
    title: '2048',
    hint: 'Arrow keys / WASD / D-pad slide the tiles. Equal tiles merge. Reach 2048 to win.',
    extra: '<div class="score">Score <b id="t-score">0</b></div><div class="score">Best <b id="t-best">0</b></div><button class="btn small" id="t-new">New game</button>',
  });
  let board = L.addRandomTile(L.addRandomTile(new Array(16).fill(0)));
  let score = 0;
  let won = false;
  const bestKey = 'banana.arcade.2048';
  const grid = document.createElement('div');
  grid.className = 'board-2048';
  area.appendChild(grid);
  const status = document.createElement('div');
  status.className = 'muted';
  area.appendChild(status);

  function render() {
    grid.innerHTML = board
      .map((v) => {
        const [bg, fg] = TILE[v] || ['#ff6b9a', '#fff'];
        return `<div style="background:${v ? bg : 'rgba(255,255,255,.06)'};color:${fg};font-size:${v >= 1024 ? 18 : v >= 128 ? 20 : 24}px">${v || ''}</div>`;
      })
      .join('');
    hud.querySelector('#t-score').textContent = score;
    const best = Math.max(Number(localStorage.getItem(bestKey) || 0), score);
    localStorage.setItem(bestKey, String(best));
    hud.querySelector('#t-best').textContent = best;
    if (!L.canMove2048(board)) status.innerHTML = '<b style="color:var(--danger)">No moves left.</b> Start a new game.';
    else if (won) status.innerHTML = '<b style="color:var(--ok)">2048 reached!</b> Keep going for a higher score.';
    else status.textContent = '';
  }

  function play(dir) {
    if (!L.canMove2048(board)) return;
    const res = L.move2048(board, dir);
    if (!res.moved) return;
    board = L.addRandomTile(res.board);
    score += res.gained;
    if (!won && board.includes(2048)) won = true;
    render();
  }
  const newGame = () => {
    board = L.addRandomTile(L.addRandomTile(new Array(16).fill(0)));
    score = 0;
    won = false;
    render();
  };
  const keyMap = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
  const onKey = (e) => {
    if (!focusedHere(body)) return;
    const dir = keyMap[e.key];
    if (dir) {
      e.preventDefault();
      play(dir);
    }
  };
  document.addEventListener('keydown', onKey);
  hud.querySelector('#t-new').onclick = newGame;
  render();
  root.focus({ preventScroll: true });
  return {
    destroy() {
      document.removeEventListener('keydown', onKey);
    },
    onPad(ev) {
      if (ev.type === 'dir') play(ev.dir);
      if (ev.type === 'button' && ev.button === 'a') newGame();
    },
  };
}

/* ---------- Tic Tac Toe ---------- */
export function mountTicTacToe(body, initialMode = '2p') {
  const { hud, area } = shell(body, {
    title: 'Tic Tac Toe',
    hint: 'Two players share this computer: X starts. Or play against the computer (unbeatable minimax). Gamepad: D-pad moves, A places.',
    extra: '<div class="tabs" id="ttt-mode"><button data-m="2p" class="on">2 players</button><button data-m="ai">vs computer</button></div><div class="score" id="ttt-score">X 0 · O 0 · Draws 0</div>',
  });
  let mode = initialMode === 'ai' ? 'ai' : '2p';
  let board = new Array(9).fill('');
  let turn = 'X';
  let cursor = 4;
  const score = { X: 0, O: 0, draw: 0 };
  const grid = document.createElement('div');
  grid.className = 'ttt';
  area.appendChild(grid);
  const status = document.createElement('div');
  status.style.fontWeight = '600';
  area.appendChild(status);
  const reset = document.createElement('button');
  reset.className = 'btn small';
  reset.textContent = 'Next round';
  reset.hidden = true;
  reset.onclick = () => round();
  area.appendChild(reset);

  function render() {
    const r = L.tttResult(board);
    grid.innerHTML = board
      .map((v, i) => `<button class="${v ? v.toLowerCase() : ''} ${r.line?.includes(i) ? 'win' : ''}" data-i="${i}" ${v || r.winner ? 'disabled' : ''} style="${i === cursor && !r.winner ? 'outline:2px solid var(--neon);outline-offset:-4px' : ''}" aria-label="Cell ${i + 1}">${v}</button>`)
      .join('');
    grid.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => place(Number(b.dataset.i))));
    if (r.winner) {
      status.innerHTML = r.winner === 'draw' ? 'It is a draw.' : `${r.winner} wins!`;
      reset.hidden = false;
    } else {
      status.textContent = mode === 'ai' && turn === 'O' ? 'Computer is thinking…' : `Turn: ${turn}`;
      reset.hidden = true;
    }
    hud.querySelector('#ttt-score').textContent = `X ${score.X} · O ${score.O} · Draws ${score.draw}`;
    hud.querySelectorAll('#ttt-mode button').forEach((b) => b.classList.toggle('on', b.dataset.m === mode));
  }

  function place(i) {
    if (board[i] || L.tttResult(board).winner) return;
    board[i] = turn;
    cursor = i;
    afterMove();
  }

  function afterMove() {
    const r = L.tttResult(board);
    if (r.winner) {
      score[r.winner] += 1;
      render();
      return;
    }
    turn = turn === 'X' ? 'O' : 'X';
    render();
    if (mode === 'ai' && turn === 'O') {
      setTimeout(() => {
        if (!body.isConnected) return;
        const m = L.tttBestMove(board, 'O');
        if (m >= 0) {
          board[m] = 'O';
          turn = 'X';
          const res = L.tttResult(board);
          if (res.winner) score[res.winner] += 1;
          render();
        }
      }, 320);
    }
  }

  function round() {
    board = new Array(9).fill('');
    turn = 'X';
    render();
  }

  hud.querySelectorAll('#ttt-mode button').forEach((b) =>
    b.addEventListener('click', () => {
      mode = b.dataset.m;
      score.X = score.O = score.draw = 0;
      round();
    }),
  );

  const keyMap = { ArrowUp: -3, ArrowDown: 3, ArrowLeft: -1, ArrowRight: 1 };
  const onKey = (e) => {
    if (!focusedHere(body)) return;
    if (e.key in keyMap) {
      e.preventDefault();
      moveCursor(keyMap[e.key]);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      place(cursor);
    }
  };
  const moveCursor = (delta) => {
    const row = Math.floor(cursor / 3);
    const col = cursor % 3;
    if (delta === -3 && row > 0) cursor -= 3;
    if (delta === 3 && row < 2) cursor += 3;
    if (delta === -1 && col > 0) cursor -= 1;
    if (delta === 1 && col < 2) cursor += 1;
    render();
  };
  document.addEventListener('keydown', onKey);
  render();
  return {
    destroy() {
      document.removeEventListener('keydown', onKey);
    },
    onPad(ev) {
      if (ev.type === 'dir') {
        const d = { up: -3, down: 3, left: -1, right: 1 }[ev.dir];
        moveCursor(d);
      }
      if (ev.type === 'button' && ev.button === 'a') place(cursor);
      if (ev.type === 'button' && ev.button === 'b') round();
    },
  };
}

/* ---------- Minesweeper ---------- */
export const MINE_LEVELS = {
  beginner: { label: 'Beginner', w: 9, h: 9, mines: 10 },
  intermediate: { label: 'Intermediate', w: 16, h: 16, mines: 40 },
  expert: { label: 'Expert', w: 30, h: 16, mines: 99 },
};

export function mountMinesweeper(body, { level = 'beginner' } = {}) {
  let current = MINE_LEVELS[level] ? level : 'beginner';
  let W = MINE_LEVELS[current].w;
  let H = MINE_LEVELS[current].h;
  let MINES = MINE_LEVELS[current].mines;
  const { hud, area } = shell(body, {
    title: 'Minesweeper',
    hint: 'Click to reveal · Right-click (or B on a gamepad) to flag · The first click is always safe. Arrow keys move the cursor, Enter reveals, F flags.',
    extra: `<label class="score">Level <select id="mw-level" class="field" style="height:28px;margin-left:6px">${Object.entries(MINE_LEVELS).map(([k, v]) => `<option value="${k}" ${k === current ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label><div class="score">Mines <b id="mw-left">${MINES}</b></div><div class="score">Time <b id="mw-time">0</b>s</div><button class="btn small" id="mw-new">New game</button>`,
  });
  let s = null;
  let cursor = 0;
  let started = 0;
  let timer = null;
  const grid = document.createElement('div');
  grid.className = 'mine-grid';
  grid.style.gridTemplateColumns = `repeat(${W}, ${W > 16 ? 24 : 30}px)`;
  area.appendChild(grid);
  const status = document.createElement('div');
  status.style.fontWeight = '600';
  area.appendChild(status);
  const colors = ['', '#5fe3a1', '#ffe135', '#ff8a5c', '#b26bff', '#ff5d6c', '#4cc9f0', '#fff', '#aaa'];

  function render() {
    const cells = [];
    for (let i = 0; i < W * H; i++) {
      const b = document.createElement('button');
      b.dataset.i = String(i);
      b.setAttribute('aria-label', `Cell ${i % W + 1}, row ${Math.floor(i / W) + 1}`);
      if (!s) {
        b.className = '';
      } else if (s.open[i]) {
        b.className = `open${s.mine[i] ? ' mine' : ''}`;
        b.textContent = s.mine[i] ? '✹' : s.near[i] || '';
        if (!s.mine[i] && s.near[i]) b.style.color = colors[s.near[i]];
      } else if (s.flag[i]) {
        b.className = 'flag';
        b.textContent = '⚑';
      }
      if (i === cursor) b.style.outline = '2px solid var(--neon)';
      cells.push(b);
    }
    grid.replaceChildren(...cells);
    const flags = s ? s.flag.filter(Boolean).length : 0;
    hud.querySelector('#mw-left').textContent = MINES - flags;
    if (s?.state === 'lost') status.innerHTML = '<span style="color:var(--danger)">Boom! Game over.</span>';
    else if (s?.state === 'won') status.innerHTML = '<span style="color:var(--ok)">You cleared the field!</span>';
    else status.textContent = s ? '' : 'Click any cell to start.';
  }

  function tick() {
    hud.querySelector('#mw-time').textContent = started ? Math.floor((Date.now() - started) / 1000) : 0;
  }

  function endIfDone() {
    if (s.state !== 'playing') {
      clearInterval(timer);
      timer = null;
      tick();
    }
  }

  function reveal(i) {
    if (!s) {
      s = L.mineCreate(W, H, MINES, i);
      started = Date.now();
      timer = setInterval(tick, 500);
    }
    s = L.mineReveal(s, i);
    render();
    endIfDone();
  }

  function flag(i) {
    if (!s) return;
    s = L.mineToggleFlag(s, i);
    render();
  }

  function newGame() {
    s = null;
    started = 0;
    clearInterval(timer);
    timer = null;
    tick();
    render();
  }

  grid.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]');
    if (!b) return;
    cursor = Number(b.dataset.i);
    reveal(cursor);
  });
  grid.addEventListener('contextmenu', (e) => {
    const b = e.target.closest('button[data-i]');
    if (!b) return;
    e.preventDefault();
    flag(Number(b.dataset.i));
  });
  hud.querySelector('#mw-new').onclick = newGame;
  hud.querySelector('#mw-level').onchange = (e) => {
    current = MINE_LEVELS[e.target.value] ? e.target.value : current;
    W = MINE_LEVELS[current].w;
    H = MINE_LEVELS[current].h;
    MINES = MINE_LEVELS[current].mines;
    grid.style.gridTemplateColumns = `repeat(${W}, ${W > 16 ? 24 : 30}px)`;
    cursor = 0;
    newGame();
  };

  const onKey = (e) => {
    if (!focusedHere(body)) return;
    const moves = { ArrowUp: -W, ArrowDown: W, ArrowLeft: -1, ArrowRight: 1 };
    if (e.key in moves) {
      e.preventDefault();
      moveCursor(moves[e.key]);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      reveal(cursor);
    } else if (e.key === 'f' || e.key === 'F') {
      flag(cursor);
    }
  };
  function moveCursor(delta) {
    const x = cursor % W;
    const y = Math.floor(cursor / W);
    if (delta === -W && y > 0) cursor -= W;
    if (delta === W && y < H - 1) cursor += W;
    if (delta === -1 && x > 0) cursor -= 1;
    if (delta === 1 && x < W - 1) cursor += 1;
    render();
  }
  document.addEventListener('keydown', onKey);
  render();
  tick();
  return {
    destroy() {
      clearInterval(timer);
      document.removeEventListener('keydown', onKey);
    },
    onPad(ev) {
      if (ev.type === 'dir') moveCursor({ up: -W, down: W, left: -1, right: 1 }[ev.dir]);
      if (ev.type === 'button' && ev.button === 'a') reveal(cursor);
      if (ev.type === 'button' && ev.button === 'b') flag(cursor);
    },
  };
}

/* ---------- Sudoku ---------- */
export function mountSudoku(body) {
  const { hud, area } = shell(body, {
    title: 'Sudoku',
    hint: 'Click a cell and type 1–9 (0 or Backspace clears). Arrow keys move. Check highlights mistakes. Gamepad: D-pad moves, A cycles the digit.',
    extra: '<button class="btn small" id="su-check">Check</button><button class="btn small" id="su-new">New puzzle</button><div class="score" id="su-status">Holes 0</div>',
  });
  let data = L.sudokuPuzzle(42);
  let grid = data.puzzle.slice();
  let givens = data.puzzle.map((v) => v !== 0);
  let sel = 0;
  let showErrors = false;
  const board = document.createElement('div');
  board.className = 'sudoku';
  area.appendChild(board);
  const info = document.createElement('div');
  info.style.fontWeight = '600';
  area.appendChild(info);

  function render() {
    const bad = showErrors ? L.sudokuConflicts(grid) : new Set();
    const solved = grid.every((v, i) => v === data.solution[i]);
    board.innerHTML = grid
      .map((v, i) => {
        const cls = [givens[i] ? 'given' : v ? 'user' : '', bad.has(i) || (showErrors && v && v !== data.solution[i]) ? 'bad' : '', i === sel ? 'sel' : ''].join(' ');
        return `<button class="${cls}" data-i="${i}" aria-label="Cell ${Math.floor(i / 9) + 1},${(i % 9) + 1}">${v || ''}</button>`;
      })
      .join('');
    board.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      sel = Number(b.dataset.i);
      render();
    }));
    hud.querySelector('#su-status').textContent = `Empty ${grid.filter((v) => !v).length}`;
    info.innerHTML = solved ? '<span style="color:var(--ok)">Solved! Well played.</span>' : showErrors && L.sudokuConflicts(grid).size ? '<span style="color:var(--danger)">Some cells are wrong.</span>' : '';
  }

  function setDigit(d) {
    if (givens[sel]) return;
    grid[sel] = d;
    showErrors = false;
    render();
  }

  const moves = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 };
  const onKey = (e) => {
    if (!focusedHere(body)) return;
    if (e.key in moves) {
      e.preventDefault();
      moveSel(moves[e.key]);
    } else if (/^[0-9]$/.test(e.key)) {
      setDigit(Number(e.key));
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      setDigit(0);
    }
  };
  function moveSel(delta) {
    const r = Math.floor(sel / 9);
    const c = sel % 9;
    if (delta === -9 && r > 0) sel -= 9;
    if (delta === 9 && r < 8) sel += 9;
    if (delta === -1 && c > 0) sel -= 1;
    if (delta === 1 && c < 8) sel += 1;
    render();
  }
  hud.querySelector('#su-check').onclick = () => {
    showErrors = true;
    render();
  };
  hud.querySelector('#su-new').onclick = () => {
    data = L.sudokuPuzzle(42);
    grid = data.puzzle.slice();
    givens = data.puzzle.map((v) => v !== 0);
    showErrors = false;
    render();
  };
  document.addEventListener('keydown', onKey);
  render();
  return {
    destroy() {
      document.removeEventListener('keydown', onKey);
    },
    onPad(ev) {
      if (ev.type === 'dir') moveSel({ up: -9, down: 9, left: -1, right: 1 }[ev.dir]);
      if (ev.type === 'button' && ev.button === 'a' && !givens[sel]) setDigit((grid[sel] + 1) % 10);
    },
  };
}

/* ---------- Pong ---------- */
export function mountPong(body, { twoPlayer = false } = {}) {
  const { hud, area } = shell(body, {
    title: 'Pong',
    hint: twoPlayer
      ? 'Two players, one keyboard: Left player W/S · Right player ↑/↓. Gamepads: pad 1 controls the left paddle, pad 2 the right. First to 7 wins.'
      : 'You control the left paddle: W/S or ↑/↓ or the left stick. First to 7 wins.',
    extra: `<div class="score">${twoPlayer ? 'Player 1' : 'You'} <b id="pg-l">0</b></div><div class="score">${twoPlayer ? 'Player 2' : 'Computer'} <b id="pg-r">0</b></div>`,
  });
  const canvas = document.createElement('canvas');
  canvas.className = 'arena';
  canvas.width = 640;
  canvas.height = 360;
  canvas.style.width = 'min(640px, 100%)';
  canvas.style.height = 'auto';
  area.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let s = L.pongCreate({ w: 640, h: 360, speed: 5 });
  const keys = new Set();
  let aiTarget = 180;
  let frame = 0;
  let raf = 0;
  let paused = false;

  const down = (e) => {
    if (!focusedHere(body)) return;
    if (['ArrowUp', 'ArrowDown', 'w', 's', 'W', 'S', ' '].includes(e.key)) e.preventDefault();
    keys.add(e.key);
    if (e.key === ' ' && s.winner) reset();
  };
  const up = (e) => keys.delete(e.key);
  document.addEventListener('keydown', down);
  document.addEventListener('keyup', up);

  function padAxis(index) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[index];
    if (!pad) return 0;
    if (pad.buttons[12]?.pressed) return -1;
    if (pad.buttons[13]?.pressed) return 1;
    const ay = pad.axes[1] || 0;
    if (Math.abs(ay) > 0.4) return Math.sign(ay);
    return 0;
  }

  function inputs() {
    const left = (keys.has('w') || keys.has('W') ? -1 : 0) + (!twoPlayer && (keys.has('ArrowUp')) ? -1 : 0) + (!twoPlayer && keys.has('ArrowDown') ? 1 : 0) + (keys.has('s') || keys.has('S') ? 1 : 0) + padAxis(0);
    let right = 0;
    if (twoPlayer) {
      right = (keys.has('ArrowUp') ? -1 : 0) + (keys.has('ArrowDown') ? 1 : 0) + padAxis(1);
    } else {
      // Computer: reacts every 8 frames with a small aim error for a fair match.
      if (frame % 8 === 0) aiTarget = s.ball.y + (s.ball.vx > 0 ? (Math.sin(frame) * 14) : 0);
      const mid = s.right + s.paddleH / 2;
      right = Math.abs(aiTarget - mid) > 6 ? Math.sign(aiTarget - mid) * 0.8 : 0;
    }
    return { left: Math.max(-1, Math.min(1, left)), right: Math.max(-1, Math.min(1, right)) };
  }

  function draw() {
    ctx.fillStyle = '#08080c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setLineDash([8, 10]);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.moveTo(canvas.width / 2, 0); ctx.lineTo(canvas.width / 2, canvas.height); ctx.stroke();
    ctx.setLineDash([]);
    const grd = (y) => {
      const g = ctx.createLinearGradient(0, y, 0, y + s.paddleH);
      g.addColorStop(0, '#ffe135');
      g.addColorStop(1, '#b26bff');
      return g;
    };
    ctx.fillStyle = grd(s.left);
    roundRect(ctx, 10, s.left, 8, s.paddleH, 4); ctx.fill();
    ctx.fillStyle = grd(s.right);
    roundRect(ctx, canvas.width - 18, s.right, 8, s.paddleH, 4); ctx.fill();
    ctx.shadowColor = '#ffe135';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#ffe135';
    ctx.beginPath(); ctx.arc(s.ball.x, s.ball.y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '700 40px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(s.score[0]), canvas.width / 2 - 60, 56);
    ctx.fillText(String(s.score[1]), canvas.width / 2 + 60, 56);
    if (s.winner) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, canvas.height / 2 - 40, canvas.width, 80);
      ctx.fillStyle = '#fff';
      ctx.font = '700 22px Inter, system-ui, sans-serif';
      const name = s.winner === 'left' ? (twoPlayer ? 'Player 1' : 'You') : (twoPlayer ? 'Player 2' : 'Computer');
      ctx.fillText(`${name} wins! Press Space to play again`, canvas.width / 2, canvas.height / 2 + 8);
    }
    hud.querySelector('#pg-l').textContent = s.score[0];
    hud.querySelector('#pg-r').textContent = s.score[1];
  }

  function reset() {
    s = L.pongCreate({ w: 640, h: 360, speed: 5 });
  }

  function loop() {
    if (!body.isConnected) return;
    frame += 1;
    if (!paused) s = L.pongStep(s, inputs());
    draw();
    raf = requestAnimationFrame(loop);
  }
  draw();
  raf = requestAnimationFrame(loop);
  return {
    destroy() {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', down);
      document.removeEventListener('keyup', up);
    },
    onPad(ev) {
      if (ev.type === 'button' && ev.button === 'a' && s.winner) reset();
      if (ev.type === 'button' && ev.button === 'b') paused = !paused;
    },
  };
}

