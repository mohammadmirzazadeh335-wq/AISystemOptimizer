// Startup sequence: logo -> boot animation with real hardware log -> loading ->
// user selection -> password login (or first-run account setup) -> desktop.
import { bananaLogo, icon } from './icons.js';
import { api, status } from '../core/api.js';
import { listUsers, createUser, getUser, verifyPassword, avatarInitial, hasCrypto } from '../core/users.js';
import { clock, longDate, escapeHtml } from '../core/format.js';
import { getSettings, setSetting } from '../core/store.js';
import { bus } from '../core/bus.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function runStartup() {
  const boot = document.getElementById('boot');
  boot.innerHTML = `
    <div class="boot-anim-ring"></div><div class="boot-anim-ring r2"></div>
    <div class="boot-stage" data-stage="logo">
      ${bananaLogo('boot-logo', { animated: true })}
    </div>
    <div class="boot-stage" data-stage="boot">
      <div class="boot-title">BANANA <b>OS</b></div>
      <div class="boot-log" id="boot-log"></div>
      <div class="boot-progress"><i id="boot-bar"></i></div>
    </div>`;
  const stage = (name) => boot.querySelectorAll('.boot-stage').forEach((s) => s.classList.toggle('active', s.dataset.stage === name));
  const log = document.getElementById('boot-log');
  const bar = document.getElementById('boot-bar');
  const line = async (text, cls = '') => {
    const d = document.createElement('div');
    d.className = cls;
    d.textContent = text;
    log.appendChild(d);
    await sleep(160);
  };

  return (async () => {
    stage('logo');
    await sleep(2200);
    stage('boot');
    bar.style.width = '8%';

    await line('[  OK  ] Banana OS shell initialised', 'ok');
    const health = await api.get('/api/health').then(() => true).catch(() => false);
    status.online = health;
    bar.style.width = '24%';
    if (health) {
      await line('[  OK  ] Backend connected: real system services available', 'ok');
    } else {
      await line('[ WARN ] Backend unreachable: running standalone (no host file access, no live metrics)', 'warn');
    }

    let sys = null;
    if (health) {
      try {
        sys = await api.get('/api/system');
      } catch {
        sys = null;
      }
    }
    bar.style.width = '42%';
    const cores = sys?.cpu?.cores ?? navigator.hardwareConcurrency ?? null;
    const cpuName = sys?.cpu?.model;
    await line(`[  OK  ] CPU: ${cpuName ? `${cpuName} · ` : ''}${cores ?? 'unknown'} logical cores`, 'ok');
    const memGb = sys?.memory ? (sys.memory.total / 1024 ** 3).toFixed(1) : (navigator.deviceMemory ? `≈${navigator.deviceMemory}` : null);
    await line(`[  OK  ] Memory: ${memGb ? `${memGb} GB` : 'not reported by this browser'}`, memGb ? 'ok' : 'warn');
    await line(`[  OK  ] Display: ${window.innerWidth}×${window.innerHeight} @ ${window.devicePixelRatio}×`, 'ok');
    bar.style.width = '64%';
    await line(`[  OK  ] GPU: ${sys?.gpu ? sys.gpu.name : 'no NVIDIA driver tool found (GPU metrics unavailable)'}`, sys?.gpu ? 'ok' : 'warn');
    await line(`[  OK  ] Hostname: ${sys?.hostname || 'browser session'}`, 'ok');
    bar.style.width = '82%';
    await line('[  ..  ] Loading window manager, dock and services', '');
    bar.style.width = '96%';
    await line('[  OK  ] Desktop ready', 'ok');
    bar.style.width = '100%';
    await sleep(700);

    boot.classList.add('done');
    setTimeout(() => boot.remove(), 900);
  })();
}

/* ---------- Login ---------- */

export function showLogin({ onLogin, lockedUserId = null }) {
  const root = document.getElementById('login');
  root.classList.add('show');
  root.innerHTML = `
    <div class="login-clock"><div class="time" id="lg-time"></div><div class="date" id="lg-date"></div></div>
    <div class="login-card" id="lg-card"></div>
    <div class="login-bottom">
      <button class="btn ghost small" id="lg-access" title="Reduce visual effects">${icon('eye')}<span>Accessibility</span></button>
      <button class="btn ghost small" id="lg-power" title="Shut down is handled by the host system in this build">${icon('power')}<span>Power</span></button>
    </div>`;

  const tick = () => {
    const d = new Date();
    document.getElementById('lg-time').textContent = clock(d);
    document.getElementById('lg-date').textContent = longDate(d);
  };
  tick();
  const timer = setInterval(tick, 1000);

  const card = document.getElementById('lg-card');
  const users = listUsers();
  const finish = (user) => {
    clearInterval(timer);
    root.classList.remove('show');
    onLogin(user);
  };

  document.getElementById('lg-access').onclick = () => {
    const on = !getSettings().reduceFx;
    setSetting('reduceFx', on);
    document.documentElement.classList.toggle('reduce-fx', on);
  };
  document.getElementById('lg-power').onclick = () => {
    card.innerHTML = `<div class="login-hint">Power actions are provided by the host computer in this build. Close the browser tab to leave Banana OS.</div>`;
  };

  if (users.length === 0) return renderSetup(card, finish);
  if (lockedUserId) {
    const u = getUser(lockedUserId) || users[0];
    return renderPassword(card, u, users, finish);
  }
  renderUserPick(card, users, finish);
}

