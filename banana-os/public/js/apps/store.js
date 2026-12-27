// Banana Store: install and remove the apps that ship with this build, and see
// the honest status of planned external software. Install/Uninstall changes the
// dock and desktop immediately. Planned items are not installable yet and say so.
import { icon } from '../shell/icons.js';
import { APPS, EXTERNAL_CATALOG, PROTECTED_APPS } from './registry.js';
import { getInstalled, install, uninstall } from './installed.js';
import { notify } from '../core/notify.js';
import { escapeHtml } from '../core/format.js';
import { bus } from '../core/bus.js';

const BUILTIN = {
  files: { category: 'Utilities', desc: 'Browse your home folder and mounted USB drives. Copy, move, rename and preview files.' },
  games: { category: 'Games', desc: 'Your game library: built-in arcade games, web games and Windows titles once the runtime is installed.' },
  arcade: { category: 'Games', desc: 'Playable classics: Snake, Pong, 2048, Tic Tac Toe, Minesweeper and Sudoku, with two-player and gamepad support.' },
  store: { category: 'Utilities', desc: 'This store. Install and remove the apps that ship with Banana OS.' },
  monitor: { category: 'Utilities', desc: 'Live CPU, RAM, GPU, temperatures, disk and network with performance modes.' },
  settings: { category: 'Utilities', desc: 'Appearance, display, sound, network, input devices, users, security and gaming options.' },
  calc: { category: 'Utilities', desc: 'Calculator with keyboard input and operator precedence.' },
  editor: { category: 'Development', desc: 'Plain-text editor for notes and code. Documents are kept in this browser.' },
  terminal: { category: 'Development', desc: 'Built-in command set (ls, cd, cat, df…) inside your file roots. Not a system shell: it cannot start programs.', compat: { label: 'Built-in commands · needs backend', cls: 'warn' } },
  media: { category: 'Multimedia', desc: 'Plays audio and video files from your folders. Formats depend on the codecs of your browser.', compat: { label: 'Browser codecs · needs backend', cls: 'warn' } },
  screenshot: { category: 'Utilities', desc: 'Captures a screen or window you choose in the browser sharing dialog and saves a PNG.', compat: { label: 'Needs screen-share permission', cls: 'warn' } },
  recorder: { category: 'Multimedia', desc: 'Records a screen or window you share, as WebM. You download the result.', compat: { label: 'Needs screen-share permission', cls: 'warn' } },
  chrome: { category: 'Browsers', desc: 'Starts Google Chrome or Chromium installed on this computer. Not bundled with Banana OS.', compat: { label: 'Needs Chrome or Chromium on the host', cls: 'warn' } },
};

const CATEGORIES = ['Games', 'Applications', 'Browsers', 'Multimedia', 'Development', 'Utilities', 'Android Apps'];

