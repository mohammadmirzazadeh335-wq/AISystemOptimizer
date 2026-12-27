// Calculator. Expressions are parsed by a small recursive-descent parser with
// correct precedence (no eval). Supports + - × ÷ ^ %, parentheses and decimals.
import { escapeHtml } from '../core/format.js';

/** Evaluates an arithmetic expression. Throws Error on invalid input. */
export function evaluate(input) {
  const src = String(input).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\s+/g, '');
  if (!src) throw new Error('empty');
  let i = 0;
  const peek = () => src[i];
  const eat = (c) => {
    if (src[i] === c) {
      i++;
      return true;
    }
    return false;
  };

  function parseExpr() {
    let v = parseTerm();
    for (;;) {
      if (eat('+')) v += parseTerm();
      else if (eat('-')) v -= parseTerm();
      else return v;
    }
  }
  function parseTerm() {
    let v = parseUnary();
    for (;;) {
      if (eat('*')) v *= parseUnary();
      else if (eat('/')) {
        const d = parseUnary();
        if (d === 0) throw new Error('division by zero');
        v /= d;
      } else if (eat('%')) v = v % parseUnary();
      else return v;
    }
  }
  function parseUnary() {
    if (eat('-')) return -parseUnary();
    if (eat('+')) return parseUnary();
    return parsePow();
  }
  function parsePow() {
    const base = parseAtom();
    if (eat('^')) return base ** parseUnary();
    return base;
  }
  function parseAtom() {
    if (eat('(')) {
      const v = parseExpr();
      if (!eat(')')) throw new Error('missing )');
      return v;
    }
    const m = src.slice(i).match(/^(\d+\.?\d*|\.\d+)/);
    if (!m) throw new Error('unexpected input');
    i += m[0].length;
    return Number(m[0]);
  }

  const value = parseExpr();
  if (i !== src.length) throw new Error('unexpected input');
  if (!Number.isFinite(value)) throw new Error('overflow');
  return value;
}

export function format(n) {
  if (Math.abs(n) >= 1e12 || (Math.abs(n) < 1e-9 && n !== 0)) return n.toExponential(6);
  return String(Number(n.toPrecision(12)));
}

export const app = {
  id: 'calc',
  name: 'Calculator',
  icon: 'calc',
  tone: 'gold',
  size: { w: 320, h: 470 },
  singleton: true,
  mount(ctx) {
    const { body, title } = ctx;
    let expr = '';
    let result = '0';

    const KEYS = [
      ['C', 'fn'], ['(', 'fn'], [')', 'fn'], ['÷', 'op'],
      ['7'], ['8'], ['9'], ['×', 'op'],
      ['4'], ['5'], ['6'], ['−', 'op'],
      ['1'], ['2'], ['3'], ['+', 'op'],
      ['0', 'wide'], ['.'], ['=', 'eq'],
    ];

    body.innerHTML = `
      <div class="app-content" style="padding:16px">
        <div class="calc">
          <div class="display"><div class="expr" id="ca-expr"></div><div class="res" id="ca-res">0</div></div>
          ${KEYS.map(([k, cls]) => `<button class="${cls === 'op' ? 'op' : cls === 'fn' ? 'fn' : cls === 'eq' ? 'eq' : ''} ${cls === 'wide' ? 'wide' : ''}" data-k="${escapeHtml(k)}">${k}</button>`).join('')}
          <button class="fn" data-k="⌫" title="Backspace">⌫</button>
          <button class="fn" data-k="%">%</button>
          <button class="fn" data-k="^">xʸ</button>
        </div>
        <div class="muted" style="text-align:center;margin-top:12px;font-size:11px">Keyboard: digits, + - * / ( ) . ^ % · Enter = · Backspace · Esc clears</div>
      </div>`;
    title('Calculator');

    const draw = () => {
      body.querySelector('#ca-expr').textContent = expr;
      body.querySelector('#ca-res').textContent = result;
    };

    let fresh = false; // true right after "=": the next number starts a new calculation

    function press(k) {
      const map = { '×': '*', '÷': '/', '−': '-' };
      if (k === 'C') {
        expr = '';
        fresh = false;
      } else if (k === '⌫') {
        if (!fresh) expr = expr.slice(0, -1);
      } else if (k === '=') {
        try {
          result = format(evaluate(expr || result));
        } catch (err) {
          result = err.message === 'division by zero' ? 'Cannot divide by zero' : 'Error';
        }
        expr = '';
        fresh = true;
        return draw();
      } else if (/^[0-9.]$/.test(k)) {
        if (fresh) {
          expr = '';
          fresh = false;
        }
        expr += k;
      } else {
        if (fresh) {
          expr = result;
          fresh = false;
        }
        expr += map[k] || k;
      }
      // Live preview of the expression; keep the last valid value while typing.
      if (!expr) result = '0';
      else {
        try {
          result = format(evaluate(expr));
        } catch {
          /* incomplete expression */
        }
      }
      draw();
    }

    body.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => press(b.dataset.k)));
    const map = { '*': '×', '/': '÷', '-': '−', Enter: '=', '=': '=', Backspace: '⌫', Escape: 'C' };
    const onKey = (e) => {
      if (!body.closest('.win.focused')) return;
      const k = map[e.key] || (/^[0-9.+()%^]$/.test(e.key) ? e.key : null);
      if (k) {
        e.preventDefault();
        press(k);
      }
    };
    document.addEventListener('keydown', onKey);
    draw();
    return { destroy: () => document.removeEventListener('keydown', onKey) };
  },
};
