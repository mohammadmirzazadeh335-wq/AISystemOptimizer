// Banana Terminal: runs the backend's built-in command set. It is not a system
// shell and cannot start programs; the header and help text say so. Command
// history is kept per window with the arrow keys.
import { icon } from '../shell/icons.js';
import { api, checkBackend, status as backend } from '../core/api.js';
import { escapeHtml } from '../core/format.js';

export const app = {
  id: 'terminal',
  name: 'Terminal',
  icon: 'terminal',
  tone: 'dark',
  size: { w: 760, h: 480 },
  mount(ctx) {
    const { body, title } = ctx;
    title('Terminal');
    let cwd = null;
    let home = '';
    const history = [];
    let historyAt = -1;
    let disposed = false;

    body.innerHTML = `
      <div class="term" tabindex="-1">
        <div class="term-bar">
          <span class="chip">Built-in commands · not a system shell</span>
          <span class="grow"></span>
          <button class="btn small ghost" id="tm-clear">${icon('trash')}Clear</button>
        </div>
        <div class="term-out" id="tm-out" aria-live="polite"></div>
        <form class="term-line" id="tm-form" autocomplete="off">
          <span class="term-prompt" id="tm-prompt"></span>
          <input id="tm-input" spellcheck="false" aria-label="Command" ${backend.online ? '' : 'disabled'} />
        </form>
      </div>`;
    const out = body.querySelector('#tm-out');
    const input = body.querySelector('#tm-input');
    const promptEl = body.querySelector('#tm-prompt');

    const shortCwd = () => (cwd && home && cwd.startsWith(home) ? `~${cwd.slice(home.length)}` : cwd || '~');

    function print(lines, cls = '') {
      for (const line of lines) {
        const div = document.createElement('div');
        div.className = `term-row ${cls}`;
        div.textContent = line;
        out.appendChild(div);
      }
      out.scrollTop = out.scrollHeight;
    }

    function prompt() {
      promptEl.textContent = `banana:${shortCwd()}$`;
    }

    async function init() {
      await checkBackend();
      if (disposed) return;
      if (!backend.online) {
        out.innerHTML = `<div class="notice err">The Terminal needs the Banana OS backend. Start it with <code>npm start</code> in banana-os/.</div>`;
        input.disabled = true;
        promptEl.textContent = 'offline$';
        return;
      }
      input.disabled = false;
      const roots = await api.get('/api/fs/roots');
      home = roots.roots[0]?.path || '';
      cwd = home;
      prompt();
      print(['Banana Terminal. Type "help" to see the built-in commands.',
        'This terminal runs a fixed command set inside your file roots. It cannot start programs.']);
      input.focus();
    }

    async function run(line) {
      const trimmed = line.trim();
      if (!trimmed) return;
      history.push(trimmed);
      historyAt = history.length;
      print([`banana:${shortCwd()}$ ${trimmed}`], 'cmd');
      try {
        const res = await api.post('/api/terminal', { line: trimmed, cwd });
        if (res.clear) out.innerHTML = '';
        if (res.cwd) cwd = res.cwd;
        prompt();
        print(res.lines || [], res.error ? 'err' : '');
      } catch (err) {
        print([err.message], 'err');
      }
    }

    body.querySelector('#tm-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const line = input.value;
      input.value = '';
      run(line);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' && history.length) {
        e.preventDefault();
        historyAt = Math.max(0, historyAt - 1);
        input.value = history[historyAt] || '';
      } else if (e.key === 'ArrowDown' && history.length) {
        e.preventDefault();
        historyAt = Math.min(history.length, historyAt + 1);
        input.value = history[historyAt] || '';
      }
    });
    body.querySelector('#tm-clear').onclick = () => {
      out.innerHTML = '';
      input.focus();
    };
    body.addEventListener('pointerdown', () => input.focus());

    init();
    return {
      destroy() {
        disposed = true;
      },
    };
  },
};
