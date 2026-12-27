import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, format } from '../public/js/apps/calculator.js';

test('respects operator precedence and parentheses', () => {
  assert.equal(evaluate('2+3*4'), 14);
  assert.equal(evaluate('(2+3)*4'), 20);
  assert.equal(evaluate('10-4-3'), 3);
  assert.equal(evaluate('8/4/2'), 1);
  assert.equal(evaluate('2^3^2'), 512, 'power is right-associative');
  assert.equal(evaluate('-2^2'), -4, 'unary minus binds looser than power');
});

test('supports the display symbols and decimals', () => {
  assert.equal(evaluate('6×7'), 42);
  assert.equal(evaluate('9÷3'), 3);
  assert.equal(evaluate('5−8'), -3);
  assert.equal(evaluate('.5+.25'), 0.75);
  assert.equal(evaluate('10%3'), 1);
});

test('rejects invalid input and division by zero', () => {
  assert.throws(() => evaluate('2+'), /unexpected/);
  assert.throws(() => evaluate('(2+3'), /missing/);
  assert.throws(() => evaluate('1/0'), /division by zero/);
  assert.throws(() => evaluate('2+alert(1)'), /unexpected/, 'no code execution');
  assert.throws(() => evaluate(''), /empty/);
});

test('format trims floating point noise and uses exponent for huge values', () => {
  assert.equal(format(0.1 + 0.2), '0.3');
  assert.equal(format(2), '2');
  assert.match(format(1e15), /e\+/);
});