function renderUserPick(card, users, finish) {
  card.innerHTML = `
    <div class="login-hint" style="font-size:14px;color:var(--text)">Choose an account</div>
    <div class="login-users">
      ${users
        .map((u) => `<button class="user-tile" data-id="${u.id}">
          <span class="avatar ${u.color === 'purple' ? 'purple' : ''}">${escapeHtml(avatarInitial(u))}</span>
          <span>${escapeHtml(u.name)}</span>
          ${u.hash ? '' : '<span class="muted" style="font-size:11px">no password</span>'}
        </button>`)
        .join('')}
    </div>`;
  card.querySelectorAll('.user-tile').forEach((b) =>
    b.addEventListener('click', () => renderPassword(card, getUser(b.dataset.id), users, finish)),
  );
}

function renderPassword(card, user, users, finish) {
  card.innerHTML = `
    <span class="avatar ${user.color === 'purple' ? 'purple' : ''}">${escapeHtml(avatarInitial(user))}</span>
    <div class="login-name">${escapeHtml(user.name)}</div>
    <form class="login-form" id="lg-form" autocomplete="off">
      <input class="field" id="lg-pass" type="password" placeholder="${user.hash ? 'Password' : 'No password set - press Enter'}" ${user.hash ? '' : ''} />
      <button class="btn primary icon-only" type="submit" aria-label="Log in">${icon('right')}</button>
    </form>
    <div class="login-hint" id="lg-hint">${user.hash && !hasCrypto() ? 'Password checks need a secure context (https or localhost).' : ''}</div>
    <div style="display:flex;gap:8px">
      ${users.length > 1 ? '<button class="btn ghost small" id="lg-back">Switch user</button>' : ''}
    </div>`;
  const input = card.querySelector('#lg-pass');
  const hint = card.querySelector('#lg-hint');
  setTimeout(() => input.focus(), 50);
  card.querySelector('#lg-back')?.addEventListener('click', () => renderUserPick(card, users, finish));
  card.querySelector('#lg-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (user.hash && !hasCrypto()) {
      hint.textContent = 'Open Banana OS over https or localhost to verify this password.';
      hint.className = 'login-hint err';
      return;
    }
    const ok = await verifyPassword(user, input.value);
    if (ok) {
      finish(user);
    } else {
      hint.textContent = 'Incorrect password. Try again.';
      hint.className = 'login-hint err';
      input.value = '';
      card.querySelector('.login-form').classList.remove('shake');
      void card.querySelector('.login-form').offsetWidth;
      card.querySelector('.login-form').classList.add('shake');
      input.focus();
    }
  });
}

function renderSetup(card, finish) {
  card.innerHTML = `
    ${bananaLogo('logo', {}).replace('class="logo"', 'class="logo" style="width:64px;height:64px"')}
    <div class="login-name">Welcome to Banana OS</div>
    <div class="login-hint" style="color:var(--text-2)">Create your account. The password is stored salted and hashed on this device.</div>
    <form class="stack" id="lg-setup" style="width:300px" autocomplete="off">
      <input class="field" id="su-name" placeholder="Your name" maxlength="32" required />
      <input class="field" id="su-pass" type="password" placeholder="Password (min. 4 characters)" required />
      <input class="field" id="su-pass2" type="password" placeholder="Confirm password" required />
      <button class="btn primary" type="submit">Create account</button>
    </form>
    <div class="login-hint" id="su-hint"></div>`;
  const hint = card.querySelector('#su-hint');
  card.querySelector('#lg-setup').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = card.querySelector('#su-name').value;
    const p1 = card.querySelector('#su-pass').value;
    const p2 = card.querySelector('#su-pass2').value;
    if (!hasCrypto()) {
      hint.textContent = 'Account creation needs a secure context (https or localhost).';
      hint.className = 'login-hint err';
      return;
    }
    if (p1 !== p2) {
      hint.textContent = 'Passwords do not match.';
      hint.className = 'login-hint err';
      return;
    }
    if (p1.length < 4) {
      hint.textContent = 'Password must be at least 4 characters.';
      hint.className = 'login-hint err';
      return;
    }
    try {
      const user = await createUser(name, p1);
      bus.emit('user:created', user);
      finish(user);
    } catch (err) {
      hint.textContent = err.message;
      hint.className = 'login-hint err';
    }
  });
}
