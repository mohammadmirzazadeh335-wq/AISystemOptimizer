// Klondike solitaire rules (draw 1 or draw 3). Pure functions: state in,
// new state out, so the rules are unit-tested and the view stays thin.
//
// Card: { s: 'S'|'H'|'D'|'C', r: 1..13, up: boolean }
// Locations used by moves:
//   { from: 'waste' }                       top card of the waste pile
//   { from: 'tab', col, n }                 n face-up cards from a tableau column
//   { from: 'found', suit }                 top card of a foundation
// Destinations: { to: 'tab', col } or { to: 'found', suit }.

export const SUITS = ['S', 'H', 'D', 'C'];
export const RED = { H: true, D: true, S: false, C: false };
export const RANK_LABEL = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export function newDeck() {
  const deck = [];
  for (const s of SUITS) for (let r = 1; r <= 13; r++) deck.push({ s, r, up: false });
  return deck;
}

/** Fisher-Yates shuffle with an injectable random source. */
export function shuffle(list, rng = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newGame({ drawCount = 1, rng = Math.random } = {}) {
  const deck = shuffle(newDeck(), rng);
  const tableau = Array.from({ length: 7 }, () => []);
  for (let col = 0; col < 7; col++) {
    for (let k = 0; k <= col; k++) {
      const card = deck.pop();
      card.up = k === col;
      tableau[col].push(card);
    }
  }
  return {
    tableau,
    stock: deck,            // face-down
    waste: [],              // face-up
    foundations: { S: [], H: [], D: [], C: [] },
    drawCount,
    moves: 0,
  };
}

export const isRed = (card) => !!RED[card.s];

/** Can `card` be placed on tableau top card `top` (or an empty column)? */
export function canStackOnTableau(card, top) {
  if (!top) return card.r === 13;
  return top.up && isRed(card) !== isRed(top) && card.r === top.r - 1;
}

export function canStackOnFoundation(card, pile) {
  const top = pile[pile.length - 1];
  if (!top) return card.r === 1;
  return card.s === top.s && card.r === top.r + 1;
}

/** Turn over the stock, or recycle the waste when the stock is empty. */
export function drawCards(state) {
  const next = clone(state);
  if (next.stock.length) {
    const n = Math.min(next.drawCount, next.stock.length);
    for (let i = 0; i < n; i++) {
      const card = next.stock.pop();
      card.up = true;
      next.waste.push(card);
    }
  } else if (next.waste.length) {
    next.stock = next.waste.reverse().map((c) => ({ ...c, up: false }));
    next.waste = [];
  } else {
    return null;
  }
  next.moves++;
  return next;
}

/** The cards a move would carry, or null if the source is invalid. */
function movingCards(state, from) {
  if (from.from === 'waste') return state.waste.length ? [state.waste[state.waste.length - 1]] : null;
  if (from.from === 'found') {
    const pile = state.foundations[from.suit];
    return pile.length ? [pile[pile.length - 1]] : null;
  }
  if (from.from === 'tab') {
    const col = state.tableau[from.col];
    if (!col) return null;
    const n = from.n ?? 1;
    const run = col.slice(col.length - n);
    if (!run.length || run.length !== n || run.some((c) => !c.up)) return null;
    // A multi-card move must itself be a valid descending alternating run.
    for (let i = 1; i < run.length; i++) if (!canStackOnTableau(run[i], run[i - 1])) return null;
    return run;
  }
  return null;
}

/** Applies a move if it is legal, otherwise returns null. */
export function move(state, from, to) {
  const cards = movingCards(state, from);
  if (!cards) return null;
  const next = clone(state);
  const lift = () => {
    if (from.from === 'waste') next.waste.pop();
    else if (from.from === 'found') next.foundations[from.suit].pop();
    else next.tableau[from.col].splice(next.tableau[from.col].length - cards.length, cards.length);
  };

  if (to.to === 'tab') {
    if (from.from === 'tab' && from.col === to.col) return null;
    const target = next.tableau[to.col];
    if (!target || !canStackOnTableau(cards[0], target[target.length - 1])) return null;
    lift();
    target.push(...cards);
  } else if (to.to === 'found') {
    // Only single cards can go to a foundation.
    if (cards.length !== 1 || cards[0].s !== to.suit) return null;
    if (!canStackOnFoundation(cards[0], next.foundations[to.suit])) return null;
    lift();
    next.foundations[to.suit].push(cards[0]);
  } else {
    return null;
  }
  flipTops(next);
  next.moves++;
  return next;
}

/** Finds a foundation for the card at `from`, for double-click auto-play. */
export function autoTarget(state, from) {
  const cards = movingCards(state, from);
  if (!cards || cards.length !== 1) return null;
  const card = cards[0];
  return SUITS.includes(card.s) && canStackOnFoundation(card, state.foundations[card.s])
    ? { to: 'found', suit: card.s }
    : null;
}

/** Turn over any face-down card that is now on top of a column. */
function flipTops(state) {
  for (const col of state.tableau) {
    const top = col[col.length - 1];
    if (top && !top.up) top.up = true;
  }
}

export function foundationCount(state) {
  return SUITS.reduce((n, s) => n + state.foundations[s].length, 0);
}

export const isWon = (state) => foundationCount(state) === 52;

/** False when no move exists at all (drawing from the stock also counts as a move). */
export function hasAnyMove(state) {
  if (state.stock.length || state.waste.length) return true;
  for (let c = 0; c < 7; c++) {
    const col = state.tableau[c];
    for (let i = col.length - 1; i >= 0 && col[i].up; i--) {
      const n = col.length - i;
      for (let d = 0; d < 7; d++) {
        if (d !== c && move(state, { from: 'tab', col: c, n }, { to: 'tab', col: d })) return true;
      }
      if (n === 1 && autoTarget(state, { from: 'tab', col: c, n: 1 })) return true;
    }
  }
  return false;
}

function clone(state) {
  return structuredClone(state);
}
