// Menu bar: Banana menu, app name, system status (Wi-Fi, battery, volume),
// clock, and the Control / Notification Center buttons.
import { icon, bananaLogo } from './icons.js';
import { bus } from '../core/bus.js';
import { clock, longDate } from '../core/format.js';
import { getSettings, setSetting } from '../core/store.js';
import { list as notifications } from '../core/notify.js';
import { showContextMenu } from './contextMenu.js';

const battery = { level: null, charging: null, supported: false };

export async function initBattery() {
  if (!navigator.getBattery) return;
  try {
    const b = await navigator.getBattery();
    const upd = () => {
      battery.level = Math.round(b.level * 100);
      battery.charging = b.charging;
      battery.supported = true;
      bus.emit('battery', { ...battery });
    };
    upd();
    b.addEventListener('levelchange', upd);
    b.addEventListener('chargingchange', upd);
  } catch {
    /* Battery API blocked by the browser: status shows N/A */
  }
}

export function getBattery() {
  return { ...battery };
}

export function initMenubar({ launch, lock, logout, openPanel }) {
  const bar = document.getElementById('menubar');
  bar.innerHTML = `
    <button class="mb-item brand" id="mb-brand" aria-label="Banana menu">${bananaLogo('logo')}</button>
    <button class="mb-item"><b id="mb-app">Banana OS</b></button>
    <button class="mb-item" data-menu="file">File</button>
    <button class="mb-item" data-menu="view">View</button>
    <button class="mb-item" data-menu="window">Window</button>
    <div class="mb-spacer"></div>
    <div class="mb-status">
      <span class="mb-item" id="mb-net" title="Network">${icon('wifi')}</span>
      <span class="mb-item" id="mb-bat" title="Battery">${icon('battery')}<span class="mb-battery" id="mb-bat-t">N/A</span></span>
      <button class="mb-item" id="mb-vol" title="Volume">${icon('volume')}</button>
      <button class="mb-item" id="mb-cc" title="Control Center">${icon('control')}</button>
      <button class="mb-item mb-notify" id="mb-nc" title="Notification Center">${icon('bell')}<span class="mb-dot" id="mb-dot" hidden></span></button>
      <button class="mb-item mb-clock" id="mb-clock"></button>
    </div>`;

  const brand = document.getElementById('mb-brand');
  brand.onclick = (e) => {
    const r = brand.getBoundingClientRect();
    showContextMenu(r.left, r.bottom + 4, [
      { label: 'About Banana OS', icon: 'info', action: () => launch('settings', { section: 'about' }) },
      { label: 'System Settings…', icon: 'settings', action: () => launch('settings') },
      { label: 'Performance Center', icon: 'activity', action: () => launch('monitor') },
      { sep: true },
      { label: 'Lock Screen', icon: 'lock', action: lock },
      { label: 'Log Out…', icon: 'power', danger: true, action: logout },
    ]);
    e.stopPropagation();
  };

  bar.querySelector('[data-menu="file"]').onclick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    showContextMenu(r.left, r.bottom + 4, [
      { label: 'New Folder', icon: 'folder', action: () => bus.emit('desktop:new-folder') },
      { label: 'Open File Manager', icon: 'folder', action: () => launch('files') },
      { label: 'Close Window', icon: 'close', kbd: '⌘W', action: () => bus.emit('wm:close-focused') },
    ]);
  };
  bar.querySelector('[data-menu="view"]').onclick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const s = getSettings();
    showContextMenu(r.left, r.bottom + 4, [
      { label: `${s.reduceFx ? '✓ ' : ''}Reduce Visual Effects`, icon: 'eye', action: () => setSetting('reduceFx', !s.reduceFx) },
      { label: `${s.performanceMode === 'gaming' ? '✓ ' : ''}Gaming Mode`, icon: 'gamepad', action: () => setSetting('performanceMode', s.performanceMode === 'gaming' ? 'balanced' : 'gaming') },
      { label: `${s.showFps ? '✓ ' : ''}Show FPS Overlay`, icon: 'fps', action: () => setSetting('showFps', !s.showFps) },
    ]);
  };
  bar.querySelector('[data-menu="window"]').onclick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    showContextMenu(r.left, r.bottom + 4, [
      { label: 'Minimize Focused Window', icon: 'min', action: () => bus.emit('wm:minimize-focused') },
      { label: 'Maximize / Restore', icon: 'max', action: () => bus.emit('wm:maximize-focused') },
      { label: 'Next Window (Alt+Tab)', icon: 'grid', action: () => bus.emit('wm:cycle') },
    ]);
  };

  document.getElementById('mb-vol').onclick = (e) => openPanel('control', e.currentTarget);
  document.getElementById('mb-cc').onclick = (e) => openPanel('control', e.currentTarget);
  document.getElementById('mb-net').onclick = (e) => openPanel('control', e.currentTarget);
  document.getElementById('mb-bat').onclick = (e) => openPanel('control', e.currentTarget);
  document.getElementById('mb-nc').onclick = (e) => openPanel('notify', e.currentTarget);
  document.getElementById('mb-clock').onclick = (e) => openPanel('notify', e.currentTarget);

  const tick = () => {
    document.getElementById('mb-clock').textContent = `${longDate().split(',')[0]}  ${clock()}`;
  };
  tick();
  setInterval(tick, 15000);

  const renderBattery = () => {
    const t = document.getElementById('mb-bat-t');
    if (!battery.supported) {
      t.textContent = 'N/A';
      return;
    }
    t.textContent = `${battery.level}%${battery.charging ? ' ⚡' : ''}`;
  };
  bus.on('battery', renderBattery);

  const renderNet = () => {
    const online = navigator.onLine;
    const el = document.getElementById('mb-net');
    el.style.opacity = online ? '1' : '.45';
    el.title = online ? 'Network: connected' : 'Network: offline';
  };
  window.addEventListener('online', renderNet);
  window.addEventListener('offline', renderNet);
  renderNet();

  const renderVolume = () => {
    const v = getSettings().volume;
    document.getElementById('mb-vol').title = `Volume ${v}%`;
  };
  bus.on('store:settings', () => {
    renderVolume();
    const s = getSettings();
    document.documentElement.style.filter = s.brightness < 100 ? `brightness(${s.brightness / 100})` : '';
  });
  renderVolume();

  const renderNotes = () => {
    const unread = notifications().length;
    document.getElementById('mb-dot').hidden = unread === 0;
  };
  bus.on('notify', renderNotes);
  bus.on('store:notifications', renderNotes);
  renderNotes();

  bus.on('wm:change', (list) => {
    const focused = list.find((w) => w.focused && !w.minimized);
    document.getElementById('mb-app').textContent = focused ? focused.title : 'Banana OS';
  });

}
