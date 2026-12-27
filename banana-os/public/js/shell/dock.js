// Dock: installed apps with a macOS-style magnification effect. Magnification
// follows the pointer horizontally and scales icons by distance (cosine falloff).
// Reduce-effects mode turns magnification off.
import { icon } from './icons.js';
import { bus } from '../core/bus.js';
import { getSettings } from '../core/store.js';
import { APPS, DOCK_ORDER, PROTECTED_APPS } from '../apps/registry.js';
import { getInstalled } from '../apps/installed.js';
import { showContextMenu } from './contextMenu.js';

const MAX_SCALE = 1.55;
const RADIUS = 110;

export function initDock({ launch, wm, closeApp, uninstallApp }) {
  const dock = document.getElementById('dock');

  function render() {
    const installed = getInstalled();
    const order = [...DOCK_ORDER.filter((id) => installed.includes(id)), ...installed.filter((id) => !DOCK_ORDER.includes(id))];
    dock.innerHTML = '';
    order.forEach((id) => {
      const app = APPS[id];
      const btn = document.createElement('button');
      btn.className = 'dock-item';
      btn.dataset.app = id;
      btn.setAttribute('aria-label', app.name);
      btn.innerHTML = `
        <span class="tip">${app.name}</span>
        <span class="tile tone-${app.tone}">${icon(app.icon)}</span>
        <span class="run"></span>`;
      btn.addEventListener('click', () => {
        const wins = wm.findByApp(id);
        if (wins.length) wm.toggleFromDock(id);
        else launch(id);
      });
      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const open = wm.findByApp(id);
        showContextMenu(e.clientX, Math.min(e.clientY, window.innerHeight - 200), [
          { label: 'Open', icon: 'play', action: () => launch(id) },
          { label: 'Show All Windows', icon: 'grid', disabled: open.length === 0, action: () => open.forEach((w) => wm.restore(w)) },
          { label: 'Quit', icon: 'close', disabled: open.length === 0, action: () => closeApp(id) },
          { sep: true },
          { label: PROTECTED_APPS.includes(id) ? 'Part of Banana OS' : 'Remove from Dock', icon: 'trash', danger: true, disabled: PROTECTED_APPS.includes(id), action: () => uninstallApp(id) },
        ]);
      });
      dock.appendChild(btn);
    });
    updateRunning(wm.list());
  }

  function updateRunning(list) {
    const running = new Set(list.map((w) => w.appId));
    dock.querySelectorAll('.dock-item').forEach((b) => b.classList.toggle('running', running.has(b.dataset.app)));
  }

  bus.on('apps:changed', render);
  bus.on('wm:change', updateRunning);
  render();

  // Magnification follows the pointer along the dock's axis: horizontal for a
  // bottom dock, vertical for a dock on the left or right edge.
  const items = () => [...dock.querySelectorAll('.dock-item')];
  const vertical = () => document.documentElement.dataset.dock !== 'bottom';
  const applyMag = (e) => {
    const mode = getSettings().performanceMode;
    if (getSettings().reduceFx || !(mode === 'balanced' || mode === 'max')) return;
    const pointer = vertical() ? e.clientY : e.clientX;
    items().forEach((el) => {
      const r = el.getBoundingClientRect();
      const centre = vertical() ? r.top + r.height / 2 : r.left + r.width / 2;
      const d = Math.min(Math.abs(pointer - centre), RADIUS);
      const s = 1 + (MAX_SCALE - 1) * Math.cos((d / RADIUS) * (Math.PI / 2));
      const shift = -(s - 1) * 6;
      el.querySelector('.tile').style.transform = vertical()
        ? `scale(${s.toFixed(3)}) translateX(${shift}px)`
        : `scale(${s.toFixed(3)}) translateY(${shift}px)`;
    });
  };
  const reset = () => items().forEach((el) => {
    el.querySelector('.tile').style.transform = '';
  });
  dock.addEventListener('pointermove', applyMag);
  dock.addEventListener('pointerleave', reset);
  dock.addEventListener('keydown', (e) => {
    const list = items();
    const i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowRight' && i >= 0) list[Math.min(list.length - 1, i + 1)].focus();
    if (e.key === 'ArrowLeft' && i >= 0) list[Math.max(0, i - 1)].focus();
  });
}
