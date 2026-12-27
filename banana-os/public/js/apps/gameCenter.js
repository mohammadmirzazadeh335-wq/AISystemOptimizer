// Game Center: library of installed games, recently played, custom entries
// (web games open in a window; Windows EXE entries are saved but cannot run
// until the Wine/Proton runtime exists), Steam and Save Games status, and a
// live CPU / GPU / RAM strip from the real backend.
import { icon } from '../shell/icons.js';
import { ARCADE_GAMES } from '../games/catalog.js';
import { api, status as backend } from '../core/api.js';
import { bus } from '../core/bus.js';
import { read, write } from '../core/store.js';
import { escapeHtml, bytes, percent, celsius } from '../core/format.js';
import { confirm } from '../shell/dialog.js';
import { notify } from '../core/notify.js';
import { showContextMenu } from '../shell/contextMenu.js';

export const app = {
  id: 'games',
  name: 'Game Center',
  icon: 'gamepad',
  tone: 'purple',
  size: { w: 1040, h: 680 },
  singleton: true,
  mount(ctx) {
    const { body, title, wm } = ctx;
    let tab = 'library';
    let query = '';
    let timer = null;
    let sys = null;

    const customGames = () => read('games.custom', []);
    const saveCustom = (list) => write('games.custom', list);
    const recent = () => read('games.recent', []);

    /** Every game shown in the library, with its launch information. */
    function allGames() {
      const builtins = ARCADE_GAMES.map((g) => ({
        key: `arcade:${g.id}`,
        title: g.name,
        category: g.category === 'Puzzle' ? 'Puzzles' : 'Classics',
        tone: g.tone,
        icon: g.icon,
        kind: 'arcade',
        status: { label: 'Native · playable', cls: 'ok' },
        desc: g.desc,
        launch: () => bus.emit('app:launch', { id: 'arcade', params: { game: g.id, mode: g.modes[0].id } }),
      }));
      const custom = customGames().map((g) => {
        if (g.kind === 'web') {
          return {
            key: `custom:${g.id}`, title: g.title, category: g.category || 'Web', tone: 'graphite', icon: 'link', kind: 'web',
            status: { label: 'Web · opens in a window', cls: 'neon' },
            desc: g.target,
            launch: () => openWeb(g),
            remove: () => saveCustom(customGames().filter((x) => x.id !== g.id)),
          };
        }
        return {
          key: `custom:${g.id}`, title: g.title, category: g.category || 'Windows', tone: 'gold', icon: 'trophy', kind: 'exe',
          status: { label: 'Needs Wine/Proton (Stage 5)', cls: 'warn' },
          desc: g.target,
          launch: null,
          remove: () => saveCustom(customGames().filter((x) => x.id !== g.id)),
        };
      });
      return [...builtins, ...custom];
    }

    function openWeb(g) {
      const url = g.target;
      const frameApp = {
        id: `web:${g.id}`, name: g.title, icon: 'link', tone: 'graphite', size: { w: 960, h: 600 }, singleton: true,
        mount({ body: b }) {
          b.innerHTML = `<iframe src="${escapeHtml(url)}" title="${escapeHtml(g.title)}" style="width:100%;height:100%;border:0;background:#000" allow="fullscreen; gamepad; autoplay" referrerpolicy="no-referrer"></iframe>`;
          return {};
        },
      };
      wm.open(frameApp, { title: g.title });
    }

    function recordRecent(key) {
      write('games.recent', [key, ...read('games.recent', []).filter((k) => k !== key)].slice(0, 10));
    }

    function launch(game) {
      if (!game.launch) return;
      recordRecent(game.key);
      game.launch();
    }

    const favorites = () => read('games.favorites', []);
    function toggleFavorite(key) {
      const cur = favorites();
      write('games.favorites', cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]);
      renderContent();
    }

    function card(g) {
      const fav = favorites().includes(g.key);
      return `
        <article class="card hoverable game-card">
          <div class="cover tone-${g.tone}">${icon(g.icon, 'icon')}<span class="cover-label">${escapeHtml(g.category)}</span>
            <button class="fav-toggle ${fav ? 'on' : ''}" data-fav="${escapeHtml(g.key)}" aria-pressed="${fav}" aria-label="${fav ? 'Remove from favorites' : 'Add to favorites'}" title="${fav ? 'Remove from favorites' : 'Add to favorites'}">${icon('star')}</button></div>
          <h4>${escapeHtml(g.title)}</h4>
          <p>${escapeHtml(g.desc)}</p>
          <div class="foot">
            <span class="chip ${g.status.cls}">${escapeHtml(g.status.label)}</span>
            <span class="grow"></span>
            <button class="btn small ${g.launch ? 'primary' : ''}" data-play="${g.key}" ${g.launch ? '' : 'disabled title="Requires the Wine/Proton runtime, which is not in this build"'}>${icon('play')}Play</button>
          </div>
        </article>`;
    }

    function renderHardware() {
      const line = (label, value, pct) => `
        <div class="metric" style="padding:10px 12px">
          <div class="lbl">${label}</div>
          <div class="val" style="font-size:18px;margin:2px 0 6px">${value}</div>
          <div class="bar"><i style="width:${Math.min(100, Math.max(0, pct ?? 0))}%"></i></div>
        </div>`;
      if (!backend.online || !sys) {
        return `<div class="notice" style="margin-bottom:14px">Live CPU, GPU and RAM need the Banana OS backend. ${backend.online ? 'Waiting for data…' : 'It is not connected.'}</div>`;
      }
      const memPct = sys.memory.total ? (sys.memory.used / sys.memory.total) * 100 : 0;
      return `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px">
        ${line('CPU', percent(sys.cpu.usage, 0), sys.cpu.usage)}
        ${line('RAM', `${bytes(sys.memory.used)} / ${bytes(sys.memory.total)}`, memPct)}
        ${line('GPU', sys.gpu ? `${percent(sys.gpu.usage)} · ${celsius(sys.gpu.temperature)}` : 'N/A', sys.gpu?.usage)}
      </div>`;
    }

    function renderLibrary() {
      const q = query.trim().toLowerCase();
      const games = allGames().filter((g) => !q || g.title.toLowerCase().includes(q) || g.category.toLowerCase().includes(q));
      const cats = [...new Set(games.map((g) => g.category))];
      const rec = recent().map((k) => allGames().find((g) => g.key === k)).filter(Boolean).slice(0, 4);
      const favs = q ? [] : favorites().map((k) => allGames().find((g) => g.key === k)).filter(Boolean);
      return `
        ${renderHardware()}
        ${favs.length ? `<div class="h2">Favorites</div><div class="grid-cards" style="margin-bottom:18px">${favs.map(card).join('')}</div>` : ''}
        ${!q && rec.length ? `<div class="h2">Recently played</div><div class="grid-cards" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr));margin-bottom:18px">${rec.map(card).join('')}</div>` : ''}
        ${cats.length ? cats.map((c) => `<div class="h2">${escapeHtml(c)}</div><div class="grid-cards" style="margin-bottom:18px">${games.filter((g) => g.category === c).map(card).join('')}</div>`).join('') : '<div class="empty">' + icon('search') + '<span>No games match your search.</span></div>'}`;
    }

    function renderRecent() {
      const list = recent().map((k) => allGames().find((g) => g.key === k)).filter(Boolean);
      if (!list.length) return '<div class="empty">' + icon('gamepad') + '<span>Games you launch appear here.</span></div>';
      return `<div class="grid-cards">${list.map(card).join('')}</div>`;
    }

    function renderSteam() {
      return `
        <div class="card" style="max-width:640px">
          <div class="row" style="margin-bottom:8px">${icon('gamepad', 'icon lg')}<div class="h2" style="margin:0">Steam</div><span class="chip warn" style="margin-left:auto">Not connected</span></div>
          <p class="muted" style="line-height:1.6;font-size:13px;color:var(--text-2)">Steam library integration needs the Steam client running inside the Windows compatibility layer (Wine/Proton). That layer is planned for Stage 5. Until then Banana OS does not read or launch Steam games, so nothing is shown as installed here.</p>
        </div>`;
    }

    function renderSaves() {
      return `
        <div class="card" style="max-width:640px">
          <div class="row" style="margin-bottom:8px">${icon('save', 'icon lg')}<div class="h2" style="margin:0">Save Games</div><span class="chip off" style="margin-left:auto">Planned · Stage 5</span></div>
          <p class="muted" style="line-height:1.6;font-size:13px;color:var(--text-2)">Save backups need to know where each game writes its save files. That is only known for Windows and Android titles once their runtimes are installed, so save management is not available yet.</p>
        </div>`;
    }

    function renderAdd() {
      return `
        <div class="card" style="max-width:640px">
          <div class="h2">Add a game</div>
          <p class="muted" style="font-size:12px;margin-bottom:12px;line-height:1.5">Add a web game by URL (it opens in its own window; some sites block embedding), or register a Windows .exe. Registered .exe files are saved but will only start once the Wine/Proton runtime is installed.</p>
          <form id="gc-add" class="stack">
            <input class="field" name="title" placeholder="Title" required maxlength="60" />
            <select class="field" name="kind"><option value="web">Web game (https URL)</option><option value="exe">Windows EXE (file path)</option></select>
            <input class="field" name="target" placeholder="https://… or /home/you/Games/game.exe" required maxlength="400" />
            <select class="field" name="category"><option>Web</option><option>Windows</option><option>Other</option></select>
            <div><button class="btn primary" type="submit">${icon('plus')}Add to library</button></div>
          </form>
        </div>`;
    }

    function render() {
      const tabs = [['library', 'Library'], ['recent', 'Recently played'], ['steam', 'Steam'], ['saves', 'Save Games'], ['add', 'Add game']];
      body.innerHTML = `
        <div class="app" style="flex-direction:column">
          <div class="app-toolbar">
            <div class="tabs" id="gc-tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
            <div class="grow"></div>
            ${tab === 'library' ? `<div class="field" style="display:flex;align-items:center;gap:6px;width:220px;height:34px">${icon('search', 'icon')}<input id="gc-q" value="${escapeHtml(query)}" placeholder="Search games" style="border:0;background:none;outline:none;flex:1;min-width:0" /></div>` : ''}
          </div>
          <div class="app-content" id="gc-content"></div>
        </div>`;
      body.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
        tab = b.dataset.tab;
        render();
      }));
      const q = body.querySelector('#gc-q');
      if (q) {
        q.addEventListener('input', () => {
          query = q.value;
          const pos = q.selectionStart;
          renderContent();
          const again = body.querySelector('#gc-q');
          again.focus();
          again.setSelectionRange(pos, pos);
        });
      }
      renderContent();
    }

    function renderContent() {
      const el = body.querySelector('#gc-content');
      if (!el) return;
      if (tab === 'library') el.innerHTML = renderLibrary();
      if (tab === 'recent') el.innerHTML = renderRecent();
      if (tab === 'steam') el.innerHTML = renderSteam();
      if (tab === 'saves') el.innerHTML = renderSaves();
      if (tab === 'add') {
        el.innerHTML = renderAdd();
        el.querySelector('#gc-add').addEventListener('submit', (e) => {
          e.preventDefault();
          const f = new FormData(e.target);
          const kind = String(f.get('kind'));
          const target = String(f.get('target')).trim();
          if (kind === 'web' && !/^https?:\/\//i.test(target)) {
            return notify({ title: 'Invalid URL', body: 'Web games need an http:// or https:// address.', tone: 'gold', icon: 'link' });
          }
          if (kind === 'exe' && !/\.exe$/i.test(target)) {
            return notify({ title: 'Invalid file', body: 'Choose a Windows .exe file.', tone: 'gold', icon: 'trophy' });
          }
          saveCustom([...customGames(), { id: `g_${Date.now().toString(36)}`, title: String(f.get('title')).trim(), kind, target, category: String(f.get('category')), addedAt: new Date().toISOString() }]);
          notify({ title: 'Game added', body: String(f.get('title')), icon: 'gamepad' });
          tab = 'library';
          render();
        });
      }
      el.querySelectorAll('[data-play]').forEach((b) => {
        b.addEventListener('click', () => {
          const game = allGames().find((g) => g.key === b.dataset.play);
          if (game) launch(game);
        });
      });
      el.querySelectorAll('[data-fav]').forEach((b) => b.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFavorite(b.dataset.fav);
      }));
      // Right-click on a custom game: remove it.
      el.querySelectorAll('[data-play^="custom:"]').forEach((b) => {
        b.closest('.card')?.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          const game = allGames().find((g) => g.key === b.dataset.play);
          showContextMenu(e.clientX, e.clientY, [
            { label: 'Remove from library', icon: 'trash', danger: true, action: async () => {
              if (!(await confirmRemove(game))) return;
              game.remove();
              render();
            } },
          ]);
        });
      });
    }

    async function confirmRemove(game) {
      return confirm({ title: `Remove ${game.title}?`, message: 'Only the library entry is removed. Nothing on disk is deleted.', confirmLabel: 'Remove', danger: true });
    }

    async function refreshSystem() {
      if (!backend.online) {
        sys = null;
        return;
      }
      try {
        sys = await api.get('/api/system');
      } catch {
        sys = null;
      }
      if (tab === 'library' && body.isConnected) {
        const c = body.querySelector('#gc-content');
        if (c && !body.querySelector('#gc-q:focus')) renderContent();
      }
    }

    title('Game Center');
    render();
    refreshSystem();
    timer = setInterval(refreshSystem, 3000);

    return {
      destroy() {
        clearInterval(timer);
      },
    };
  },
};

