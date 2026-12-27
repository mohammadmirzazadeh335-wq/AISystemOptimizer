// Banana OS entry point. Orchestrates startup, login, the desktop session and
// the global shell services (settings application, shortcuts, backend status).
import { bus } from './core/bus.js';
import { getSettings, read, write } from './core/store.js';
import { checkBackend } from './core/api.js';
import { startGamepadRouting } from './core/inputs.js';
import { notify } from './core/notify.js';
import { WindowManager } from './wm/windowManager.js';
import { runStartup, showLogin } from './shell/boot.js';
import { initDesktop, newFolder } from './shell/desktop.js';
import { initDock } from './shell/dock.js';
import { initMenubar, initBattery } from './shell/menubar.js';
import { initPanels, openPanel, showToast } from './shell/panels.js';
import { APPS } from './apps/registry.js';
import { isInstalled, install, uninstall } from './apps/installed.js';

const root = document.documentElement;
let wm = null;
let currentUser = null;

const ACCENTS = {
  banana: ['#ffe135', '#e8b923'],
  gold: ['#ffd36b', '#c48a12'],
  purple: ['#c9a2ff', '#7c3aed'],
  mint: ['#8af5c4', '#2fb27a'],
};

/** Applies persisted settings to the document. Called on boot and on every change. */
function applySettings() {
  const s = getSettings();
  const [a, b] = ACCENTS[s.accent] || ACCENTS.banana;
  root.style.setProperty('--banana', a);
  root.style.setProperty('--gold', b);
  root.style.setProperty('--accent', a);
  const eco = s.performanceMode === 'eco';
  root.classList.toggle('reduce-fx', !!s.reduceFx || eco);
  root.classList.toggle('gaming', s.performanceMode === 'gaming');
  document.getElementById('fps-overlay').hidden = !s.showFps;
}

function launch(appId, params) {
  const app = APPS[appId];
  if (!app) return;
  if (!isInstalled(appId)) {
    notify({ title: `${app.name} is not installed`, body: 'Install it from the Store.', icon: 'store', tone: 'gold' });
    return;
  }
  wm.open(app, { params });
}

function uninstallApp(id) {
  try {
    uninstall(id);
    notify({ title: `${APPS[id].name} removed`, body: 'It was removed from the dock and desktop.', icon: 'trash' });
  } catch (err) {
    notify({ title: 'Cannot remove', body: err.message, icon: 'lock', tone: 'gold' });
  }
}

function startSession(user) {
  currentUser = user;
  write('session.userId', user.id);
  document.getElementById('desktop').classList.add('show');
  const lastSession = read('session.last', null);
  if (!lastSession) {
    notify({ title: `Welcome, ${user.name}`, body: 'Play Beyond Limits.', icon: 'sparkle' });
  } else {
    notify({ title: `Signed in as ${user.name}`, body: `Last session: ${new Date(lastSession).toLocaleString()}`, icon: 'user' });
  }
  write('session.last', new Date().toISOString());
}

function lock() {
  closeAllPanels();
  showLogin({
    lockedUserId: currentUser?.id,
    onLogin: (u) => {
      currentUser = u;
      write('session.userId', u.id);
      notify({ title: 'Screen unlocked', body: u.name, icon: 'lock' });
    },
  });
}

function logout() {
  wm.list().forEach((w) => wm.close(w));
  currentUser = null;
  document.getElementById('desktop').classList.remove('show');
  showLogin({ onLogin: startSession });
}

function closeAllPanels() {
  document.getElementById('panel').classList.add('hidden');
}

function wireShellEvents() {
  bus.on('app:launch', ({ id, params }) => launch(id, params));
  bus.on('toast', showToast);
  bus.on('wm:close-focused', () => wm.focused() && wm.close(wm.focused()));
  bus.on('wm:minimize-focused', () => wm.focused() && wm.minimize(wm.focused()));
  bus.on('wm:maximize-focused', () => wm.focused() && wm.toggleMaximize(wm.focused()));
  bus.on('wm:cycle', () => {
    const list = wm.list().filter((w) => !w.minimized).sort((a, b) => a.z - b.z);
    if (list.length > 1) wm.focus(list[0]);
  });
  bus.on('desktop:new-folder', () => newFolder());
  bus.on('shell:open-settings', (d) => launch('settings', d));
  bus.on('shell:lock', lock);
  bus.on('wm:close-app-request', (id) => wm.closeApp(id));
  bus.on('store:settings', applySettings);
  bus.on('backend:status', (s) => {
    notify({
      title: s.online ? 'Backend connected' : 'Backend disconnected',
      body: s.online ? `Banana OS services v${s.version} are reachable.` : 'Host file access and live metrics are unavailable.',
      icon: 'network',
      tone: s.online ? 'banana' : 'gold',
      app: 'System',
    });
  });

  // Global shortcuts.
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'w' && wm.focused() && !isTyping(e)) {
      e.preventDefault();
      wm.close(wm.focused());
    }
    if (e.key === 'Escape') closeAllPanels();
  });
  // Suppress the browser context menu outside text fields so shell menus are used.
  document.addEventListener('contextmenu', (e) => {
    if (!isTyping(e) && !e.target.closest('.ctx')) e.preventDefault();
  });
}

function isTyping(e) {
  return !!e.target.closest?.('input, textarea, [contenteditable="true"]');
}

function startFpsOverlay() {
  const el = document.getElementById('fps-overlay');
  let frames = 0;
  let last = performance.now();
  const loop = (now) => {
    frames += 1;
    if (now - last >= 500) {
      const fps = Math.round((frames * 1000) / (now - last));
      el.textContent = `Shell ${fps} FPS`;
      el.dataset.fps = String(fps);
      frames = 0;
      last = now;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

async function main() {
  applySettings();
  startGamepadRouting();
  startFpsOverlay();
  wireShellEvents();

  await runStartup();

  wm = new WindowManager(document.getElementById('windows'));
  initDesktop({ wm, launch });
  initDock({ launch, wm, closeApp: (id) => wm.closeApp(id), uninstallApp });
  initMenubar({ launch, lock, logout, openPanel });
  initPanels({ onSettings: (d) => launch('settings', d) });
  initBattery();

  // Backend connectivity: check now and every 15 s.
  await checkBackend();
  setInterval(checkBackend, 15000);

  showLogin({ onLogin: startSession });
}

main().catch((err) => {
  console.error(err);
  document.getElementById('boot').innerHTML = `<div class="empty"><p>Banana OS failed to start.</p><p class="muted">${String(err.message || err)}</p></div>`;
});
