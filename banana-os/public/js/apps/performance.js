// Performance Center: real metrics from the backend (CPU, RAM, GPU, temperatures,
// disk, network) plus the shell's own frame rate, and the four performance modes.
// Polling only runs while the window is visible, so it does not cost anything
// in the background.
import { icon } from '../shell/icons.js';
import { api, status as backend } from '../core/api.js';
import { bus } from '../core/bus.js';
import { getSettings, setSetting } from '../core/store.js';
import { bytes, rate, percent, celsius, duration, escapeHtml } from '../core/format.js';

export const MODES = [
  { id: 'eco', name: 'Eco', icon: 'sleep', desc: 'Lowest shell work. No blur, no animations, no dock magnification. Metrics refresh every 5 s.', interval: 5000 },
  { id: 'balanced', name: 'Balanced', icon: 'sparkle', desc: 'Default. Full visual effects. Metrics refresh every 2 s.', interval: 2000 },
  { id: 'gaming', name: 'Gaming', icon: 'gamepad', desc: 'Pauses wallpaper animation and dock magnification while you play. Metrics refresh every 5 s.', interval: 5000 },
  { id: 'max', name: 'Maximum Performance', icon: 'chart', desc: 'Every effect on, fastest refresh (1 s). Use when you need the most information.', interval: 1000 },
];

const HISTORY = 60;

