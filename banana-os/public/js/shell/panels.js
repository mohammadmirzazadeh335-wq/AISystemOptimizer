// Control Center (quick toggles, volume, brightness, status), Notification
// Center (history, Do Not Disturb), and toast pop-ups.
import { icon } from './icons.js';
import { bus } from '../core/bus.js';
import { getSettings, setSetting } from '../core/store.js';
import { list, dismiss, clearAll, notifyIcon } from '../core/notify.js';
import { getBattery } from './menubar.js';
import { status as backend } from '../core/api.js';
import { escapeHtml } from '../core/format.js';
import { connectedPads } from '../core/inputs.js';
import { MODES } from '../apps/performance.js';

const panel = document.getElementById('panel');
let openKind = null;
let anchorEl = null;
let audio = null;

export function closePanel() {
  panel.classList.add('hidden');
  openKind = null;
  document.removeEventListener('pointerdown', outside, true);
}

function outside(e) {
  if (!panel.contains(e.target) && !anchorEl?.contains(e.target)) closePanel();
}

export function openPanel(kind) {
  if (openKind === kind) return closePanel();
  openKind = kind;
  render();
  panel.classList.remove('hidden');
  setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
}

/** Short tone so volume changes are audible on the host output. */
function blip(volume) {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = 660;
    gain.gain.value = Math.max(0, volume / 100) * 0.12;
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + 0.09);
  } catch {
    /* no audio output available */
  }
}

function toggleRow(key, title, desc) {
  const on = !!getSettings()[key];
  return `<label class="settings-row" style="margin:0 0 8px">
    <div><div class="t">${title}</div><div class="d">${desc}</div></div>
    <span class="ctrl"><span class="switch"><input type="checkbox" data-toggle="${key}" ${on ? 'checked' : ''}><span></span></span></span></label>`;
}

function controlHtml() {
  const s = getSettings();
  const battery = getBattery();
  const online = navigator.onLine;
  const conn = navigator.connection?.effectiveType;
  const pads = connectedPads();
  const tiles = [
    { id: 'wifi', on: online, icon: 'wifi', t1: 'Network', t2: online ? (conn ? `Connected · ${conn.toUpperCase()}` : 'Connected') : 'Offline' },
    { id: 'bt', on: false, icon: 'bluetooth', t1: 'Bluetooth', t2: navigator.bluetooth ? 'Available in browser' : 'Not exposed by this browser' },
    { id: 'gaming', on: s.performanceMode === 'gaming', icon: 'gamepad', t1: 'Gaming Mode', t2: s.performanceMode === 'gaming' ? 'On · effects paused' : 'Off' },
    { id: 'dnd', on: s.dnd, icon: 'bell', t1: 'Do Not Disturb', t2: s.dnd ? 'Notifications silenced' : 'Off' },
    { id: 'mode', on: s.mode === 'light', icon: 'sun', t1: 'Light mode', t2: s.mode === 'light' ? 'On' : 'Off · dark' },
  ];
  return `
    <h3>Quick settings</h3>
    <div class="cc-grid">
      ${tiles.map((t) => `<button class="cc-tile ${t.on ? 'on' : ''}" data-tile="${t.id}">${icon(t.icon)}<span style="min-width:0"><div class="t1">${t.t1}</div><div class="t2">${escapeHtml(t.t2)}</div></span></button>`).join('')}
    </div>
    <h3 style="margin-top:16px">Power mode</h3>
    <div class="seg" role="group" aria-label="Power mode" style="width:100%">${MODES.map((m) => `<button class="${s.performanceMode === m.id ? 'on' : ''}" data-power="${m.id}" title="${m.name}">${escapeHtml(m.name.split(' ')[0])}</button>`).join('')}</div>
    <h3 style="margin-top:16px">Output</h3>
    <div class="cc-slider">${icon('volume')}<input type="range" min="0" max="100" value="${s.volume}" data-range="volume" aria-label="Volume" /><output>${s.volume}%</output></div>
    <div class="cc-slider">${icon('sun')}<input type="range" min="40" max="100" value="${s.brightness}" data-range="brightness" aria-label="Brightness" /><output>${s.brightness}%</output></div>
    <h3 style="margin-top:16px">System</h3>
    <div class="settings-row" style="margin:0 0 8px"><div class="ctrl" style="margin:0">${icon('battery')}</div><div><div class="t">Battery</div><div class="d">${battery.supported ? `${battery.level}%${battery.charging ? ' · charging' : ''}` : 'Not reported by this browser'}</div></div></div>
    <div class="settings-row" style="margin:0 0 8px"><div class="ctrl" style="margin:0">${icon('joystick')}</div><div><div class="t">Controllers</div><div class="d">${pads.length ? pads.map((p) => escapeHtml(p.id.split('(')[0].trim())).join(', ') : 'No gamepad connected'}</div></div></div>
    <div class="settings-row" style="margin:0"><div class="ctrl" style="margin:0">${icon('network')}</div><div><div class="t">Backend</div><div class="d">${backend.online ? `Connected · v${backend.version}` : 'Standalone (not connected)'}</div></div></div>`;
}

