// Desktop: wallpaper, desktop icons (apps and folders), drag to reposition,
// double-click to open, and the desktop context menu.
import { icon } from './icons.js';
import { read, write, getSettings, setSetting } from '../core/store.js';
import { bus } from '../core/bus.js';
import { escapeHtml } from '../core/format.js';
import { APPS } from '../apps/registry.js';
import { getInstalled } from '../apps/installed.js';
import { showContextMenu } from './contextMenu.js';
import { prompt, choose } from './dialog.js';
import { notify } from '../core/notify.js';
import { WALLPAPERS } from '../core/wallpapers.js';


const ICON_STEP_X = 108;
const ICON_STEP_Y = 112;
let selected = null;
let ctx = null;

function items() {
  const saved = read('desktop', null);
  if (saved) return saved;
  return [
    { id: 'd_files', type: 'app', appId: 'files' },
    { id: 'd_games', type: 'app', appId: 'games' },
    { id: 'd_arcade', type: 'app', appId: 'arcade' },
  ];
}
const saveItems = (list) => write('desktop', list);

export function applyWallpaper() {
  const { wallpaper } = getSettings();
  const layer = document.getElementById('wallpaper-layer');
  const custom = read('wallpaper.custom', null);
  if (wallpaper === 'custom' && custom && custom.startsWith('data:image/')) {
    layer.innerHTML = `<div class="wallpaper" style="animation:none;background:url('${custom}') center / cover no-repeat"></div><div class="wallpaper-grain"></div>`;
    return;
  }
  const w = WALLPAPERS[wallpaper] || WALLPAPERS.nebula;
  layer.innerHTML = `<div class="${w.cls}"></div><div class="wallpaper-grain"></div>`;
}

export function initDesktop({ wm, launch }) {
  ctx = { wm, launch };
  applyWallpaper();
  bus.on('store:settings', applyWallpaper);
  bus.on('apps:changed', render);
  bus.on('desktop:changed', render);
  render();

  const surface = document.getElementById('desktop-icons');
  surface.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.desk-icon')) select(null);
  });
  surface.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.desk-icon')) return;
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY, [
      { label: 'New Folder', icon: 'folder', action: newFolder },
      { label: 'New Shortcut…', icon: 'link', action: newShortcut },
      { sep: true },
      { label: 'Change Wallpaper…', icon: 'palette', action: changeWallpaper },
      { label: 'Open File Manager', icon: 'folder', action: () => launch('files') },
      { label: 'Display Settings…', icon: 'display', action: () => launch('settings', { section: 'display' }) },
    ]);
  });
  surface.addEventListener('keydown', (e) => {
    if (e.key === 'Delete' && selected) removeItem(selected);
  });
}

function select(id) {
  selected = id;
  document.querySelectorAll('.desk-icon').forEach((el) => el.classList.toggle('sel', el.dataset.id === id));
}

function render() {
  const surface = document.getElementById('desktop-icons');
  const installed = getInstalled();
  const list = items().filter((it) => it.type === 'folder' || installed.includes(it.appId));
  surface.innerHTML = '';
  list.forEach((it, index) => {
    const el = document.createElement('button');
    el.className = 'desk-icon';
    el.dataset.id = it.id;
    const x = it.x ?? (Math.floor(index / 6) * ICON_STEP_X);
    const y = it.y ?? ((index % 6) * ICON_STEP_Y);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    const meta = it.type === 'folder'
      ? { name: it.name, tone: 'graphite', iconName: 'folder' }
      : { name: APPS[it.appId].name, tone: APPS[it.appId].tone, iconName: APPS[it.appId].icon };
    el.innerHTML = `<span class="badge tone-${meta.tone}">${icon(meta.iconName)}</span><span class="label">${escapeHtml(meta.name)}</span>`;
    el.setAttribute('aria-label', meta.name);
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      select(it.id);
      startDrag(e, it, el);
    });
    el.addEventListener('dblclick', () => open(it));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') open(it);
    });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      select(it.id);
      showContextMenu(e.clientX, e.clientY, [
        { label: 'Open', icon: 'play', action: () => open(it) },
        { label: 'Rename…', icon: 'pencil', action: () => rename(it) },
        { sep: true },
        { label: 'Remove from Desktop', icon: 'trash', danger: true, action: () => removeItem(it.id) },
      ]);
    });
    surface.appendChild(el);
  });
}

function startDrag(e, item, el) {
  const start = { x: e.clientX, y: e.clientY, ix: parseFloat(el.style.left), iy: parseFloat(el.style.top) };
  let moved = false;
  el.setPointerCapture?.(e.pointerId);
  const move = (ev) => {
    const dx = ev.clientX - start.x;
    const dy = ev.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    el.classList.add('dragging');
    el.style.left = `${Math.max(0, start.ix + dx)}px`;
    el.style.top = `${Math.max(0, start.iy + dy)}px`;
  };
  const up = () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    if (!moved) return;
    const all = items();
    const target = all.find((x) => x.id === item.id);
    if (target) {
      target.x = parseFloat(el.style.left);
      target.y = parseFloat(el.style.top);
      saveItems(all);
    }
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
}

function open(item) {
  if (item.type === 'folder') return openFolder(item);
  ctx.launch(item.appId);
}

