// Banana Arcade: built-in playable games. Each game runs inside the window and
// receives keyboard input while focused and gamepad input from the shared bus.
import { icon } from '../shell/icons.js';
import { ARCADE_GAMES, arcadeGame } from '../games/catalog.js';
import { bus } from '../core/bus.js';
import { escapeHtml } from '../core/format.js';
import { read, write } from '../core/store.js';

export const app = {
  id: 'arcade',
  name: 'Banana Arcade',
  icon: 'joystick',
  tone: 'purple',
  size: { w: 980, h: 660 },
  mount(ctx) {
    const { body, title } = ctx;
    let instance = null;
    let unsubPad = null;
    let current = null;

    const recordPlayed = (id) => {
      const recent = read('arcade.recent', []).filter((x) => x !== id);
      write('arcade.recent', [id, ...recent].slice(0, 8));
    };

    function stopGame() {
      try {
        instance?.destroy?.();
      } catch (err) {
        console.error(err);
      }
      instance = null;
      unsubPad?.();
      unsubPad = null;
    }

    function showLibrary() {
      stopGame();
      current = null;
      title(app.name);
      body.innerHTML = `
        <div class="app-content" style="padding:18px">
          <div class="hero" style="margin-bottom:16px">
            <div class="h1">Banana Arcade</div>
            <div class="muted" style="font-size:13px;color:var(--text-2)">Classic games, ready to play. Keyboard, mouse or gamepad. Two-player modes share one screen.</div>
          </div>
          <div class="grid-cards">
            ${ARCADE_GAMES.map((g) => `
              <article class="card hoverable game-card">
                <div class="cover tone-${g.tone}" style="height:110px">${icon(g.icon, 'icon')}<span class="cover-label">${escapeHtml(g.category)}</span></div>
                <h4>${escapeHtml(g.name)}</h4>
                <p>${escapeHtml(g.desc)}</p>
                <div class="foot">
                  ${g.modes.map((m) => `<button class="btn small ${m === g.modes[0] ? 'primary' : ''}" data-play="${g.id}" data-mode="${m.id}">${icon('play')}${escapeHtml(m.label)}</button>`).join('')}
                </div>
                <div class="muted" style="margin-top:8px;font-size:11px">${escapeHtml(g.controls)}</div>
              </article>`).join('')}
          </div>
          <div class="notice" style="margin-top:16px">Coming to Banana Arcade: <b>Chess</b> and <b>Solitaire</b>. They are not included in this build.</div>
        </div>`;
      body.querySelectorAll('[data-play]').forEach((b) =>
        b.addEventListener('click', () => play(b.dataset.play, b.dataset.mode)),
      );
    }

    function play(id, mode) {
      const game = arcadeGame(id);
      if (!game) return;
      stopGame();
      current = id;
      recordPlayed(id);
      const modeLabel = game.modes.find((m) => m.id === mode)?.label || game.modes[0].label;
      title(`${game.name} · ${modeLabel}`);
      body.innerHTML = `
        <div style="display:flex;flex-direction:column;height:100%">
          <div class="app-toolbar">
            <button class="btn small" id="ar-back">${icon('left')}Arcade</button>
            <div class="grow"><b>${escapeHtml(game.name)}</b> <span class="muted">· ${escapeHtml(modeLabel)}</span></div>
            <span class="chip">${escapeHtml(game.controls)}</span>
          </div>
          <div class="app-content" id="ar-stage" style="flex:1;padding:0;overflow:auto"></div>
        </div>`;
      body.querySelector('#ar-back').onclick = showLibrary;
      instance = game.mount(body.querySelector('#ar-stage'), mode);
      unsubPad = bus.on('pad', (ev) => {
        if (!body.closest('.win.focused')) return;
        instance?.onPad?.(ev.type === 'dir' ? { type: 'dir', dir: ev.dir } : { type: 'button', button: ev.button });
      });
    }

    ctx.params?.game ? play(ctx.params.game, ctx.params.mode) : showLibrary();

    return {
      destroy() {
        stopGame();
        current = null;
      },
      get current() {
        return current;
      },
    };
  },
};

export { ARCADE_GAMES };