function notifyHtml() {
  const items = list();
  return `
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
      <h3 style="margin:0;flex:1">Notifications</h3>
      <button class="btn small ghost" data-clear ${items.length ? '' : 'disabled'}>Clear all</button>
    </div>
    ${toggleRow('dnd', 'Do Not Disturb', 'Silence pop-up notifications; they are still kept here.')}
    <div style="margin-top:10px">
      ${items.length
        ? items.map((n) => `
          <div class="notif-item" data-id="${n.id}">
            <span class="notif-icon tone-${n.tone}">${notifyIcon(n)}</span>
            <div style="min-width:0;flex:1"><div class="nt">${escapeHtml(n.title)}</div>
              ${n.body ? `<div class="nb">${escapeHtml(n.body)}</div>` : ''}
              <div class="nm">${escapeHtml(n.app)} · ${new Date(n.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</div></div>
            <button class="btn ghost icon-only small x" data-dismiss="${n.id}" aria-label="Dismiss">${icon('close')}</button>
          </div>`).join('')
        : '<div class="notif-empty">No notifications</div>'}
    </div>`;
}

function render() {
  if (openKind === 'control') {
    panel.innerHTML = controlHtml();
    panel.querySelectorAll('[data-tile]').forEach((b) => b.addEventListener('click', () => tile(b.dataset.tile)));
    panel.querySelectorAll('[data-power]').forEach((b) => b.addEventListener('click', () => {
      setSetting('performanceMode', b.dataset.power);
      render();
    }));
    panel.querySelectorAll('[data-range]').forEach((r) => {
      r.addEventListener('input', () => {
        r.nextElementSibling.textContent = `${r.value}%`;
        setSetting(r.dataset.range, Number(r.value));
      });
      if (r.dataset.range === 'volume') r.addEventListener('change', () => blip(Number(r.value)));
    });
  } else if (openKind === 'notify') {
    panel.innerHTML = notifyHtml();
    panel.querySelector('[data-clear]')?.addEventListener('click', () => {
      clearAll();
      render();
    });
    panel.querySelectorAll('[data-dismiss]').forEach((b) =>
      b.addEventListener('click', () => {
        dismiss(Number(b.dataset.dismiss));
        render();
      }),
    );
    panel.querySelector('[data-toggle="dnd"]')?.addEventListener('change', (e) => {
      setSetting('dnd', e.target.checked);
      render();
    });
  }
}

function tile(id) {
  const s = getSettings();
  if (id === 'gaming') setSetting('performanceMode', s.performanceMode === 'gaming' ? 'balanced' : 'gaming');
  if (id === 'dnd') setSetting('dnd', !s.dnd);
  if (id === 'mode') setSetting('mode', s.mode === 'light' ? 'dark' : 'light');
  if (id === 'wifi' || id === 'bt') bus.emit('shell:open-settings', { section: id === 'wifi' ? 'network' : 'bluetooth' });
  render();
}

export function initPanels({ onSettings }) {
  bus.on('store:settings', () => {
    if (openKind === 'control') render();
  });
  bus.on('store:notifications', () => {
    if (openKind === 'notify') render();
  });
  bus.on('notify', () => {
    if (openKind === 'notify') render();
  });
  bus.on('shell:open-settings', (d) => {
    closePanel();
    onSettings(d);
  });
  bus.on('backend:status', () => {
    if (openKind === 'control') render();
  });
  panel.addEventListener('pointerdown', (e) => e.stopPropagation());
  // Keep trying to show the active Wi-Fi/battery state when open.
  setInterval(() => {
    if (openKind === 'control') render();
  }, 4000);
}

/** Toast pop-ups for new notifications. */
export function showToast(item) {
  const host = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span class="notif-icon tone-${item.tone}" style="width:30px;height:30px;border-radius:8px;display:grid;place-items:center;flex:none">${notifyIcon(item)}</span>
    <div style="min-width:0"><div class="nt">${escapeHtml(item.title)}</div>${item.body ? `<div class="nb">${escapeHtml(item.body)}</div>` : ''}</div>`;
  host.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 320);
  }, 4200);
  while (host.children.length > 4) host.firstElementChild.remove();
}

