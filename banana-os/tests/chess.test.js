// Chess rules: move counts (perft), check / mate / stalemate, castling,
// en passant, promotion, and the computer's basic behaviour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/js/games/chess.js';

const perft = (state, depth) => {
  if (depth === 0) return 1;
  let n = 0;
  for (const m of C.legalMoves(state)) n += perft(C.applyMove(state, m), depth - 1);
  return n;
};
const find = (state, uci) => C.legalMoves(state).find((m) => C.uci(m) === uci);
const play = (state, ...ucis) => ucis.reduce((s, u) => {
  const m = find(s, u);
  assert.ok(m, `illegal move in test: ${u}`);
  return C.applyMove(s, m);
}, state);

test('perft: starting position matches the known move counts', () => {
  const s = C.initialState();
  assert.equal(perft(s, 1), 20);
  assert.equal(perft(s, 2), 400);
  assert.equal(perft(s, 3), 8902);
});

test('perft: "Kiwipete" exercises castling, pins and en passant', () => {
  const s = C.fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  assert.equal(perft(s, 1), 48);
  assert.equal(perft(s, 2), 2039);
});

test('perft: position 3 covers en passant and promotion edge cases', () => {
  const s = C.fromFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1');
  assert.equal(perft(s, 1), 14);
  assert.equal(perft(s, 2), 191);
});

test("fool's mate is detected as checkmate", () => {
  const s = play(C.initialState(), 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  assert.equal(C.status(s), 'checkmate');
  assert.equal(C.legalMoves(s).length, 0);
});

test('stalemate is a draw by no-legal-move, not a win', () => {
  const s = C.fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(C.status(s), 'stalemate');
});

test('check is reported and an illegal move that leaves the king in check is rejected', () => {
  const s = play(C.initialState(), 'e2e4', 'f7f6', 'd1h5');
  assert.equal(C.status(s), 'check');
  // Black must answer the check: a random pawn move that ignores it is not legal.
  assert.equal(find(s, 'a7a6'), undefined);
});

test('castling moves both king and rook and clears the rights', () => {
  const s = C.fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const after = C.applyMove(s, find(s, 'e1g1'));
  assert.equal(after.board[C.sqOf(7, 6)].t, 'k');
  assert.equal(after.board[C.sqOf(7, 5)].t, 'r');
  assert.equal(after.castling.wK, false);
  assert.equal(after.castling.wQ, false);
  assert.equal(after.castling.bK, true);
});

test('castling is not allowed through an attacked square', () => {
  // Black rook on f8 attacks f1, so White cannot castle kingside.
  const s = C.fromFen('5r2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  assert.equal(find(s, 'e1g1'), undefined);
  assert.ok(find(s, 'e1c1'));
});

test('en passant capture removes the passed pawn', () => {
  const s = play(C.initialState(), 'e2e4', 'a7a6', 'e4e5', 'd7d5');
  const ep = find(s, 'e5d6');
  assert.ok(ep, 'en passant must be legal right after a double step');
  const after = C.applyMove(s, ep);
  assert.equal(after.board[C.parseSq('d5')], null);
  assert.equal(after.board[C.parseSq('d6')].t, 'p');
});

test('promotion produces a choice of pieces', () => {
  const s = C.fromFen('8/P6k/8/8/8/8/8/K7 w - - 0 1');
  const promos = C.legalMoves(s).filter((m) => m.from === C.parseSq('a7')).map((m) => m.promo).sort();
  assert.deepEqual(promos, ['b', 'n', 'q', 'r'].sort());
  const queen = C.applyMove(s, C.legalMoves(s).find((m) => m.promo === 'q'));
  assert.equal(queen.board[C.parseSq('a8')].t, 'q');
});

test('insufficient material and the fifty-move rule are draws', () => {
  assert.equal(C.status(C.fromFen('8/8/4k3/8/8/8/8/4K3 w - - 0 1')), 'draw');
  assert.equal(C.status(C.fromFen('8/8/4k3/8/8/8/8/4KN2 w - - 100 80')), 'draw');
  assert.equal(C.status(C.fromFen('8/8/4k3/8/8/8/8/4KR2 w - - 0 1')), 'ongoing');
});

test('the computer takes a hanging queen and finds mate in one', () => {
  const hanging = C.fromFen('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1'); // Rxd5 wins the queen
  const m = C.bestMove(hanging, 2, () => 0);
  assert.equal(C.uci(m), 'd1d5');
  const mateIn1 = C.fromFen('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'); // Ra8#
  assert.equal(C.uci(C.bestMove(mateIn1, 2, () => 0)), 'a1a8');
});

test('algebraic helpers round-trip', () => {
  for (const s of ['a1', 'h8', 'e4']) assert.equal(C.algebraic(C.parseSq(s)), s);
});