export const app = {
  id: 'store',
  name: 'Banana Store',
  icon: 'store',
  tone: 'gold',
  size: { w: 980, h: 640 },
  singleton: true,
  mount(ctx) {
    const { body, title } = ctx;
    let cat = 'All';
    let q = '';

    const items = () => {
      const installed = getInstalled();
      const builtin = Object.values(APPS).map((a) => ({
        kind: 'builtin',
        id: a.id,
        name: a.name,
        icon: a.icon,
        tone: a.tone,
        category: BUILTIN[a.id]?.category || 'Utilities',
        desc: BUILTIN[a.id]?.desc || '',
        version: '0.1.0',
        size: 'Included with Banana OS',
        compat: BUILTIN[a.id]?.compat || { label: 'Native · works now', cls: 'ok' },
        installed: installed.includes(a.id),
        protected: PROTECTED_APPS.includes(a.id),
      }));
      const external = EXTERNAL_CATALOG.map((e) => ({
        kind: 'external',
        id: e.id,
        name: e.name,
        icon: e.icon,
        tone: e.tone,
        category: e.category,
        desc: e.desc,
        version: '—',
        size: e.size,
        compat: { label: `${e.stage} · not in this build`, cls: 'off' },
        installed: false,
        protected: false,
      }));
      return [...builtin, ...external];
    };

    function render() {
      const all = items();
      const cats = ['All', ...CATEGORIES];
      const visible = all.filter((it) => (cat === 'All' || it.category === cat) && (!q || it.name.toLowerCase().includes(q.toLowerCase())));
      body.innerHTML = `
        <div class="app">
          <aside class="app-sidebar">
            <h4>Categories</h4>
            ${cats.map((c) => {
              const n = c === 'All' ? all.length : all.filter((x) => x.category === c).length;
              return `<button class="side-item ${cat === c ? 'on' : ''}" data-cat="${c}">${icon(catIcon(c))}<span class="grow">${c}</span><span class="muted" style="font-size:11px">${n}</span></button>`;
            }).join('')}
          </aside>
          <div class="app-main">
            <div class="app-toolbar">
              <div class="h2" style="margin:0 8px 0 0">${cat}</div>
              <div class="grow"></div>
              <div class="field" style="display:flex;align-items:center;gap:6px;width:240px;height:34px">${icon('search', 'icon')}<input id="st-q" placeholder="Search apps" value="${escapeHtml(q)}" style="border:0;background:none;outline:none;flex:1;min-width:0" /></div>
            </div>
            <div class="app-content">
              <div class="notice" style="margin-bottom:14px">Only built-in apps can be installed in this build. Other entries show their real status: they need a runtime that is planned for a later stage.</div>
              ${visible.length ? `<div class="grid-cards" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">${visible.map(card).join('')}</div>` : '<div class="empty">' + icon('search') + '<span>No apps match.</span></div>'}
            </div>
          </div>
        </div>`;
      body.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => {
        cat = b.dataset.cat;
        render();
      }));
      const input = body.querySelector('#st-q');
      input.addEventListener('input', () => {
        q = input.value;
        render();
        const again = body.querySelector('#st-q');
        again.focus();
        again.setSelectionRange(q.length, q.length);
      });
      body.querySelectorAll('[data-install]').forEach((b) => b.addEventListener('click', () => {
        try {
          install(b.dataset.install);
          notify({ title: `${APPS[b.dataset.install].name} installed`, body: 'Added to the dock.', icon: 'store', app: 'Banana Store' });
        } catch (err) {
          notify({ title: 'Install failed', body: err.message, icon: 'store', tone: 'gold' });
        }
        render();
      }));
      body.querySelectorAll('[data-uninstall]').forEach((b) => b.addEventListener('click', () => {
        const id = b.dataset.uninstall;
        try {
          uninstall(id);
          bus.emit('wm:close-app-request', id);
          notify({ title: `${APPS[id].name} removed`, body: 'Removed from the dock and desktop.', icon: 'trash', app: 'Banana Store' });
        } catch (err) {
          notify({ title: 'Cannot remove', body: err.message, icon: 'lock', tone: 'gold' });
        }
        render();
      }));
    }

    function card(it) {
      const action = it.kind === 'builtin'
        ? it.protected
          ? '<button class="btn small" disabled title="System app">System app</button>'
          : it.installed
            ? `<button class="btn small danger" data-uninstall="${it.id}">${icon('trash')}Uninstall</button>`
            : `<button class="btn small primary" data-install="${it.id}">${icon('download')}Install</button>`
        : `<button class="btn small" disabled title="Not available in this build">Unavailable</button>`;
      return `<article class="store-card">
        <div class="badge tone-${it.tone}">${icon(it.icon)}</div>
        <div style="min-width:0;flex:1;display:flex;flex-direction:column">
          <div class="row" style="gap:8px"><h4>${escapeHtml(it.name)}</h4>${it.installed ? '<span class="chip ok">Installed</span>' : ''}</div>
          <div class="muted" style="font-size:11px;margin-top:2px">${escapeHtml(it.category)}</div>
          <div class="desc">${escapeHtml(it.desc)}</div>
          <div class="meta"><span>Version ${escapeHtml(it.version)}</span><span>·</span><span>${escapeHtml(it.size)}</span><span class="chip ${it.compat.cls}">${escapeHtml(it.compat.label)}</span></div>
          <div style="margin-top:auto;padding-top:10px;display:flex;justify-content:flex-end">${action}</div>
        </div>
      </article>`;
    }

    title('Banana Store');
    render();
    const off = bus.on('apps:changed', render);
    return { destroy: off };
  },
};

function catIcon(c) {
  return { All: 'grid', Games: 'gamepad', Applications: 'grid', Browsers: 'link', Multimedia: 'play', Development: 'doc', Utilities: 'settings', 'Android Apps': 'android' }[c] || 'grid';
}
