// Settings: every section from the specification. Controls change real shell
// state; anything the browser or this build cannot do says so instead of
// pretending to work.
import { icon } from '../shell/icons.js';
import { getSettings, setSetting, read, write } from '../core/store.js';
import { api, checkBackend, status as backend } from '../core/api.js';
import { listUsers, createUser, setPassword, removeUser, avatarInitial, hasCrypto } from '../core/users.js';
import { escapeHtml, bytes, duration } from '../core/format.js';
import { connectedPads } from '../core/inputs.js';
import { getBattery } from '../shell/menubar.js';
import { bus } from '../core/bus.js';
import { prompt, confirm } from '../shell/dialog.js';
import { notify } from '../core/notify.js';
import { WALLPAPERS } from '../core/wallpapers.js';
import { MODES } from './performance.js';
import { ACCENTS, DOCK_SIZES, ICON_SIZES, FONT_FAMILIES, THEME_PRESETS, APPEARANCE_KEYS, customThemes } from '../core/appearance.js';
import { getInstalled } from './installed.js';
import { APPS } from './registry.js';

const ACCENT_LIST = Object.entries(ACCENTS).map(([id, a]) => ({ id, label: a.label, color: a.main }));

const VERSION = '0.1.0';

const SECTIONS = [
  ['appearance', 'Appearance', 'palette'],
  ['desktop', 'Desktop & Dock', 'display'],
  ['startup', 'Startup Apps', 'play'],
  ['display', 'Display', 'display'],
  ['sound', 'Sound', 'volume'],
  ['network', 'Network', 'network'],
  ['bluetooth', 'Bluetooth', 'bluetooth'],
  ['keyboard', 'Keyboard', 'keyboard'],
  ['mouse', 'Mouse', 'mouse'],
  ['controller', 'Controller', 'joystick'],
  ['storage', 'Storage', 'disk'],
  ['power', 'Power', 'power'],
  ['users', 'Users', 'users'],
  ['security', 'Security', 'shield'],
  ['updates', 'Updates', 'update'],
  ['gaming', 'Gaming', 'gamepad'],
  ['android', 'Android', 'android'],
  ['windows', 'Windows Compatibility', 'trophy'],
  ['about', 'About Banana OS', 'info'],
];

const row = (title, desc, ctrl = '') => `
  <div class="settings-row"><div style="min-width:0"><div class="t">${title}</div>${desc ? `<div class="d">${desc}</div>` : ''}</div>${ctrl ? `<div class="ctrl">${ctrl}</div>` : ''}</div>`;
const toggle = (key, checked) => `<label class="switch"><input type="checkbox" data-toggle="${key}" ${checked ? 'checked' : ''}><span></span></label>`;
const pill = (text, cls = 'off') => `<span class="chip ${cls}">${escapeHtml(text)}</span>`;
const group = (title, body) => `<h3 class="h2" style="margin-top:18px">${title}</h3>${body}`;

function matchesTheme(s, values) {
  return Object.entries(values).every(([k, v]) => s[k] === v);
}

