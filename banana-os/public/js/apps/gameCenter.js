// Game Center: library of built-in and personal games, a details view per game
// (install and run state, favourites, recently played, per-game settings,
// controls and compatibility notes), editing and removing personal entries,
// and a live CPU / GPU / RAM strip from the real backend.
//
// Honesty rules for this file:
//  - Per-game settings are saved but are not applied yet (no engine layer), and
//    each setting is labelled "Not available" so nothing looks wired up.
//  - An EXE entry is checked on disk through the backend. Running it is not
//    possible in this build (Wine/Proton arrives in Stage 5).
//  - No hardware or compatibility data is invented. When nothing is known the
//    panel says so.
import { icon } from '../shell/icons.js';
import { ARCADE_GAMES } from '../games/catalog.js';
import * as Lib from '../games/library.js';
import { api, status as backend } from '../core/api.js';
import { bus } from '../core/bus.js';
import { read, write } from '../core/store.js';
import { escapeHtml, bytes, percent, celsius, date } from '../core/format.js';
import { confirm } from '../shell/dialog.js';
import { notify } from '../core/notify.js';
import { showContextMenu } from '../shell/contextMenu.js';

const TABS = [['library', 'Library'], ['recent', 'Recently played'], ['steam', 'Steam'], ['saves', 'Save Games'], ['add', 'Add game']];
const FILTERS = [['all', 'All games'], ['installed', 'Installed'], ['favorites', 'Favorites'], ['web', 'Web'], ['runtime', 'Needs runtime']];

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
    let filter = 'all';
    let view = null;          // { key, mode: 'details' | 'edit' } or null
    let timer = null;
    let sys = null;
    const fileState = {};     // exe key -> 'found' | 'missing' | 'outside' | 'offline'

    const customGames = () => read('games.custom', []);
    const saveCustom = (list) => write('games.custom', list);
    const recent = () => read('games.recent', []);
    const favorites = () => read('games.favorites', []);
    const lastPlayed = () => read('games.lastPlayed', {});
    const allSettings = () => read('games.settings', {});
    const allControls = () => read('games.controls', {});

    /** Every game in the library, with install and run state. */
    function allGames() {
      const builtins = ARCADE_GAMES.map((g) => ({
        key: `arcade:${g.id}`, title: g.name, category: g.category === 'Puzzle' ? 'Puzzles' : g.category === 'Cards' ? 'Cards' : g.category,
        tone: g.tone, icon: g.icon, kind: 'arcade', desc: g.desc, note: '', cover: null, controls: g.controls,
        installed: true, installLabel: 'Installed · built in', installCls: 'ok',
        runLabel: 'Ready to play', runCls: 'ok', builtin: true,
        launch: () => bus.emit('app:launch', { id: 'arcade', params: { game: g.id, mode: g.modes[0].id } }),
      }));
      const custom = customGames().map((g) => {
        const base = { key: `custom:${g.id}`, title: g.title, category: g.category || 'Other', tone: g.kind === 'exe' ? 'gold' : 'graphite', icon: g.kind === 'exe' ? 'trophy' : 'link', kind: g.kind, desc: g.target, note: g.note || '', cover: g.cover || null, controls: null, builtin: false, target: g.target, addedAt: g.addedAt };
        if (g.kind === 'web') {
          return { ...base, installed: true, installLabel: 'Added · no install needed', installCls: 'ok', runLabel: 'Opens in a window', runCls: 'neon', launch: () => openWeb(g) };
        }
        const st = fileState[base.key];
        const found = st === 'found';
        const installLabel = st === 'found' ? 'File found on disk'
          : st === 'missing' ? 'File not found on disk'
          : st === 'outside' ? 'Outside the folders Banana OS can read'
          : st === 'offline' ? 'Not checked · backend offline' : 'Checking file…';
        const installCls = found ? 'ok' : st === 'missing' || st === 'outside' ? 'warn' : 'off';
        return { ...base, installed: found, installLabel, installCls, runLabel: 'Cannot run yet · Wine/Proton not in this build', runCls: 'warn', launch: null };
      });
      return [...builtins, ...custom];
    }

    const findGame = (key) => allGames().find((g) => g.key === key);

    function openWeb(g) {
      const frameApp = {
        id: `web:${g.id}`, name: g.title, icon: 'link', tone: 'graphite', size: { w: 960, h: 600 }, singleton: true,
        mount({ body: b }) {
          b.innerHTML = `<iframe src="${escapeHtml(g.target)}" title="${escapeHtml(g.title)}" style="width:100%;height:100%;border:0;background:#000" allow="fullscreen; gamepad; autoplay" referrerpolicy="no-referrer"></iframe>`;
          return {};
        },
      };
      wm.open(frameApp, { title: g.title });
    }

    function markPlayed(key) {
      write('games.recent', Lib.pushRecent(recent(), key));
      write('games.lastPlayed', { ...lastPlayed(), [key]: new Date().toISOString() });
    }

    function launch(game) {
      if (!game.launch) return;
      markPlayed(game.key);
      game.launch();
    }

    function toggleFavorite(key) {
      const cur = favorites();
      write('games.favorites', cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]);
    }

    function removeCustom(game) {
      const id = game.key.slice('custom:'.length);
      saveCustom(customGames().filter((x) => x.id !== id));
      write('games.favorites', favorites().filter((k) => k !== game.key));
      write('games.recent', recent().filter((k) => k !== game.key));
      const { [game.key]: _removed, ...rest } = lastPlayed();
      write('games.lastPlayed', rest);
      const { [game.key]: _s, ...settingsRest } = allSettings();
      write('games.settings', settingsRest);
      if (view && view.key === game.key) view = null;
    }

    async function confirmRemove(game) {
      return confirm({ title: `Remove ${game.title}?`, message: 'Only the library entry is removed. Nothing on disk is deleted.', confirmLabel: 'Remove', danger: true });
    }

    function card(g) {
      const fav = favorites().includes(g.key);
      const cover = g.cover ? `<img src="${escapeHtml(g.cover)}" alt="" style="width:100%;height:100%;object-fit:cover;position:absolute;inset:0" />` : '';
      return `
        <article class="card hoverable game-card" data-card="${escapeHtml(g.key)}">
          <button class="cover tone-${g.tone}" data-details="${escapeHtml(g.key)}" aria-label="Details: ${escapeHtml(g.title)}" style="width:100%;border:0;cursor:pointer">${cover}${icon(g.icon, 'icon')}<span class="cover-label">${escapeHtml(g.category)}</span></button>
          <button class="fav-toggle ${fav ? 'on' : ''}" data-fav="${escapeHtml(g.key)}" aria-pressed="${fav}" aria-label="${fav ? 'Remove from favorites' : 'Add to favorites'}" title="${fav ? 'Remove from favorites' : 'Add to favorites'}">${icon('star')}</button>
          <h4>${escapeHtml(g.title)}</h4>
          <p>${escapeHtml(g.desc)}</p>
          <div class="foot">
            <span class="chip ${g.runCls}">${escapeHtml(g.runLabel.split(' · ')[0])}</span>
            <span class="grow"></span>
            <button class="btn small ${g.launch ? 'primary' : ''}" data-play="${escapeHtml(g.key)}" ${g.launch ? '' : 'disabled title="Cannot run in this build"'}>${icon('play')}Play</button>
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
      return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:16px">
        ${line('CPU', percent(sys.cpu.usage, 0), sys.cpu.usage)}
        ${line('RAM', `${bytes(sys.memory.used)} / ${bytes(sys.memory.total)}`, memPct)}
        ${line('GPU', sys.gpu ? `${percent(sys.gpu.usage)} · ${celsius(sys.gpu.temperature)}` : 'N/A', sys.gpu?.usage)}
      </div>`;
    }

    function renderLibrary() {
      const all = allGames();
      const games = Lib.filterGames(all, { query, filter, favorites: favorites() });
      const byKey = (k) => all.find((g) => g.key === k);
      const rec = recent().map(byKey).filter(Boolean).slice(0, 4);
      const favs = query || filter !== 'all' ? [] : favorites().map(byKey).filter(Boolean);
      const cats = [...new Set(games.map((g) => g.category))];
      const showSections = !query && filter === 'all';
      return `
        ${renderHardware()}
        ${favs.length ? `<div class="h2">Favorites</div><div class="grid-cards" style="margin-bottom:18px">${favs.map(card).join('')}</div>` : ''}
        ${showSections && rec.length ? `<div class="h2">Recently played</div><div class="grid-cards" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr));margin-bottom:18px">${rec.map(card).join('')}</div>` : ''}
        ${cats.length ? cats.map((c) => `<div class="h2">${escapeHtml(c)}</div><div class="grid-cards" style="margin-bottom:18px">${games.filter((g) => g.category === c).map(card).join('')}</div>`).join('') : `<div class="empty">${icon('search')}<span>No games match this search or filter.</span></div>`}`;
    }

    function renderRecent() {
      const all = allGames();
      const list = recent().map((k) => all.find((g) => g.key === k)).filter(Boolean);
      if (!list.length) return '<div class="empty">' + icon('gamepad') + '<span>Games you launch appear here.</span></div>';
      return `<div class="grid-cards">${list.map(card).join('')}</div>`;
    }

    function renderDetails(g) {
      const fav = favorites().includes(g.key);
      const played = lastPlayed()[g.key];
      const settings = Lib.sanitizeSettings(allSettings()[g.key]);
      const savedControls = allControls()[g.key] || '';
      const controlsBlock = g.builtin
        ? `<div class="kv"><span>Keyboard and gamepad</span><b>${escapeHtml(g.controls)}</b></div>`
        : `<div class="kv"><span>Controls</span><b>Not defined by Banana OS. Notes you add are saved for this game only.</b></div>
           <form id="gc-controls" class="stack" style="margin-top:8px"><textarea class="field" name="controls" rows="2" maxlength="200" placeholder="Example: arrows to move, Space to jump">${escapeHtml(savedControls)}</textarea><div><button class="btn small" type="submit">Save notes</button></div></form>`;
      const compat = g.kind === 'arcade'
        ? 'Built into Banana OS and runs in the browser. Checked in headless Chromium during development. No hardware requirements are published for it.'
        : g.kind === 'web'
          ? 'Runs as a web page inside a window. Some sites refuse to load inside a frame. No hardware requirements are known.'
          : 'Windows program. It needs the Wine/Proton compatibility layer (Stage 5). No compatibility data is available, so none is shown.';
      const settingRows = Lib.SETTING_DEFS.map((d) => `
        <div class="kv" style="align-items:center">
          <span>${escapeHtml(d.label)} <span class="chip off" style="margin-left:6px">Not available</span></span>
          <select class="field" data-setting="${d.key}" style="height:30px;min-width:150px">${d.options.map((o) => `<option ${o === settings[d.key] ? 'selected' : ''}>${escapeHtml(o)}</option>`).join('')}</select>
        </div>`).join('');
      const actions = `
        ${g.launch ? `<button class="btn primary" data-play="${escapeHtml(g.key)}">${icon('play')}Play</button>` : `<button class="btn" disabled title="Cannot run in this build">${icon('play')}Play</button>`}
        <button class="btn" data-fav="${escapeHtml(g.key)}" aria-pressed="${fav}">${icon('star')}${fav ? 'Remove from favorites' : 'Add to favorites'}</button>
        ${g.builtin ? '' : `<button class="btn" id="gc-edit">${icon('pencil')}Edit</button><label class="btn" style="cursor:pointer">${icon('image')}Choose cover<input type="file" id="gc-cover" accept="image/png,image/jpeg,image/webp,image/gif" hidden /></label><button class="btn danger" id="gc-remove">${icon('trash')}Remove from library</button>`}`;
      return `
        <div class="app-content" style="padding:16px;display:flex;flex-direction:column;gap:14px">
          <div><button class="btn small" id="gc-back">${icon('left')}Library</button></div>
          <div class="gc-hero">
            <div class="gc-cover tone-${g.tone}">${g.cover ? `<img src="${escapeHtml(g.cover)}" alt="" />` : icon(g.icon, 'icon xl')}</div>
            <div style="min-width:0;flex:1">
              <div class="h1" style="margin-bottom:6px">${escapeHtml(g.title)}</div>
              <div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:10px">
                <span class="chip">${escapeHtml(g.category)}</span>
                <span class="chip ${g.installCls}">${escapeHtml(g.installLabel)}</span>
                <span class="chip ${g.runCls}">${escapeHtml(g.runLabel)}</span>
              </div>
              <p class="muted" style="line-height:1.5">${escapeHtml(g.note || g.desc)}</p>
              <div class="row" style="flex-wrap:wrap;gap:8px;margin-top:12px">${actions}</div>
            </div>
          </div>
          <div class="gc-grid">
            <section class="card"><div class="h2">Details</div>
              <div class="kv"><span>Type</span><b>${g.builtin ? 'Built in' : g.kind === 'web' ? 'Web game' : 'Windows program (.exe)'}</b></div>
              ${g.target ? `<div class="kv"><span>${g.kind === 'web' ? 'Address' : 'File'}</span><b style="word-break:break-all">${escapeHtml(g.target)}</b></div>` : ''}
              <div class="kv"><span>Favorite</span><b>${fav ? 'Yes' : 'No'}</b></div>
              <div class="kv"><span>Last played</span><b>${played ? escapeHtml(date(played)) : 'Never'}</b></div>
              ${g.addedAt ? `<div class="kv"><span>Added</span><b>${escapeHtml(date(g.addedAt))}</b></div>` : ''}
            </section>
            <section class="card"><div class="h2">Compatibility</div><p class="muted" style="line-height:1.5;font-size:13px">${escapeHtml(compat)}</p></section>
          </div>
          <section class="card"><div class="h2">Controls</div>${controlsBlock}</section>
          <section class="card">
            <div class="h2">Game settings</div>
            <p class="muted" style="font-size:12px;line-height:1.5;margin-bottom:10px">These values are saved for this game only. Banana OS does not apply them yet: there is no game engine or Windows compatibility layer in this build, so every setting is marked "Not available".</p>
            <form id="gc-settings" class="stack">${settingRows}
              <div class="row" style="gap:8px"><button class="btn primary small" type="submit">Save settings</button><button class="btn small" type="button" id="gc-reset">Reset to defaults</button></div>
            </form>
          </section>
        </div>`;
    }

    function renderEdit(g) {
      const raw = customGames().find((x) => `custom:${x.id}` === g.key);
      return `
        <div class="app-content" style="padding:16px">
          <div style="margin-bottom:12px"><button class="btn small" id="gc-back">${icon('left')}Back to details</button></div>
          <div class="card" style="max-width:640px">
            <div class="h2">Edit game</div>
            <form id="gc-edit-form" class="stack">
              <label class="muted" style="font-size:12px">Title<input class="field" name="title" value="${escapeHtml(raw.title)}" required maxlength="60" /></label>
              <label class="muted" style="font-size:12px">${raw.kind === 'web' ? 'Address (https://)' : 'File path (.exe)'}<input class="field" name="target" value="${escapeHtml(raw.target)}" required maxlength="400" /></label>
              <label class="muted" style="font-size:12px">Category<select class="field" name="category">${Lib.CATEGORIES.map((c) => `<option ${c === raw.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
              <label class="muted" style="font-size:12px">Description<textarea class="field" name="note" rows="3" maxlength="300">${escapeHtml(raw.note || '')}</textarea></label>
              <div class="row" style="gap:8px"><button class="btn primary" type="submit">Save changes</button><button class="btn" type="button" id="gc-cancel">Cancel</button></div>
            </form>
          </div>
        </div>`;
    }

    function render() {
      body.innerHTML = `
        <div class="app" style="flex-direction:column">
          <div class="app-toolbar">
            <div class="tabs" id="gc-tabs">${TABS.map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
            <div class="grow"></div>
            ${tab === 'library' && !view ? `<select class="field" id="gc-filter" aria-label="Filter" style="height:34px">${FILTERS.map(([k, l]) => `<option value="${k}" ${k === filter ? 'selected' : ''}>${l}</option>`).join('')}</select>
            <div class="field" style="display:flex;align-items:center;gap:6px;width:220px;height:34px">${icon('search', 'icon')}<input id="gc-q" value="${escapeHtml(query)}" placeholder="Search games" style="border:0;background:none;outline:none;flex:1;min-width:0" /></div>` : ''}
          </div>
          <div class="app-content" id="gc-content"></div>
        </div>`;
      body.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
        tab = b.dataset.tab;
        view = null;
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
      const f = body.querySelector('#gc-filter');
      if (f) f.addEventListener('change', () => { filter = f.value; renderContent(); });
      renderContent();
    }

    function renderContent() {
      const el = body.querySelector('#gc-content');
      if (!el) return;
      if (view) {
        const g = findGame(view.key);
        if (!g) { view = null; return renderContent(); }
        el.innerHTML = view.mode === 'edit' && !g.builtin ? renderEdit(g) : renderDetails(g);
        bindDetails(el, g);
        return;
      }
      if (tab === 'library') el.innerHTML = renderLibrary();
      if (tab === 'recent') el.innerHTML = renderRecent();
      if (tab === 'steam') el.innerHTML = renderSteam();
      if (tab === 'saves') el.innerHTML = renderSaves();
      if (tab === 'add') { el.innerHTML = renderAdd(); bindAdd(el); }
      bindCards(el);
    }

    function bindCards(el) {
      el.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', (e) => {
        e.stopPropagation();
        const game = findGame(b.dataset.play);
        if (game) launch(game);
      }));
      el.querySelectorAll('[data-fav]').forEach((b) => b.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFavorite(b.dataset.fav);
        renderContent();
      }));
      el.querySelectorAll('[data-details]').forEach((b) => b.addEventListener('click', () => {
        view = { key: b.dataset.details, mode: 'details' };
        renderContent();
      }));
      el.querySelectorAll('[data-card^="custom:"]').forEach((c) => c.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const game = findGame(c.dataset.card);
        if (!game || game.builtin) return;
        showContextMenu(e.clientX, e.clientY, [
          { label: 'Details', icon: 'info', action: () => { view = { key: game.key, mode: 'details' }; renderContent(); } },
          { label: 'Remove from library', icon: 'trash', danger: true, action: async () => {
            if (!(await confirmRemove(game))) return;
            removeCustom(game);
            renderContent();
          } },
        ]);
      }));
    }

    function bindDetails(el, g) {
      el.querySelector('#gc-back')?.addEventListener('click', () => { view = view?.mode === 'edit' ? { key: g.key, mode: 'details' } : null; renderContent(); });
      el.querySelector('#gc-edit')?.addEventListener('click', () => { view = { key: g.key, mode: 'edit' }; renderContent(); });
      el.querySelector('#gc-cancel')?.addEventListener('click', () => { view = { key: g.key, mode: 'details' }; renderContent(); });
      el.querySelector('#gc-remove')?.addEventListener('click', async () => {
        if (!(await confirmRemove(g))) return;
        removeCustom(g);
        view = null;
        renderContent();
      });
      el.querySelector('#gc-cover')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        const check = Lib.checkCover(file);
        if (!check.ok) return notify({ title: 'Cover not changed', body: check.error, tone: 'gold', icon: 'image' });
        const url = await readAsDataUrl(file);
        const id = g.key.slice('custom:'.length);
        saveCustom(customGames().map((x) => (x.id === id ? { ...x, cover: url } : x)));
        notify({ title: 'Cover saved', body: g.title, icon: 'image' });
        renderContent();
      });
      el.querySelector('#gc-edit-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const check = Lib.validateEntry({ title: fd.get('title'), kind: g.kind, target: fd.get('target'), category: fd.get('category'), note: fd.get('note') });
        if (!check.ok) return notify({ title: 'Check the details', body: check.errors.join(' '), tone: 'gold', icon: 'info' });
        const id = g.key.slice('custom:'.length);
        saveCustom(customGames().map((x) => (x.id === id ? { ...x, ...check.value, kind: g.kind } : x)));
        view = { key: g.key, mode: 'details' };
        notify({ title: 'Game updated', body: check.value.title, icon: 'gamepad' });
        renderContent();
      });
      el.querySelector('#gc-controls')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = String(new FormData(e.target).get('controls') || '').trim().slice(0, 200);
        write('games.controls', { ...allControls(), [g.key]: text });
        notify({ title: 'Notes saved', body: g.title, icon: 'gamepad' });
        renderContent();
      });
      el.querySelector('#gc-settings')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const picked = {};
        e.target.querySelectorAll('[data-setting]').forEach((s) => { picked[s.dataset.setting] = s.value; });
        write('games.settings', { ...allSettings(), [g.key]: Lib.sanitizeSettings(picked) });
        notify({ title: 'Settings saved', body: `${g.title}: saved for this game (not applied yet)`, icon: 'gamepad' });
        renderContent();
      });
      el.querySelector('#gc-reset')?.addEventListener('click', () => {
        const { [g.key]: _d, ...rest } = allSettings();
        write('games.settings', rest);
        renderContent();
      });
      el.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', () => launch(g)));
      el.querySelectorAll('[data-fav]').forEach((b) => b.addEventListener('click', () => { toggleFavorite(g.key); renderContent(); }));
    }

    function renderSteam() {
      return `
        <div class="card" style="max-width:640px">
          <div class="row" style="margin-bottom:8px">${icon('gamepad', 'icon lg')}<div class="h2" style="margin:0">Steam</div><span class="chip warn" style="margin-left:auto">Not connected</span></div>
          <p class="muted" style="line-height:1.6;font-size:13px;color:var(--text-2)">Steam library integration needs the Steam client running inside the Windows compatibility layer (Wine/Proton). That layer is planned for Stage 5. Until then Banana OS does not read or list Steam games.</p>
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
          <p class="muted" style="font-size:12px;margin-bottom:12px;line-height:1.5">Add a web game by URL (it opens in its own window; some sites block embedding), or register a Windows .exe path. Adding a game only creates a library entry. Registered .exe files are checked on disk, but they cannot start until the Wine/Proton layer exists.</p>
          <form id="gc-add" class="stack">
            <input class="field" name="title" placeholder="Title" required maxlength="60" />
            <select class="field" name="kind"><option value="web">Web game (https URL)</option><option value="exe">Windows EXE (file path)</option></select>
            <input class="field" name="target" placeholder="https://… or /home/you/Games/game.exe" required maxlength="400" />
            <select class="field" name="category"><option>Web</option><option>Windows</option><option>Other</option></select>
            <textarea class="field" name="note" rows="2" maxlength="300" placeholder="Description (optional)"></textarea>
            <div><button class="btn primary" type="submit">${icon('plus')}Add to library</button></div>
          </form>
        </div>`;
    }

    function bindAdd(el) {
      el.querySelector('#gc-add').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const check = Lib.validateEntry({ title: fd.get('title'), kind: fd.get('kind'), target: fd.get('target'), category: fd.get('category'), note: fd.get('note') });
        if (!check.ok) return notify({ title: 'Check the details', body: check.errors.join(' '), tone: 'gold', icon: 'info' });
        saveCustom([...customGames(), { id: `g_${Date.now().toString(36)}`, ...check.value, addedAt: new Date().toISOString() }]);
        notify({ title: 'Game added', body: check.value.title, icon: 'gamepad' });
        tab = 'library';
        render();
      });
    }

    function readAsDataUrl(file) {
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(r.error);
        r.readAsDataURL(file);
      });
    }

    /** Checks each Windows entry on disk through the backend (only when online). */
    async function checkFiles() {
      const exes = customGames().filter((g) => g.kind === 'exe');
      for (const g of exes) {
        const key = `custom:${g.id}`;
        if (!backend.online) { fileState[key] = 'offline'; continue; }
        try {
          await api.get(`/api/fs/stat?path=${encodeURIComponent(g.target)}`);
          fileState[key] = 'found';
        } catch (err) {
          fileState[key] = err.status === 404 ? 'missing' : 'outside';
        }
      }
    }

    async function refreshSystem() {
      if (!backend.online) {
        sys = null;
        for (const k of Object.keys(fileState)) fileState[k] = 'offline';
      } else {
        try { sys = await api.get('/api/system'); } catch { sys = null; }
        await checkFiles();
      }
      if (body.isConnected && tab === 'library' && !view && !body.querySelector('#gc-q:focus')) renderContent();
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