export const app = {
  id: 'monitor',
  name: 'Performance Center',
  icon: 'activity',
  tone: 'dark',
  size: { w: 980, h: 640 },
  singleton: true,
  mount(ctx) {
    const { body, title, win } = ctx;
    const hist = { cpu: [], mem: [], gpu: [], disk: [], net: [], fps: [] };
    let sys = null;
    let timer = null;
    let fps = 0;

    body.innerHTML = `
      <div class="app-content" style="padding:18px">
        <div class="row" style="margin-bottom:14px;flex-wrap:wrap;gap:12px">
          <div class="grow"><div class="h1" style="font-size:20px">Performance Center</div>
            <div class="muted" id="pc-sub">Connecting to the backend…</div></div>
          <span class="chip" id="pc-mode"></span>
        </div>
        <div class="mode-grid" id="pc-modes"></div>
        <div id="pc-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px;margin-top:16px"></div>
        <div class="notice" style="margin-top:16px">Modes control the Banana OS shell. CPU scheduling, GPU clocks and process priority for games are applied by the Linux distribution layer (Stage 4). Values shown here are read from this machine; a sensor that this machine does not expose is shown as N/A.</div>
      </div>`;
    title('Performance Center');

    function renderModes() {
      const current = getSettings().performanceMode;
      body.querySelector('#pc-modes').innerHTML = MODES.map((m) => `
        <button class="mode ${m.id === current ? 'on' : ''}" data-mode="${m.id}">
          <div class="row">${icon(m.icon)}<span class="t">${m.name}</span></div>
          <div class="d">${m.desc}</div>
        </button>`).join('');
      body.querySelector('#pc-mode').textContent = `Active: ${MODES.find((m) => m.id === current)?.name}`;
      body.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setSetting('performanceMode', b.dataset.mode)));
    }

    const spark = (id, data, max = 100) => {
      const c = body.querySelector(`#${id}`);
      if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      const w = c.clientWidth;
      const h = c.clientHeight;
      if (c.width !== w * dpr) {
        c.width = w * dpr;
        c.height = h * dpr;
      }
      const g = c.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      if (data.length < 2) return;
      const step = w / (HISTORY - 1);
      const pts = data.map((v, i) => [i * step + (w - (data.length - 1) * step), h - (Math.min(v, max) / max) * (h - 4) - 2]);
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(178,107,255,0.45)');
      grad.addColorStop(1, 'rgba(178,107,255,0)');
      g.beginPath();
      g.moveTo(pts[0][0], h);
      pts.forEach(([x, y]) => g.lineTo(x, y));
      g.lineTo(pts[pts.length - 1][0], h);
      g.closePath();
      g.fillStyle = grad;
      g.fill();
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.strokeStyle = '#ffe135';
      g.lineWidth = 1.6;
      g.stroke();
    };

    function metric(id, label, value, sub, chartKey, chartMax = 100, live = '') {
      return `<div class="metric">
        <div class="lbl">${label}</div>
        <div class="val"><span ${live ? `data-live="${live}"` : ''}>${value}</span>${sub ? `<small>${sub}</small>` : ''}</div>
        ${chartKey ? `<canvas id="${id}" data-chart="${chartKey}" data-max="${chartMax}"></canvas>` : ''}
      </div>`;
    }

    function renderGrid() {
      const el = body.querySelector('#pc-grid');
      const sub = body.querySelector('#pc-sub');
      if (sub) sub.textContent = !backend.online ? 'Backend offline · no live data' : !sys ? 'Waiting for the first sample…' : `Live from ${sys.hostname}`;
      if (!backend.online || !sys) {
        el.innerHTML = `<div class="notice err" style="grid-column:1/-1">${backend.online ? 'Waiting for the first sample…' : 'Metrics need the Banana OS backend. Start it with <code>npm start</code>; this page reconnects automatically.'}</div>
          ${metric('', 'Shell FPS', fps ? `${fps}` : 'N/A', fps ? ' fps' : '', null, 100, 'fps')}`;
        return;
      }
      const diskPct = sys.disk?.total ? (sys.disk.used / sys.disk.total) * 100 : null;
      el.innerHTML = [
        metric('c-cpu', 'CPU usage', percent(sys.cpu.usage, 1), '', 'cpu'),
        metric('c-mem', 'RAM', bytes(sys.memory.used), ` / ${bytes(sys.memory.total)}`, 'mem'),
        metric('c-gpu', 'GPU usage', sys.gpu ? percent(sys.gpu.usage) : 'N/A', sys.gpu ? ` ${sys.gpu.name}` : ' no NVIDIA tool', sys.gpu ? 'gpu' : null),
        metric('', 'GPU temperature', sys.gpu ? celsius(sys.gpu.temperature) : 'N/A', ''),
        metric('', 'CPU temperature', celsius(sys.cpu.temperature), sys.cpu.temperature == null ? ' not exposed' : ''),
        metric('c-disk', 'Disk usage', diskPct == null ? 'N/A' : percent(diskPct, 0), sys.disk ? ` ${bytes(sys.disk.used)} of ${bytes(sys.disk.total)}` : '', 'disk'),
        metric('c-net', 'Network', sys.network ? `↓ ${rate(sys.network.rxRate)}` : 'N/A', sys.network ? ` ↑ ${rate(sys.network.txRate)}` : '', 'net', 0),
        metric('c-fps', 'Shell FPS', fps ? `${fps}` : 'N/A', fps ? ' fps' : '', 'fps', 120, 'fps'),
        metric('', 'Uptime', duration(sys.uptimeSeconds), ` · load ${sys.loadAverage.map((n) => n.toFixed(2)).join(' ')}`, null),
        metric('', 'CPU', `${sys.cpu.cores} cores`, `<div class="muted" style="font-size:11px;margin-top:4px">${escapeHtml(sys.cpu.model)}</div>`, null),
        metric('', 'System', escapeHtml(sys.hostname), `<div class="muted" style="font-size:11px;margin-top:4px">${escapeHtml(sys.platform)} ${escapeHtml(sys.arch)} · ${escapeHtml(sys.release)}</div>`, null),
      ].join('');
      body.querySelector('#pc-sub').textContent = `Live from ${sys.hostname} · updated ${new Date(sys.timestamp).toLocaleTimeString()}`;
      drawAll();
    }

    function drawAll() {
      spark('c-cpu', hist.cpu);
      spark('c-mem', hist.mem);
      spark('c-gpu', hist.gpu);
      spark('c-disk', hist.disk);
      spark('c-net', hist.net, Math.max(1, ...hist.net) * 1.2);
      spark('c-fps', hist.fps, 120);
    }

    function push(arr, v) {
      if (v == null) return;
      arr.push(v);
      if (arr.length > HISTORY) arr.shift();
    }

    async function poll() {
      if (win.minimized || !body.isConnected) return;
      if (!backend.online) {
        sys = null;
        renderGrid();
        return;
      }
      try {
        sys = await api.get('/api/system');
        push(hist.cpu, sys.cpu.usage);
        push(hist.mem, sys.memory.total ? (sys.memory.used / sys.memory.total) * 100 : null);
        push(hist.gpu, sys.gpu?.usage ?? null);
        push(hist.disk, sys.disk?.total ? (sys.disk.used / sys.disk.total) * 100 : null);
        push(hist.net, sys.network ? sys.network.rxRate + sys.network.txRate : null);
        push(hist.fps, fps || null);
        renderGrid();
      } catch {
        sys = null;
        renderGrid();
      }
    }

    function schedule() {
      clearInterval(timer);
      const mode = MODES.find((m) => m.id === getSettings().performanceMode) || MODES[1];
      const interval = mode.id === 'eco' ? 5000 : mode.interval;
      timer = setInterval(poll, interval);
    }

    // Shell FPS, measured from the compositor's frame callbacks.
    let frames = 0;
    let last = performance.now();
    let rafId = 0;
    const count = (now) => {
      frames++;
      if (now - last >= 1000) {
        fps = Math.round((frames * 1000) / (now - last));
        frames = 0;
        last = now;
      }
      rafId = requestAnimationFrame(count);
    };
    rafId = requestAnimationFrame(count);

    const offStore = bus.on('store:settings', () => {
      renderModes();
      schedule();
    });
    const offBackend = bus.on('backend:status', () => poll());
    renderModes();
    schedule();
    poll();
    // The FPS number is updated in place once a second; the grid itself is rebuilt
    // only when new metrics arrive, so the canvases are not recreated every frame.
    const fpsTimer = setInterval(() => {
      if (win.minimized || !body.isConnected) return;
      const el = body.querySelector('[data-live="fps"]');
      if (el) el.textContent = fps ? `${fps}` : 'N/A';
      push(hist.fps, fps || null);
      if (sys) spark('c-fps', hist.fps, 120);
    }, 1000);

    return {
      destroy() {
        clearInterval(timer);
        clearInterval(fpsTimer);
        cancelAnimationFrame(rafId);
        offStore();
        offBackend();
      },
    };
  },
};