export const app = {
  id: 'settings',
  name: 'Settings',
  icon: 'settings',
  tone: 'graphite',
  size: { w: 940, h: 620 },
  singleton: true,
  mount(ctx) {
    const { body, title } = ctx;
    let section = ctx.params?.section || 'appearance';
    let disposers = [];

    body.innerHTML = `
      <div class="app">
        <aside class="app-sidebar" style="width:210px" id="se-nav"></aside>
        <div class="app-main"><div class="app-content" id="se-body" style="padding:20px 24px"></div></div>
      </div>`;
    const nav = body.querySelector('#se-nav');
    const content = body.querySelector('#se-body');

    function renderNav() {
      nav.innerHTML = `<h4>System</h4>${SECTIONS.map(([k, label, ic]) => `<button class="side-item ${section === k ? 'on' : ''}" data-s="${k}">${icon(ic)}<span>${label}</span></button>`).join('')}`;
      nav.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => {
        section = b.dataset.s;
        renderAll();
      }));
    }

    function bindCommon() {
      content.querySelectorAll('[data-toggle]').forEach((el) => el.addEventListener('change', () => {
        setSetting(el.dataset.toggle, el.checked);
        renderAll();
      }));
      content.querySelectorAll('[data-range]').forEach((el) => el.addEventListener('input', () => {
        setSetting(el.dataset.range, Number(el.value));
        el.nextElementSibling.textContent = `${el.value}%`;
      }));
    }

    const sections = {
      appearance() {
        const s = getSettings();
        const seg = (key, options, current) => `<div class="seg" role="group">${Object.entries(options).map(([v, o]) => `<button class="${current === v ? 'on' : ''}" data-set="${key}" data-val="${v}">${escapeHtml(o.label)}</button>`).join('')}</div>`;
        const presetCards = THEME_PRESETS.map((t) => `
          <button class="theme-card ${matchesTheme(s, t.values) ? 'on' : ''}" data-theme="${t.id}">
            <span class="theme-swatch" style="background:linear-gradient(135deg, ${t.swatch[0]} 50%, ${t.swatch[1]} 50%)"></span>
            <span class="t1">${escapeHtml(t.name)}</span><span class="t2">${escapeHtml(t.desc)}</span></button>`).join('');
        const saved = customThemes();
        return `<div class="h1">Appearance</div><p class="muted">Colours, mode and wallpaper for the whole shell. Changes are saved and stay after a restart.</p>
          ${group('Theme manager', `<div class="theme-grid">${presetCards}</div>
            ${saved.length ? `<div class="theme-saved">${saved.map((t) => `<div class="theme-saved-item"><span class="t1">${escapeHtml(t.name)}</span><span class="grow"></span><button class="btn small" data-theme-custom="${t.id}">Apply</button><button class="btn small ghost" data-theme-del="${t.id}" aria-label="Delete theme">${icon('trash')}</button></div>`).join('')}</div>` : ''}
            <div class="row" style="margin-top:10px"><button class="btn small" id="se-theme-save">${icon('save')}Save current look as theme</button></div>`)}
          ${group('Mode', `${row('Colour mode', 'Dark is the Banana OS look. Light keeps the same accents on a bright surface.', seg('mode', { dark: { label: 'Dark' }, light: { label: 'Light' } }, s.mode))}`)}
          ${group('Accent colour', `<div class="swatches">${ACCENT_LIST.map((a) => `<button class="swatch ${s.accent === a.id ? 'on' : ''}" data-accent="${a.id}" title="${a.label}" style="background:${a.color}" aria-label="${a.label}"></button>`).join('')}</div>`)}
          ${group('Wallpaper', `<div class="row" style="flex-wrap:wrap;gap:12px">${Object.entries(WALLPAPERS).map(([k, w]) => `
            <button class="wp-thumb ${s.wallpaper === k ? 'on' : ''}" data-wp="${k}" title="${w.label}"><div class="${w.cls}" style="position:absolute;inset:0;animation:none"></div><span style="position:absolute;left:6px;bottom:4px;font-size:11px;background:rgba(0,0,0,.5);padding:1px 6px;border-radius:6px">${w.label}</span></button>`).join('')}
            ${read('wallpaper.custom', null) ? `<button class="wp-thumb ${s.wallpaper === 'custom' ? 'on' : ''}" data-wp="custom" title="Your picture"><div style="position:absolute;inset:0;background:url('${read('wallpaper.custom', '')}') center/cover"></div><span style="position:absolute;left:6px;bottom:4px;font-size:11px;background:rgba(0,0,0,.5);padding:1px 6px;border-radius:6px">Yours</span></button>` : ''}
          </div>
          <div class="row" style="margin-top:12px;gap:8px"><button class="btn small" id="se-wp-pick">${icon('image')}Choose a picture…</button>${read('wallpaper.custom', null) ? '<button class="btn small ghost" id="se-wp-clear">Remove my picture</button>' : ''}<span class="muted small">PNG, JPEG or WebP up to 2 MB. Stored in this browser.</span></div>`)}
          ${group('Effects', `${row('Reduce visual effects', 'Turns off blur, glow and most animations. Recommended for older computers.', toggle('reduceFx', s.reduceFx))}
            ${row('Window animations', 'Opening and closing animations for windows and menus.', toggle('windowAnimations', s.windowAnimations !== false))}`)}`;
      },
      desktop() {
        const s = getSettings();
        const seg = (key, options, current) => `<div class="seg" role="group">${Object.entries(options).map(([v, o]) => `<button class="${current === v ? 'on' : ''}" data-set="${key}" data-val="${v}">${escapeHtml(o.label)}</button>`).join('')}</div>`;
        return `<div class="h1">Desktop &amp; Dock</div><p class="muted">Where the dock sits, how big things are, and the font. Every change is saved.</p>
          ${group('Dock', `${row('Position', 'The dock can sit at the bottom, or along the left or right edge.', seg('dockPosition', { bottom: { label: 'Bottom' }, left: { label: 'Left' }, right: { label: 'Right' } }, s.dockPosition))}
            ${row('Dock size', 'Scales the dock icons.', seg('dockSize', DOCK_SIZES, s.dockSize))}`)}
          ${group('Desktop', `${row('Desktop icon size', 'Scales the icons on the desktop.', seg('iconSize', ICON_SIZES, s.iconSize))}`)}
          ${group('Text', `${row('Text size in windows', 'Makes text larger or smaller inside app windows. The window frame and menus keep their size.', `<div style="display:flex;gap:10px;align-items:center;width:260px"><input type="range" min="90" max="120" step="5" value="${s.fontScale}" data-range="fontScale" aria-label="Text size"/><output style="min-width:44px">${s.fontScale}%</output></div>`)}
            ${row('Font', 'The typeface used across the shell.', `<select class="field" data-select="fontFamily" aria-label="Font">${Object.entries(FONT_FAMILIES).map(([k, f]) => `<option value="${k}" ${s.fontFamily === k ? 'selected' : ''}>${escapeHtml(f.label)}</option>`).join('')}</select>`)}`)}
          ${group('Reset', row('Restore appearance defaults', 'Sets accent, mode, dock, icons, text and effects back to the Banana defaults. Your wallpaper picture is kept.', '<button class="btn small danger" id="se-reset-look">Restore defaults</button>'))}`;
      },
      startup() {
        const s = getSettings();
        const apps = getInstalled().filter((id) => APPS[id]);
        const chosen = s.startupApps || [];
        return `<div class="h1">Startup Apps</div><p class="muted">Apps that open automatically after you sign in. Only installed apps can be chosen.</p>
          ${group('Open at sign-in', apps.map((id) => row(escapeHtml(APPS[id].name), id === 'store' ? 'Banana Store' : '', `<label class="switch"><input type="checkbox" data-startup="${id}" ${chosen.includes(id) ? 'checked' : ''}><span></span></label>`)).join('') || row('No installed apps', 'Install apps from the Banana Store first.'))}`;
      },
      display() {
        const s = getSettings();
        const dark = matchMedia('(prefers-color-scheme: dark)').matches;
        const p3 = matchMedia('(color-gamut: p3)').matches;
        return `<div class="h1">Display</div><p class="muted">Screen information comes from this browser. Banana OS does not change the monitor's resolution or refresh rate itself; that is done by the Linux distribution layer (Stage 4).</p>
          ${group('Output', `${row('Brightness', 'Dims the whole shell. The monitor itself is controlled by the host.', `<div style="display:flex;gap:10px;align-items:center;width:240px"><input type="range" min="40" max="100" value="${s.brightness}" data-range="brightness"/><output style="min-width:40px">${s.brightness}%</output></div>`)}
            ${row('Screen', `${screen.width} × ${screen.height} · device pixel ratio ${window.devicePixelRatio}`)}
            ${row('Colour gamut', p3 ? 'Display P3 wide gamut available' : 'sRGB')}
            ${row('Colour scheme', `Preferred: ${dark ? 'dark' : 'light'} · Banana OS always uses its dark theme`)}`)}`;
      },
      sound() {
        const s = getSettings();
        return `<div class="h1">Sound</div><p class="muted">Output volume for shell sounds.</p>
          ${group('Output', `${row('Volume', 'Used for shell sound effects.', `<div style="display:flex;gap:10px;align-items:center;width:260px"><input type="range" min="0" max="100" value="${s.volume}" data-range="volume" id="se-vol"/><output style="min-width:40px">${s.volume}%</output></div>`)}
            ${row('Test sound', 'Plays a short tone through the current output device.', '<button class="btn small" id="se-test">Play tone</button>')}
            <div id="se-devices">${row('Output devices', 'Counting audio outputs…')}</div>`)}`;
      },
      network() {
        const c = navigator.connection;
        return `<div class="h1">Network</div><p class="muted">Connection status as seen by the browser and the Banana OS backend.</p>
          ${group('Connection', `${row('Internet', navigator.onLine ? 'Connected' : 'Offline', pill(navigator.onLine ? 'Online' : 'Offline', navigator.onLine ? 'ok' : 'warn'))}
            ${row('Connection type', c ? `${c.effectiveType || 'unknown'}${c.downlink ? ` · ~${c.downlink} Mb/s` : ''}${c.rtt ? ` · ${c.rtt} ms RTT` : ''}` : 'Not reported by this browser')}
            ${row('Wi-Fi networks', 'Scanning for Wi-Fi networks needs the network manager (Stage 4). It is not available from a browser.', pill('Stage 4', 'off'))}
            ${row('Banana OS backend', backend.online ? `Connected · v${backend.version}` : 'Not connected', '<button class="btn small" id="se-check">Check again</button>')}`)}`;
      },
      bluetooth() {
        return `<div class="h1">Bluetooth</div><p class="muted">Pairing and device management need the Bluetooth stack of the Linux system (BlueZ).</p>
          ${group('Status', `${row('Adapter', navigator.bluetooth ? 'Web Bluetooth is available in this browser, but pairing is not managed by Banana OS yet.' : 'This browser does not expose Bluetooth.', pill(navigator.bluetooth ? 'Browser only' : 'Unavailable', 'off'))}`)}`;
      },
      keyboard() {
        const shortcuts = [
          ['Alt + Tab', 'Switch to the next window'],
          ['Ctrl / ⌘ + W', 'Close the focused window'],
          ['Esc', 'Close menus and panels'],
          ['Enter / Backspace / Del / F2', 'File Manager: open, up, delete, rename'],
          ['Ctrl + C / X / V / A', 'File Manager: copy, cut, paste, select all'],
          ['Arrow keys · WASD', 'Games and file lists'],
        ];
        return `<div class="h1">Keyboard</div><p class="muted">Shortcuts that work in this build. Custom key bindings are planned for a later release.</p>
          ${group('Shortcuts', shortcuts.map(([k, d]) => row(`<span class="chip">${escapeHtml(k)}</span>`, d)).join(''))}`;
      },
      mouse() {
        const fine = matchMedia('(pointer: fine)').matches;
        return `<div class="h1">Mouse</div><p class="muted">Pointer behaviour of the shell.</p>
          ${group('Pointer', `${row('Pointer type', fine ? 'Mouse or trackpad (fine pointer)' : 'Touch or coarse pointer')}
            ${row('Drag & drop', 'Drag files between folders, and desktop icons to rearrange them.')}
            ${row('Snap windows', 'Drag a window to the left or right edge for half screen, or to the top edge to maximize.')}`)}`;
      },
      controller() {
        const pads = connectedPads();
        return `<div class="h1">Controller</div><p class="muted">Gamepads that use the standard layout (Xbox, PlayStation, generic) are supported by the games and the shell.</p>
          ${group('Connected controllers', pads.length ? pads.map((p) => row(escapeHtml(p.id.split('(')[0].trim()), `${p.buttons} buttons · ${p.axes} axes`, pill('Connected', 'ok'))).join('') : row('No controller detected', 'Connect a controller and press any button to wake it up.'))}
          ${group('Mapping', `${row('D-pad / left stick', 'Move in menus, games and file lists')}${row('A', 'Confirm · place · reveal')}${row('B', 'Back · flag · pause')}${row('Start', 'Reserved for the game menu')}`)}`;
      },
      storage() {
        return `<div class="h1">Storage</div><p class="muted">Disk usage of the home file system, read from the host.</p><div id="se-storage">${row('Loading…', '')}</div>`;
      },
      power() {
        const b = getBattery();
        const s = getSettings();
        return `<div class="h1">Power</div><p class="muted">Power profiles change the shell's workload. Suspend and shut down are handled by the host system.</p>
          ${group('Battery', row('Battery', b.supported ? `${b.level}%${b.charging ? ' · charging' : ' · on battery'}` : 'Not reported by this browser', pill(b.supported ? 'Live' : 'N/A', b.supported ? 'ok' : 'off')))}
          ${group('Performance profile', `<div class="mode-grid">${MODES.map((m) => `<button class="mode ${s.performanceMode === m.id ? 'on' : ''}" data-mode="${m.id}"><div class="row">${icon(m.icon)}<span class="t">${m.name}</span></div></button>`).join('')}</div>`)}`;
      },
      users() {
        const me = read('session.userId', null);
        const users = listUsers();
        return `<div class="h1">Users</div><p class="muted">Accounts on this device. Passwords are stored salted and hashed.${hasCrypto() ? '' : ' <b style="color:var(--danger)">Open Banana OS over https or localhost to set passwords.</b>'}</p>
          ${group('Accounts', users.map((u) => `<div class="settings-row"><span class="avatar md ${u.color === 'purple' ? 'purple' : ''}">${escapeHtml(avatarInitial(u))}</span><div style="min-width:0"><div class="t">${escapeHtml(u.name)} ${u.id === me ? pill('Signed in', 'neon') : ''}</div><div class="d">${u.hash ? 'Password set' : 'No password'}</div></div>
            <div class="ctrl" style="display:flex;gap:6px"><button class="btn small" data-pw="${u.id}">${u.hash ? 'Change password' : 'Set password'}</button>${u.id !== me && users.length > 1 ? `<button class="btn small danger" data-rm="${u.id}">Remove</button>` : ''}</div></div>`).join(''))}
          <button class="btn primary" id="se-add">${icon('plus')}Add user</button>`;
      },
      security() {
        return `<div class="h1">Security</div><p class="muted">What protects this session today, and what is planned.</p>
          ${group('Active protections', `${row('Account passwords', 'Salted PBKDF2-SHA256 with 150,000 iterations. Plaintext passwords are never stored.', pill('Active', 'ok'))}
            ${row('File access sandbox', 'The File Manager can only reach your home folder and mounted removable media. Paths are resolved and checked on the server, so symlinks cannot escape.', pill('Active', 'ok'))}
            ${row('Lock screen', 'Lock the session. Open windows stay where they are.', '<button class="btn small" id="se-lock">Lock now</button>')}`)}
          ${group('Planned', `${row('Firewall', 'The host firewall manages network access in this build.', pill('Stage 6', 'off'))}
            ${row('Signed secure updates', 'Update packages signed and verified before installation.', pill('Stage 6', 'off'))}
            ${row('Application sandboxing', 'Per-app permissions for Windows and Android software.', pill('Stage 5', 'off'))}
            ${row('System restore', 'Snapshots of the system partition.', pill('Stage 6', 'off'))}`)}`;
      },
      updates() {
        return `<div class="h1">Updates</div><p class="muted">Versions of the parts that run on this computer.</p>
          ${group('Installed', `${row('Banana OS shell', `v${VERSION}`)}
            ${row('Backend service', backend.online ? `v${backend.version} · connected` : 'Not connected')}
            ${row('Update channel', 'No update channel is configured in this build. Updates will be signed (Stage 6).', pill('Not configured', 'off'))}`)}`;
      },
      gaming() {
        const s = getSettings();
        return `<div class="h1">Gaming</div><p class="muted">Options that keep the shell out of the way while you play.</p>
          ${group('Gaming Mode', `${row('Gaming performance profile', 'Pauses wallpaper animation and dock magnification. Metrics refresh less often.', `<select class="field" id="se-gm"><option value="gaming" ${s.performanceMode === 'gaming' ? 'selected' : ''}>On</option><option value="balanced" ${s.performanceMode !== 'gaming' ? 'selected' : ''}>Off</option></select>`)}
            ${row('Show shell FPS', 'Small frame-rate counter in the corner of the screen.', toggle('showFps', s.showFps))}
            ${row('Do Not Disturb', 'Hide pop-up notifications while you play. They are still kept in the Notification Center.', toggle('dnd', s.dnd))}`)}
          ${group('Game library', row('Games', 'Open the Game Center to manage your library.', '<button class="btn small" id="se-games">Open Game Center</button>'))}`;
      },
      android() {
        return `<div class="h1">Android</div><p class="muted">Banana Droid runs Android apps (APK) through Waydroid on Linux.</p>
          ${group('Status', row('Banana Droid (Waydroid)', 'Not part of this build. The Waydroid container needs Linux kernel support and is planned for Stage 5.', pill('Stage 5', 'off')))}`;
      },
      windows() {
        return `<div class="h1">Windows Compatibility</div><p class="muted">Running Windows programs (EXE) needs Wine and Proton, with DXVK and VKD3D-Proton for graphics.</p>
          ${group('Status', `${row('Wine / Proton runtime', 'Not bundled in this build. EXE files are not launched.', pill('Stage 5', 'off'))}
            ${row('Game compatibility', 'Each game is only listed as compatible after it has been tested on a real machine. No compatibility is promised before that.')}`)}`;
      },
      about() {
        const ua = navigator.userAgent;
        return `<div class="h1">About Banana OS</div>
          <div class="card" style="display:flex;align-items:center;gap:16px;margin:12px 0 18px">
            <div class="badge tone-banana" style="width:64px;height:64px;border-radius:18px;display:grid;place-items:center">${icon('sparkle', 'icon lg')}</div>
            <div><div class="h2" style="margin:0">Banana OS ${VERSION}</div><div class="muted">Play Beyond Limits.</div></div>
          </div>
          <dl class="kv">
            <dt>Stage</dt><dd>1 · Desktop shell (this release)</dd>
            <dt>Backend</dt><dd>${backend.online ? `Connected · v${backend.version}` : 'Not connected'}</dd>
            <dt>Browser</dt><dd>${escapeHtml(ua)}</dd>
            <dt>Session time</dt><dd>${duration(performance.now() / 1000)}</dd>
          </dl>
          ${group('Architecture', `<p class="muted" style="line-height:1.6">Shell (JavaScript modules) → window manager and services → Banana OS backend (Node.js, sandboxed file access, real metrics) → Linux distribution, Wayland, Wine/Proton and Waydroid in later stages. See <b>banana-os/docs/ARCHITECTURE.md</b>.</p>`)}`;
      },
    };

    async function fillDynamic() {
      if (section === 'sound') {
        try {
          const devs = await navigator.mediaDevices.enumerateDevices();
          const outs = devs.filter((d) => d.kind === 'audiooutput').length;
          const el = content.querySelector('#se-devices');
          if (el) el.innerHTML = row('Output devices', `${outs} audio output${outs === 1 ? '' : 's'} visible to the browser`);
        } catch {
          /* unavailable */
        }
      }
      if (section === 'storage') {
        const el = content.querySelector('#se-storage');
        if (!el) return;
        if (!backend.online) {
          el.innerHTML = row('Not connected', 'Disk information comes from the backend.');
          return;
        }
        try {
          const sys = await api.get('/api/system');
          const roots = (await api.get('/api/fs/roots')).roots;
          if (!content.querySelector('#se-storage')) return;
          const d = sys.disk;
          content.querySelector('#se-storage').innerHTML = `${d ? `<div class="settings-row" style="display:block"><div class="t" style="margin-bottom:8px">${escapeHtml(d.path)}</div><div class="bar"><i style="width:${(d.used / d.total) * 100}%"></i></div><div class="d" style="margin-top:8px">${bytes(d.used)} used · ${bytes(d.free)} free · ${bytes(d.total)} total</div></div>` : row('Disk', 'Not readable')}
            ${group('Locations', roots.map((r) => row(escapeHtml(r.label), escapeHtml(r.path))).join(''))}`;
        } catch (err) {
          el.innerHTML = row('Error', escapeHtml(err.message));
        }
      }
    }

    function bindSection() {
      bindCommon();
      content.querySelectorAll('[data-accent]').forEach((b) => b.addEventListener('click', () => setSetting('accent', b.dataset.accent)));
      content.querySelectorAll('[data-set]').forEach((b) => b.addEventListener('click', () => setSetting(b.dataset.set, b.dataset.val)));
      content.querySelectorAll('[data-select]').forEach((el) => el.addEventListener('change', () => setSetting(el.dataset.select, el.value)));
      content.querySelectorAll('[data-startup]').forEach((el) => el.addEventListener('change', () => {
        const cur = getSettings().startupApps || [];
        const next = el.checked ? [...new Set([...cur, el.dataset.startup])] : cur.filter((x) => x !== el.dataset.startup);
        setSetting('startupApps', next);
      }));
      content.querySelectorAll('[data-theme]').forEach((b) => b.addEventListener('click', () => applyTheme(THEME_PRESETS.find((t) => t.id === b.dataset.theme)?.values)));
      content.querySelectorAll('[data-theme-custom]').forEach((b) => b.addEventListener('click', () => applyTheme(customThemes().find((t) => t.id === b.dataset.themeCustom)?.values)));
      content.querySelectorAll('[data-theme-del]').forEach((b) => b.addEventListener('click', () => {
        write('themes.custom', customThemes().filter((t) => t.id !== b.dataset.themeDel));
        renderAll();
      }));
      content.querySelector('#se-theme-save')?.addEventListener('click', async () => {
        const name = await prompt({ title: 'Save theme', placeholder: 'Theme name', confirmLabel: 'Save' });
        if (!name || !name.trim()) return;
        const s = getSettings();
        const values = Object.fromEntries(APPEARANCE_KEYS.map((k) => [k, s[k]]));
        write('themes.custom', [...customThemes(), { id: `t_${Date.now().toString(36)}`, name: name.trim().slice(0, 40), values }]);
        notify({ title: 'Theme saved', body: name.trim(), icon: 'palette' });
        renderAll();
      });
      content.querySelector('#se-wp-pick')?.addEventListener('click', pickWallpaper);
      content.querySelector('#se-wp-clear')?.addEventListener('click', () => {
        write('wallpaper.custom', null);
        if (getSettings().wallpaper === 'custom') setSetting('wallpaper', 'nebula');
        renderAll();
      });
      content.querySelector('#se-reset-look')?.addEventListener('click', async () => {
        if (!(await confirm({ title: 'Restore defaults?', message: 'The accent, mode, dock, icon size, text size and effects return to their defaults.', confirmLabel: 'Restore' }))) return;
        const defaults = { mode: 'dark', accent: 'banana', wallpaper: 'nebula', dockPosition: 'bottom', dockSize: 'medium', iconSize: 'medium', fontScale: 100, fontFamily: 'system', windowAnimations: true, reduceFx: false };
        write('settings', { ...getSettings(), ...defaults });
        renderAll();
      });
      content.querySelectorAll('[data-wp]').forEach((b) => b.addEventListener('click', () => setSetting('wallpaper', b.dataset.wp)));
      content.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setSetting('performanceMode', b.dataset.mode)));
      content.querySelector('#se-vol')?.addEventListener('change', (e) => tone(Number(e.target.value)));
      content.querySelector('#se-test')?.addEventListener('click', () => tone(getSettings().volume));
      content.querySelector('#se-check')?.addEventListener('click', async () => {
        await checkBackend();
        renderAll();
      });
      content.querySelector('#se-lock')?.addEventListener('click', () => bus.emit('shell:lock'));
      content.querySelector('#se-games')?.addEventListener('click', () => bus.emit('app:launch', { id: 'games' }));
      content.querySelector('#se-gm')?.addEventListener('change', (e) => setSetting('performanceMode', e.target.value));
      content.querySelectorAll('[data-pw]').forEach((b) => b.addEventListener('click', async () => {
        const u = listUsers().find((x) => x.id === b.dataset.pw);
        if (!hasCrypto()) return notify({ title: 'Secure context required', body: 'Open Banana OS over https or localhost to set passwords.', tone: 'gold', icon: 'lock' });
        const p1 = await prompt({ title: `Password for ${u.name}`, placeholder: 'New password (min. 4 characters)', type: 'password', confirmLabel: 'Save' });
        if (p1 === null) return;
        try {
          await setPassword(u.id, p1);
          notify({ title: 'Password updated', body: u.name, icon: 'lock' });
          renderAll();
        } catch (err) {
          notify({ title: 'Password not changed', body: err.message, icon: 'lock', tone: 'gold' });
        }
      }));
      content.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', async () => {
        const u = listUsers().find((x) => x.id === b.dataset.rm);
        if (!(await confirm({ title: `Remove ${u.name}?`, message: 'This removes the account from this device. Files in their home folder are not deleted.', confirmLabel: 'Remove', danger: true }))) return;
        removeUser(u.id);
        renderAll();
      }));
      content.querySelector('#se-add')?.addEventListener('click', async () => {
        const name = await prompt({ title: 'New user', placeholder: 'Name', confirmLabel: 'Next' });
        if (!name) return;
        const pw = await prompt({ title: `Password for ${name}`, message: 'At least 4 characters. The password protects this account at the login screen.', type: 'password', placeholder: 'Password', confirmLabel: 'Create' });
        if (pw === null) return;
        try {
          await createUser(name, pw);
          notify({ title: 'User added', body: name, icon: 'users' });
          renderAll();
        } catch (err) {
          notify({ title: 'Not added', body: err.message, icon: 'users', tone: 'gold' });
        }
      });
    }

    function applyTheme(values) {
      if (!values) return;
      write('settings', { ...getSettings(), ...values });
      notify({ title: 'Theme applied', body: 'The look has been updated.', icon: 'palette' });
    }

    /** Reads an image chosen by the user and stores it as the custom wallpaper. */
    function pickWallpaper() {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/png,image/jpeg,image/webp';
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) return;
        if (file.size > 2 * 1024 * 1024) {
          notify({ title: 'Picture too large', body: 'Choose an image up to 2 MB.', icon: 'image', tone: 'gold' });
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          write('wallpaper.custom', String(reader.result));
          setSetting('wallpaper', 'custom');
          notify({ title: 'Wallpaper set', body: file.name, icon: 'image' });
        };
        reader.readAsDataURL(file);
      };
      input.click();
    }

    function tone(volume) {
      try {
        const ac = new (window.AudioContext || window.webkitAudioContext)();
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.frequency.value = 660;
        g.gain.value = (volume / 100) * 0.12;
        o.connect(g).connect(ac.destination);
        o.start();
        o.stop(ac.currentTime + 0.12);
      } catch {
        notify({ title: 'No audio output', body: 'The browser could not start audio.', icon: 'volume', tone: 'gold' });
      }
    }

    function renderAll() {
      disposers.forEach((d) => d());
      disposers = [];
      renderNav();
      content.innerHTML = (sections[section] || sections.appearance)();
      bindSection();
      fillDynamic();
    }

    title('Settings');
    disposers.push(bus.on('store:settings', () => {
      // Only re-render sections that display current settings values.
      if (['appearance', 'desktop', 'startup', 'display', 'sound', 'power', 'gaming'].includes(section)) renderAll();
    }));
    renderAll();
    return {
      destroy() {
        disposers.forEach((d) => d());
      },
    };
  },
};

