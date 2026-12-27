// Context menus. showContextMenu(x, y, items) renders a glass menu at the pointer.
// items: [{ label, icon?, action?, disabled?, danger? }] or { sep: true }.
import { icon } from './icons.js';
import { escapeHtml } from '../core/format.js';

let current = null;

export function closeContextMenu() {
  if (!current) return;
  current.el.remove();
  document.removeEventListener('pointerdown', current.onDown, true);
  document.removeEventListener('keydown', current.onKey, true);
  window.removeEventListener('blur', current.close);
  current = null;
}

export function showContextMenu(x, y, items) {
  closeContextMenu();
  const el = document.createElement('div');
  el.className = 'ctx';
  el.setAttribute('role', 'menu');
  el.innerHTML = items
    .map((it, i) => {
      if (it.sep) return '<hr />';
      return `<button role="menuitem" data-i="${i}" ${it.disabled ? 'disabled' : ''} class="${it.danger ? 'danger' : ''}">
        ${it.icon ? icon(it.icon) : ''}<span>${escapeHtml(it.label)}</span>${it.kbd ? `<span class="kbd">${escapeHtml(it.kbd)}</span>` : ''}</button>`;
    })
    .join('');
  document.body.appendChild(el);

  // Keep the menu on screen.
  const r = el.getBoundingClientRect();
  el.style.left = `${Math.min(x, window.innerWidth - r.width - 8)}px`;
  el.style.top = `${Math.min(y, window.innerHeight - r.height - 8)}px`;

  el.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-i]');
    if (!btn || btn.disabled) return;
    const item = items[Number(btn.dataset.i)];
    closeContextMenu();
    item.action?.();
  });

  const onDown = (e) => {
    if (!el.contains(e.target)) closeContextMenu();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') closeContextMenu();
  };
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('blur', closeContextMenu);
  current = { el, onDown, onKey, close: closeContextMenu };
}
