// File Manager: browses the host file system through the backend's sandboxed
// API (home folder and mounted USB/removable media). Supports list/grid views,
// multi-select, copy / cut / paste, rename, new folder, delete, drag & drop
// moves, search in the current folder, hidden files and a preview/properties pane.
import { icon } from '../shell/icons.js';
import { api, checkBackend, status as backend } from '../core/api.js';
import { bytes, date, escapeHtml } from '../core/format.js';
import { notify } from '../core/notify.js';
import { prompt, confirm } from '../shell/dialog.js';
import { showContextMenu } from '../shell/contextMenu.js';
import { read, write } from '../core/store.js';

const ARCHIVE_EXT = /\.(zip|tar|gz|tgz|7z|rar|xz|bz2)$/i;
const TEXT_EXT = /\.(txt|md|json|js|ts|css|html|xml|csv|log|ini|conf|yml|yaml|sh|py|c|h|cpp|java|go|rs|toml|env)$/i;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp)$/i;

// The clipboard is shared by every File Manager window.
const clipboard = { mode: null, paths: [] };

export const app = {
  id: 'files',
  name: 'File Manager',
  icon: 'folder',
  tone: 'banana',
  size: { w: 1000, h: 620 },
  mount(ctx) {
    const { body, title } = ctx;
    const st = {
      roots: [],
      path: null,
      entries: [],
      selected: new Set(),
      anchor: null,
      showHidden: read('files.hidden', false),
      view: read('files.view', 'list'),
      preview: read('files.preview', true),
      query: '',
      sort: read('files.sort', { key: 'name', dir: 1 }),
      favorites: read('files.favorites', []),
      recent: read('files.recent', []),
      quick: [],
      history: [],
      forward: [],
      error: null,
      loading: false,
    };
    let lastFocus = null;

    body.innerHTML = `
      <div class="app" tabindex="-1" style="outline:none">
        <aside class="app-sidebar" id="fm-side"></aside>
        <div class="app-main">
          <div class="app-toolbar">
            <button class="btn icon-only" id="fm-back" title="Back" aria-label="Back">${icon('left')}</button>
            <button class="btn icon-only" id="fm-fwd" title="Forward" aria-label="Forward">${icon('right')}</button>
            <button class="btn icon-only" id="fm-up" title="Enclosing folder" aria-label="Up">${icon('up')}</button>
            <button class="btn icon-only" id="fm-refresh" title="Refresh" aria-label="Refresh">${icon('refresh')}</button>
            <div class="crumbs" id="fm-crumbs"></div>
            <div class="field" style="display:flex;align-items:center;gap:6px;width:190px;height:34px">${icon('search', 'icon')}<input id="fm-q" placeholder="Search this folder" style="border:0;background:none;outline:none;flex:1;min-width:0" /></div>
            <div class="tabs" style="padding:3px"><button id="fm-view-list" title="List view">${icon('doc', 'icon')}</button><button id="fm-view-grid" title="Icon view">${icon('grid', 'icon')}</button></div>
          </div>
          <div class="app-toolbar" style="padding-top:6px;padding-bottom:6px">
            <button class="btn small" id="fm-new">${icon('plus')}New folder</button>
            <button class="btn small" id="fm-cut" title="Cut (Ctrl+X)">${icon('cut')}Cut</button>
            <button class="btn small" id="fm-copy" title="Copy (Ctrl+C)">${icon('copy')}Copy</button>
            <button class="btn small" id="fm-paste" title="Paste (Ctrl+V)">${icon('paste')}Paste</button>
            <button class="btn small" id="fm-rename" title="Rename (F2)">${icon('pencil')}Rename</button>
            <button class="btn small danger" id="fm-delete" title="Delete (Del)">${icon('trash')}Delete</button>
            <div class="grow"></div>
            <label class="checkbox"><input type="checkbox" id="fm-hidden" /> Hidden files</label>
            <label class="checkbox"><input type="checkbox" id="fm-preview" /> Preview</label>
          </div>
          <div style="display:flex;flex:1;min-height:0" id="fm-body"></div>
          <div class="app-status" id="fm-status"></div>
        </div>
      </div>`;

    const $ = (sel) => body.querySelector(sel);
    const root = body.querySelector('.app');
    const list = () => sortEntries(st.entries.filter((e) => !st.query || e.name.toLowerCase().includes(st.query.toLowerCase())), st.sort);

    /** Folders always come first; then the chosen column in the chosen direction. */
    function sortEntries(entries, { key, dir }) {
      const val = {
        name: (e) => e.name.toLowerCase(),
        mtime: (e) => e.mtime || 0,
        size: (e) => (e.type === 'dir' ? -1 : e.size || 0),
        type: (e) => (e.type === 'dir' ? '' : (e.name.includes('.') ? e.name.split('.').pop().toLowerCase() : '')),
      }[key] || ((e) => e.name.toLowerCase());
      return entries.slice().sort((a, b) => {
        if ((a.type === 'dir') !== (b.type === 'dir')) return a.type === 'dir' ? -1 : 1;
        const x = val(a);
        const y = val(b);
        if (x < y) return -1 * dir;
        if (x > y) return 1 * dir;
        return a.name.localeCompare(b.name) * dir;
      });
    }

    function setSort(key) {
      const cur = st.sort;
      st.sort = { key, dir: cur.key === key ? -cur.dir : 1 };
      write('files.sort', st.sort);
      renderContent();
    }

    function toggleFavorite(entry) {
      const has = st.favorites.some((f) => f.path === entry.path);
      st.favorites = has
        ? st.favorites.filter((f) => f.path !== entry.path)
        : [...st.favorites, { path: entry.path, name: entry.name }];
      write('files.favorites', st.favorites);
      render();
    }

    function recordRecent(entry) {
      const next = [{ path: entry.path, name: entry.name, at: Date.now() }, ...st.recent.filter((r) => r.path !== entry.path)].slice(0, 12);
      st.recent = next;
      write('files.recent', next);
    }

    function setNotice(text, cls = '') {
      return `<div class="notice ${cls}" style="margin:14px">${text}</div>`;
    }

    /* ---------- Data ---------- */
    async function loadRoots() {
      if (!backend.online) return;
      try {
        st.roots = (await api.get('/api/fs/roots')).roots;
      } catch (err) {
        st.error = err.message;
      }
    }

    async function go(path, { push = true } = {}) {
      if (!backend.online) {
        render();
        return;
      }
      st.loading = true;
      render();
      try {
        const res = await api.get(`/api/fs/list?path=${encodeURIComponent(path)}&hidden=${st.showHidden ? 1 : 0}`);
        if (push && st.path && st.path !== res.path) {
          st.history.push(st.path);
          st.forward = [];
        }
        st.path = res.path;
        st.entries = res.entries;
        st.parent = res.parent;
        st.selected = new Set();
        st.anchor = null;
        st.error = null;
        title(baseName(res.path) || res.path);
      } catch (err) {
        st.error = err.message;
      } finally {
        st.loading = false;
        render();
      }
    }

    const baseName = (p) => p.split('/').filter(Boolean).pop() || p;
    const joinPath = (dir, name) => `${dir.replace(/\/$/, '')}/${name}`;

    async function refresh() {
      if (st.path) await go(st.path, { push: false });
      else await start();
    }

    async function start() {
      await checkBackend();
      await loadRoots();
      if (!backend.online) {
        render();
        return;
      }
      const home = st.roots[0]?.path;
      if (home) await loadQuickAccess(home);
      if (home) await go(home, { push: false });
      else render();
    }

    /* ---------- Actions ---------- */
    const selectedEntries = () => st.entries.filter((e) => st.selected.has(e.path));

    async function run(label, fn) {
      try {
        await fn();
        await refresh();
      } catch (err) {
        notify({ title: `${label} failed`, body: err.message, icon: 'folder', tone: 'gold' });
      }
    }

    function copyOrCut(mode) {
      const sel = selectedEntries();
      if (!sel.length) return notify({ title: 'Nothing selected', body: 'Select files or folders first.', icon: 'copy', tone: 'gold' });
      clipboard.mode = mode;
      clipboard.paths = sel.map((e) => e.path);
      render();
    }

    async function paste() {
      if (!clipboard.paths.length || !st.path) return;
      const mode = clipboard.mode;
      const paths = clipboard.paths.slice();
      let done = 0;
      for (const p of paths) {
        try {
          await api.post(mode === 'cut' ? '/api/fs/move' : '/api/fs/copy', { path: p, destination: st.path });
          done++;
        } catch (err) {
          notify({ title: `${mode === 'cut' ? 'Move' : 'Copy'} failed`, body: `${baseName(p)}: ${err.message}`, icon: 'folder', tone: 'gold' });
        }
      }
      if (mode === 'cut') {
        clipboard.mode = null;
        clipboard.paths = [];
      }
      if (done) notify({ title: mode === 'cut' ? 'Moved' : 'Copied', body: `${done} item${done > 1 ? 's' : ''} → ${baseName(st.path)}`, icon: 'folder' });
      await refresh();
    }

    async function rename(entry = selectedEntries()[0]) {
      if (!entry) return;
      const name = await prompt({ title: 'Rename', value: entry.name, confirmLabel: 'Rename' });
      if (!name || name === entry.name) return;
      await run('Rename', () => api.post('/api/fs/rename', { path: entry.path, name }));
    }

    async function newFolder() {
      const name = await prompt({ title: 'New folder', value: 'New Folder', confirmLabel: 'Create' });
      if (!name) return;
      await run('New folder', () => api.post('/api/fs/mkdir', { parent: st.path, name }));
    }

    async function remove(entries = selectedEntries()) {
      if (!entries.length) return;
      const names = entries.length === 1 ? `“${entries[0].name}”` : `${entries.length} items`;
      const hasDir = entries.some((e) => e.type === 'dir');
      const ok = await confirm({
        title: `Delete ${names}?`,
        message: `This permanently deletes ${hasDir ? 'the selected items and any folder contents' : 'the selected files'}. Banana OS has no trash yet, so this cannot be undone.`,
        confirmLabel: 'Delete',
        danger: true,
      });
      if (!ok) return;
      for (const e of entries) {
        try {
          await api.post('/api/fs/delete', { path: e.path, recursive: e.type === 'dir' });
        } catch (err) {
          notify({ title: 'Delete failed', body: `${e.name}: ${err.message}`, icon: 'trash', tone: 'gold' });
        }
      }
      st.selected.clear();
      await refresh();
    }

    async function dropMove(paths, destDir) {
      for (const p of paths) {
        if (p === destDir || destDir.startsWith(p + '/')) continue;
        try {
          await api.post('/api/fs/move', { path: p, destination: destDir });
        } catch (err) {
          notify({ title: 'Move failed', body: err.message, icon: 'folder', tone: 'gold' });
        }
      }
      await refresh();
    }

    /* ---------- Rendering ---------- */
    function renderSidebar() {
      const side = $('#fm-side');
      const home = st.roots[0];
      const mounts = st.roots.slice(1);
      const navItem = (attrs, ic, label, on = false) => `<button class="side-item ${on ? 'on' : ''}" ${attrs}>${icon(ic)}<span class="grow" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(label)}</span></button>`;
      side.innerHTML = `
        <h4>Favorites</h4>
        ${st.favorites.length ? st.favorites.map((f) => navItem(`data-fav="${escapeHtml(f.path)}" title="${escapeHtml(f.path)}"`, 'star', f.name, st.path === f.path)).join('') : '<div class="muted" style="padding:0 10px 6px;font-size:11px">Right-click a folder and choose “Add to favorites”.</div>'}
        ${st.quick.length ? `<h4 style="margin-top:14px">Quick access</h4>${st.quick.map((q) => navItem(`data-root="${escapeHtml(q.path)}" title="${escapeHtml(q.path)}"`, q.icon, q.label, st.path === q.path)).join('')}` : ''}
        ${st.recent.length ? `<h4 style="margin-top:14px">Recent files</h4>${st.recent.slice(0, 6).map((r) => navItem(`data-recent="${escapeHtml(r.path)}" title="${escapeHtml(r.path)}"`, 'file', r.name)).join('')}` : ''}
        <h4 style="margin-top:14px">Locations</h4>
        ${st.roots.length ? st.roots.map((r) => `
          <button class="side-item ${st.path && st.path.startsWith(r.path) ? 'on' : ''}" data-root="${escapeHtml(r.path)}">${icon(r === home ? 'home' : 'drive')}<span class="grow" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(r === home ? 'Home' : r.label)}</span></button>`).join('') : '<div class="muted" style="padding:6px 10px">No locations</div>'}
        ${mounts.length ? '<h4>Removable media</h4>' : ''}
        <h4 style="margin-top:14px">Banana</h4>
        <div class="muted" style="padding:0 10px;font-size:11px;line-height:1.5">Access is limited to these locations by the backend.</div>`;
      side.querySelectorAll('[data-root]').forEach((b) => b.addEventListener('click', () => go(b.dataset.root)));
      side.querySelectorAll('[data-fav]').forEach((b) => {
        b.addEventListener('click', () => go(b.dataset.fav));
        // Dropping files on a favourite moves them into that folder.
        b.addEventListener('dragover', (ev) => {
          ev.preventDefault();
          b.classList.add('dropzone-hot');
        });
        b.addEventListener('dragleave', () => b.classList.remove('dropzone-hot'));
        b.addEventListener('drop', (ev) => {
          ev.preventDefault();
          b.classList.remove('dropzone-hot');
          const paths = JSON.parse(ev.dataTransfer.getData('text/x-banana-paths') || '[]');
          dropMove(paths, b.dataset.fav);
        });
      });
      side.querySelectorAll('[data-recent]').forEach((b) => b.addEventListener('click', () => openRecent(b.dataset.recent)));
    }

    /** Opens a recently used file: its folder is shown with the file selected. */
    async function openRecent(filePath) {
      const dir = filePath.replace(/\/[^/]+$/, '') || '/';
      await go(dir);
      const entry = st.entries.find((e) => e.path === filePath);
      if (entry) select(filePath, {});
      else notify({ title: 'File not found', body: baseName(filePath), icon: 'file', tone: 'gold' });
    }

    function crumbs() {
      if (!st.path) return '';
      const root = st.roots.find((r) => st.path === r.path || st.path.startsWith(r.path + '/'));
      const base = root ? root.path : '/';
      const rel = st.path.slice(base.length).split('/').filter(Boolean);
      const parts = [{ label: root ? (root === st.roots[0] ? 'Home' : root.label) : '/', path: base }];
      let acc = base.replace(/\/$/, '');
      rel.forEach((seg) => {
        acc = `${acc}/${seg}`;
        parts.push({ label: seg, path: acc });
      });
      return parts.map((p, i) => `${i ? '<span class="muted">›</span>' : ''}<button data-crumb="${escapeHtml(p.path)}">${escapeHtml(p.label)}</button>`).join('');
    }

    function renderContent() {
      const area = $('#fm-body');
      if (!backend.online) {
        area.innerHTML = `<div class="empty" style="flex:1">${icon('drive')}
          <div class="h2" style="margin:0">Host file system not connected</div>
          <div style="max-width:440px;line-height:1.6">The File Manager reads real files through the Banana OS backend. Start it with <code>npm start</code> in <b>banana-os/</b>, then retry.</div>
          <button class="btn" id="fm-retry">${icon('refresh')}Retry connection</button></div>`;
        area.querySelector('#fm-retry').onclick = () => start();
        return;
      }
      if (st.error) {
        area.innerHTML = setNotice(`<b>Could not open this location.</b><br>${escapeHtml(st.error)}`, 'err');
        return;
      }
      if (st.loading && !st.entries.length) {
        area.innerHTML = '<div class="empty" style="flex:1">Loading…</div>';
        return;
      }
      const items = list();
      const main = document.createElement('div');
      main.style.cssText = 'flex:1;min-width:0;overflow:auto;padding:8px';
      main.id = 'fm-list';
      if (!items.length) {
        main.innerHTML = `<div class="empty">${icon('folder')}<span>${st.query ? 'No matches in this folder.' : 'This folder is empty.'}</span></div>`;
      } else if (st.view === 'grid') {
        main.innerHTML = `<div class="grid-files">${items.map((e) => tile(e)).join('')}</div>`;
      } else {
        const th = (key, label, cls = '') => {
          const on = st.sort.key === key;
          const mark = on ? (st.sort.dir > 0 ? ' ▲' : ' ▼') : '';
          return `<th class="${cls} sortable" data-sort="${key}" aria-sort="${on ? (st.sort.dir > 0 ? 'ascending' : 'descending') : 'none'}" style="${key === 'name' ? 'width:50%' : ''}">${label}${mark}</th>`;
        };
        main.innerHTML = `<table class="table"><thead><tr>${th('name', 'Name')}${th('mtime', 'Modified')}${th('size', 'Size', 'num')}${th('type', 'Type')}</tr></thead>
          <tbody>${items.map((e) => row(e)).join('')}</tbody></table>`;
        main.querySelectorAll('[data-sort]').forEach((h) => h.addEventListener('click', () => setSort(h.dataset.sort)));
      }
      area.innerHTML = '';
      area.appendChild(main);
      if (st.preview) {
        const pv = document.createElement('aside');
        pv.className = 'preview';
        pv.id = 'fm-preview';
        area.appendChild(pv);
        renderPreview(pv);
      }
      bindItems(main);
    }

    const icoFor = (e) => (e.type === 'dir' ? { n: 'folder', c: 'ico-dir' } : ARCHIVE_EXT.test(e.name) ? { n: 'archive', c: 'ico-file' } : IMAGE_EXT.test(e.name) ? { n: 'image', c: 'ico-file' } : { n: 'file', c: 'ico-file' });
    const typeOf = (e) => (e.type === 'dir' ? 'Folder' : (e.name.includes('.') ? e.name.split('.').pop().toUpperCase() + ' file' : 'File'));
    const cut = (e) => clipboard.mode === 'cut' && clipboard.paths.includes(e.path);

    function row(e) {
      const i = icoFor(e);
      return `<tr data-path="${escapeHtml(e.path)}" data-type="${e.type}" draggable="true" class="${st.selected.has(e.path) ? 'sel' : ''}" style="${cut(e) ? 'opacity:.5' : ''}">
        <td><div class="file-name"><span class="${i.c}">${icon(i.n)}</span><span>${escapeHtml(e.name)}</span>${e.link ? '<span class="chip" style="height:18px">link</span>' : ''}</div></td>
        <td class="muted">${date(e.mtime)}</td>
        <td class="num">${e.type === 'dir' ? '—' : bytes(e.size)}</td>
        <td class="muted">${typeOf(e)}</td></tr>`;
    }

    function tile(e) {
      const i = icoFor(e);
      return `<div class="gi ${st.selected.has(e.path) ? 'sel' : ''}" data-path="${escapeHtml(e.path)}" data-type="${e.type}" draggable="true" style="${cut(e) ? 'opacity:.5' : ''}">
        <span class="${i.c}">${icon(i.n)}</span><span>${escapeHtml(e.name)}</span></div>`;
    }

    function bindItems(main) {
      main.querySelectorAll('[data-path]').forEach((el) => {
        el.addEventListener('click', (ev) => select(el.dataset.path, ev));
        el.addEventListener('dblclick', () => open(el.dataset.path));
        el.addEventListener('contextmenu', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (!st.selected.has(el.dataset.path)) select(el.dataset.path, {});
          itemMenu(ev.clientX, ev.clientY);
        });
        el.addEventListener('dragstart', (ev) => {
          if (!st.selected.has(el.dataset.path)) select(el.dataset.path, {});
          ev.dataTransfer.setData('text/x-banana-paths', JSON.stringify([...st.selected]));
          ev.dataTransfer.effectAllowed = 'move';
        });
        if (el.dataset.type === 'dir') {
          el.addEventListener('dragover', (ev) => {
            ev.preventDefault();
            el.classList.add('dropzone-hot');
          });
          el.addEventListener('dragleave', () => el.classList.remove('dropzone-hot'));
          el.addEventListener('drop', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            el.classList.remove('dropzone-hot');
            const paths = JSON.parse(ev.dataTransfer.getData('text/x-banana-paths') || '[]');
            dropMove(paths, el.dataset.path);
          });
        }
      });
      main.addEventListener('click', (ev) => {
        if (!ev.target.closest('[data-path]')) {
          st.selected.clear();
          renderSelectionOnly();
        }
      });
      main.addEventListener('contextmenu', (ev) => {
        if (ev.target.closest('[data-path]')) return;
        ev.preventDefault();
        showContextMenu(ev.clientX, ev.clientY, [
          { label: 'New Folder', icon: 'folder', action: newFolder },
          { label: 'Paste', icon: 'paste', disabled: !clipboard.paths.length, kbd: 'Ctrl+V', action: paste },
          { sep: true },
          { label: 'Refresh', icon: 'refresh', action: refresh },
          { label: st.showHidden ? 'Hide hidden files' : 'Show hidden files', icon: 'eye', action: toggleHidden },
        ]);
      });
      main.addEventListener('dragover', (ev) => {
        ev.preventDefault();
      });
      main.addEventListener('drop', (ev) => {
        ev.preventDefault();
        const paths = JSON.parse(ev.dataTransfer.getData('text/x-banana-paths') || '[]');
        if (paths.length && st.path) dropMove(paths, st.path);
      });
    }

    function itemMenu(x, y) {
      const sel = selectedEntries();
      const single = sel.length === 1 ? sel[0] : null;
      showContextMenu(x, y, [
        { label: 'Open', icon: 'play', disabled: !single, kbd: 'Enter', action: () => open(single.path) },
        { sep: true },
        { label: 'Cut', icon: 'cut', kbd: 'Ctrl+X', action: () => copyOrCut('cut') },
        { label: 'Copy', icon: 'copy', kbd: 'Ctrl+C', action: () => copyOrCut('copy') },
        { label: 'Paste', icon: 'paste', kbd: 'Ctrl+V', disabled: !clipboard.paths.length || !st.path, action: paste },
        { sep: true },
        { label: 'Rename…', icon: 'pencil', kbd: 'F2', disabled: sel.length !== 1, action: () => rename(single) },
        { label: 'Properties', icon: 'info', disabled: !single, action: () => showProperties(single) },
        { label: single && single.type === 'dir' && st.favorites.some((f) => f.path === single.path) ? 'Remove from favorites' : 'Add to favorites', icon: 'star', disabled: !single || single.type !== 'dir', action: () => toggleFavorite(single) },
        { label: 'Delete', icon: 'trash', kbd: 'Del', danger: true, action: () => remove(sel) },
      ]);
    }

    function select(path, ev) {
      const items = list().map((e) => e.path);
      if (ev.shiftKey && st.anchor) {
        const a = items.indexOf(st.anchor);
        const b = items.indexOf(path);
        const [lo, hi] = a < b ? [a, b] : [b, a];
        st.selected = new Set(items.slice(lo, hi + 1));
      } else if (ev.ctrlKey || ev.metaKey) {
        if (st.selected.has(path)) st.selected.delete(path);
        else st.selected.add(path);
        st.anchor = path;
      } else {
        st.selected = new Set([path]);
        st.anchor = path;
      }
      lastFocus = path;
      renderSelectionOnly();
    }

    /** Enables the toolbar buttons that depend on the selection. Called on every selection change. */
    function updateToolbarState() {
      const sel = selectedEntries().length;
      $('#fm-rename').disabled = sel !== 1;
      $('#fm-cut').disabled = !sel;
      $('#fm-copy').disabled = !sel;
      $('#fm-delete').disabled = !sel;
      $('#fm-paste').disabled = !clipboard.paths.length || !st.path;
    }

    function renderSelectionOnly() {
      body.querySelectorAll('[data-path]').forEach((el) => {
        el.classList.toggle('sel', st.selected.has(el.dataset.path));
      });
      updateToolbarState();
      const pv = body.querySelector('#fm-preview');
      if (pv) renderPreview(pv);
      renderStatus();
    }

    async function open(path) {
      const entry = st.entries.find((e) => e.path === path);
      if (!entry) return;
      if (entry.type === 'dir') return go(path);
      recordRecent(entry);
      select(path, {});
      if (!st.preview) setPreviewOn();
    }

    /** Well-known folders in the home directory that actually exist. */
    async function loadQuickAccess(home) {
      const known = [['Desktop', 'home'], ['Documents', 'doc'], ['Downloads', 'download'], ['Pictures', 'image'], ['Music', 'music'], ['Videos', 'film']];
      try {
        const res = await api.get(`/api/fs/list?path=${encodeURIComponent(home)}&hidden=0`);
        st.quick = known
          .map(([label, ic]) => ({ label, icon: ic, path: res.entries.find((e) => e.type === 'dir' && e.name === label)?.path }))
          .filter((q) => q.path);
      } catch {
        st.quick = [];
      }
    }

    /**
     * Properties dialog. Every value comes from the backend's /api/fs/stat, so
     * nothing here is estimated. Folder item counts are not provided by the
     * backend and are therefore not shown.
     */
    async function showProperties(entry) {
      if (!entry) return;
      const ov = document.createElement('div');
      ov.className = 'shell-modal-backdrop';
      ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="Properties" style="min-width:340px;max-width:460px">
        <div class="h2" style="margin-bottom:10px">${escapeHtml(entry.name)}</div>
        <div id="fm-props" class="muted">Loading…</div>
        <div class="actions"><button class="btn primary" id="fm-props-close">Close</button></div></div>`;
      document.body.appendChild(ov);
      const close = () => { ov.remove(); document.removeEventListener('keydown', onKey, true); };
      const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
      document.addEventListener('keydown', onKey, true);
      ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
      ov.querySelector('#fm-props-close').onclick = close;
      const out = ov.querySelector('#fm-props');
      try {
        const st = await api.get(`/api/fs/stat?path=${encodeURIComponent(entry.path)}`);
        const row = (k, v) => `<div style="display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px solid var(--line)"><span class="muted">${k}</span><span style="text-align:right;word-break:break-all">${v}</span></div>`;
        out.innerHTML = [
          row('Type', st.type === 'dir' ? 'Folder' : 'File'),
          row('Location', escapeHtml(entry.path.slice(0, entry.path.length - entry.name.length) || '/')),
          row('Size', st.type === 'dir' ? 'Not calculated for folders' : bytes(st.size)),
          row('Modified', st.mtime ? date(st.mtime) : 'N/A'),
          row('Symbolic link', st.link ? 'Yes' : 'No'),
          row('Hidden', st.hidden ? 'Yes' : 'No'),
          st.isRoot ? row('Root location', 'Yes') : '',
          st.broken ? row('Status', 'Broken link: target is missing') : '',
        ].join('');
      } catch (err) {
        out.innerHTML = `<div style="color:#ffb3bb">Could not read this item from the backend: ${escapeHtml(err.message || 'unknown error')}</div>`;
      }
    }

    function setPreviewOn() {
      st.preview = true;
      write('files.preview', true);
      renderContent();
    }

    async function renderPreview(pv) {
      const sel = selectedEntries();
      if (!sel.length) {
        pv.innerHTML = `<div class="muted" style="text-align:center;margin-top:40px">${icon('file', 'icon xl')}<div style="margin-top:8px">Select a file to preview it.</div></div>`;
        return;
      }
      if (sel.length > 1) {
        pv.innerHTML = `<div class="h2">${sel.length} items</div><div class="muted">${bytes(sel.reduce((n, e) => n + (e.size || 0), 0))} in files</div>`;
        return;
      }
      const e = sel[0];
      const info = `<dl class="kv" style="grid-template-columns:90px 1fr;margin-top:12px;font-size:12px">
        <dt>Name</dt><dd>${escapeHtml(e.name)}</dd><dt>Type</dt><dd>${typeOf(e)}</dd>
        <dt>Size</dt><dd>${e.type === 'dir' ? 'Folder' : bytes(e.size)}</dd><dt>Modified</dt><dd>${date(e.mtime)}</dd>
        <dt>Location</dt><dd>${escapeHtml(e.path)}</dd>${e.link ? '<dt>Link</dt><dd>Symbolic link</dd>' : ''}</dl>`;
      let content = '';
      if (e.type === 'dir') {
        content = '<div class="muted">Double-click to open this folder.</div>';
      } else if (IMAGE_EXT.test(e.name)) {
        content = `<img src="${api.rawUrl(e.path)}" alt="${escapeHtml(e.name)}" />`;
      } else if (ARCHIVE_EXT.test(e.name)) {
        content = '<div class="notice">Archive extraction and creation arrive with the Archive Manager in Stage 3. The file is not changed.</div>';
      } else if (TEXT_EXT.test(e.name) || (e.size != null && e.size < 256 * 1024)) {
        try {
          const t = await api.get(`/api/fs/text?path=${encodeURIComponent(e.path)}`);
          content = t.binary ? '<div class="muted">Binary file: no text preview.</div>' : `<pre>${escapeHtml(t.text)}</pre>${t.truncated ? '<div class="muted">Preview truncated.</div>' : ''}`;
        } catch (err) {
          content = `<div class="muted">${escapeHtml(err.message)}</div>`;
        }
      } else {
        content = '<div class="muted">No preview for this file type.</div>';
      }
      pv.innerHTML = `<div class="h2" style="word-break:break-word">${escapeHtml(e.name)}</div>${content}${info}`;
    }

    function renderStatus() {
      const items = list();
      const sel = selectedEntries();
      const clip = clipboard.paths.length ? `Clipboard: ${clipboard.mode === 'cut' ? 'cut' : 'copied'} ${clipboard.paths.length}` : '';
      $('#fm-status').innerHTML = `<span>${items.length} item${items.length === 1 ? '' : 's'}</span>
        ${sel.length ? `<span>${sel.length} selected</span>` : ''}
        ${!st.showHidden ? '<span>Hidden files are not shown</span>' : ''}
        <span class="grow"></span><span>${escapeHtml(st.path || '')}</span>${clip ? `<span>${clip}</span>` : ''}`;
    }

    function toggleHidden() {
      st.showHidden = !st.showHidden;
      write('files.hidden', st.showHidden);
      refresh();
    }

    function render() {
      renderSidebar();
      $('#fm-crumbs').innerHTML = crumbs();
      $('#fm-crumbs').querySelectorAll('[data-crumb]').forEach((b) => b.addEventListener('click', () => go(b.dataset.crumb)));
      $('#fm-back').disabled = st.history.length === 0;
      $('#fm-fwd').disabled = st.forward.length === 0;
      $('#fm-up').disabled = !st.parent;
      $('#fm-hidden').checked = st.showHidden;
      $('#fm-preview').checked = st.preview;
      $('#fm-view-list').classList.toggle('on', st.view === 'list');
      $('#fm-view-grid').classList.toggle('on', st.view === 'grid');
      updateToolbarState();
      renderContent();
      renderStatus();
    }

    /* ---------- Wiring ---------- */
    $('#fm-back').onclick = () => {
      if (!st.history.length) return;
      st.forward.push(st.path);
      const prev = st.history.pop();
      go(prev, { push: false });
    };
    $('#fm-fwd').onclick = () => {
      if (!st.forward.length) return;
      st.history.push(st.path);
      go(st.forward.pop(), { push: false });
    };
    $('#fm-up').onclick = () => st.parent && go(st.parent);
    $('#fm-refresh').onclick = refresh;
    $('#fm-view-list').onclick = () => {
      st.view = 'list';
      write('files.view', 'list');
      render();
    };
    $('#fm-view-grid').onclick = () => {
      st.view = 'grid';
      write('files.view', 'grid');
      render();
    };
    $('#fm-new').onclick = newFolder;
    $('#fm-cut').onclick = () => copyOrCut('cut');
    $('#fm-copy').onclick = () => copyOrCut('copy');
    $('#fm-paste').onclick = paste;
    $('#fm-rename').onclick = () => rename();
    $('#fm-delete').onclick = () => remove();
    $('#fm-hidden').onchange = toggleHidden;
    $('#fm-preview').onchange = (e) => {
      st.preview = e.target.checked;
      write('files.preview', st.preview);
      renderContent();
    };
    $('#fm-q').addEventListener('input', (e) => {
      st.query = e.target.value;
      renderContent();
      renderStatus();
      const again = $('#fm-q');
      again.focus();
      again.setSelectionRange(again.value.length, again.value.length);
    });

    root.addEventListener('keydown', (ev) => {
      if (ev.target.tagName === 'INPUT') return;
      const mod = ev.ctrlKey || ev.metaKey;
      if (ev.key === 'Enter') {
        const sel = selectedEntries();
        if (sel.length === 1) open(sel[0].path);
      } else if (ev.key === 'Backspace' && st.parent) {
        go(st.parent);
      } else if (ev.key === 'Delete') {
        remove();
      } else if (ev.key === 'F2') {
        rename();
      } else if (mod && ev.key.toLowerCase() === 'c') copyOrCut('copy');
      else if (mod && ev.key.toLowerCase() === 'x') copyOrCut('cut');
      else if (mod && ev.key.toLowerCase() === 'v') paste();
      else if (mod && ev.key.toLowerCase() === 'a') {
        st.selected = new Set(list().map((e) => e.path));
        renderSelectionOnly();
      } else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        const items = list();
        if (!items.length) return;
        const cur = items.findIndex((e) => e.path === lastFocus);
        const next = Math.min(items.length - 1, Math.max(0, cur + (ev.key === 'ArrowDown' ? 1 : -1)));
        select(items[next].path, {});
        body.querySelector(`[data-path="${CSS.escape(items[next].path)}"]`)?.scrollIntoView({ block: 'nearest' });
      }
    });
    // Keep keyboard shortcuts working when focus is in this window.
    body.addEventListener('pointerdown', () => root.focus({ preventScroll: true }));

    render();
    start();
    return {
      destroy() {},
    };
  },
};