function openFolder(folder) {
  const app = {
    id: `folder:${folder.id}`,
    name: folder.name,
    icon: 'folder',
    tone: 'graphite',
    size: { w: 460, h: 360 },
    singleton: true,
    mount({ body, title }) {
      const draw = () => {
        const current = items().find((x) => x.id === folder.id);
        const apps = (current?.apps || []).filter((id) => APPS[id] && getInstalled().includes(id));
        body.innerHTML = `
          <div class="app-content" style="height:100%">
            <div class="app-toolbar" style="border:0;padding:0 0 12px"><div class="h2 grow" style="margin:0">${escapeHtml(current?.name || folder.name)}</div>
              <button class="btn small" data-act="add">${icon('plus')}Add app</button></div>
            ${apps.length
              ? `<div class="grid-files">${apps.map((id) => `
                  <button class="gi" data-open="${id}" data-remove="${id}" title="Open ${escapeHtml(APPS[id].name)} · right-click to remove">
                    <span class="tile tone-${APPS[id].tone}" style="width:44px;height:44px;border-radius:12px;display:grid;place-items:center">${icon(APPS[id].icon, 'icon lg')}</span>
                    <span>${escapeHtml(APPS[id].name)}</span></button>`).join('')}</div>`
              : '<div class="empty">' + icon('folder') + '<span>This folder is empty. Use “Add app”.</span></div>'}
          </div>`;
        body.querySelector('[data-act="add"]').onclick = async () => {
          const candidates = getInstalled().filter((id) => !apps.includes(id));
          if (!candidates.length) return notify({ title: 'Nothing to add', body: 'All installed apps are already in this folder.' });
          const id = await choose({ title: 'Add to folder', options: candidates.map((c) => ({ value: c, label: APPS[c].name })) });
          if (!id) return;
          const all = items();
          const f = all.find((x) => x.id === folder.id);
          f.apps = [...(f.apps || []), id];
          saveItems(all);
          draw();
        };
        body.querySelectorAll('[data-open]').forEach((b) => {
          b.addEventListener('dblclick', () => ctx.launch(b.dataset.open));
          b.addEventListener('click', () => ctx.launch(b.dataset.open));
          b.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            showContextMenu(e.clientX, e.clientY, [
              { label: 'Open', icon: 'play', action: () => ctx.launch(b.dataset.open) },
              { label: 'Remove from folder', icon: 'trash', danger: true, action: () => {
                const all = items();
                const f = all.find((x) => x.id === folder.id);
                f.apps = (f.apps || []).filter((x) => x !== b.dataset.open);
                saveItems(all);
                draw();
              } },
            ]);
          });
        });
      };
      draw();
      title(folder.name);
      bus.on('store:desktop', draw);
      return {};
    },
  };
  ctx.wm.open(app, { title: folder.name });
}

export async function newFolder() {
  const name = await prompt({ title: 'New folder', placeholder: 'Folder name', value: 'New Folder', confirmLabel: 'Create' });
  if (!name) return;
  const all = items();
  all.push({ id: `d_${Date.now().toString(36)}`, type: 'folder', name: name.trim().slice(0, 40), apps: [], ...nextSlot(all) });
  saveItems(all);
  bus.emit('desktop:changed');
}

async function newShortcut() {
  const installed = getInstalled();
  const id = await choose({ title: 'New shortcut', message: 'Choose an installed app.', options: installed.map((a) => ({ value: a, label: APPS[a].name })) });
  if (!id) return;
  const all = items();
  all.push({ id: `d_${Date.now().toString(36)}`, type: 'app', appId: id, ...nextSlot(all) });
  saveItems(all);
  bus.emit('desktop:changed');
}

async function rename(item) {
  if (item.type !== 'folder') return notify({ title: 'Renaming not needed', body: 'App names are fixed. Create a folder to group shortcuts.' });
  const name = await prompt({ title: 'Rename folder', value: item.name, confirmLabel: 'Rename' });
  if (!name) return;
  const all = items();
  all.find((x) => x.id === item.id).name = name.trim().slice(0, 40);
  saveItems(all);
  bus.emit('desktop:changed');
}

function removeItem(id) {
  saveItems(items().filter((x) => x.id !== id));
  select(null);
  bus.emit('desktop:changed');
}

async function changeWallpaper() {
  const current = getSettings().wallpaper;
  const value = await choose({
    title: 'Wallpaper',
    message: 'Choose a wallpaper. Dynamic wallpapers animate slowly and pause in Gaming mode.',
    options: Object.entries(WALLPAPERS).map(([k, v]) => ({ value: k, label: `${v.label}${k === current ? '  (current)' : ''}` })),
  });
  if (!value) return;
  setSetting('wallpaper', value);
  notify({ title: 'Wallpaper changed', body: WALLPAPERS[value].label, icon: 'palette' });
}

function nextSlot(all) {
  const taken = new Set(all.map((x) => `${x.x},${x.y}`));
  for (let col = 0; ; col++) {
    for (let row = 0; row < 6; row++) {
      const x = col * ICON_STEP_X;
      const y = row * ICON_STEP_Y;
      if (!taken.has(`${x},${y}`)) return { x, y };
    }
  }
}
