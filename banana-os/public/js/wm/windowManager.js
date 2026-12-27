// Window manager: owns every application window. Responsibilities:
//   - create/close/minimize/restore/maximize windows
//   - drag to move, drag from edges/corner to resize (min size enforced)
//   - snap: drop on left/right screen edge for half-screen, on top edge to maximize
//   - focus stacking and Alt+Tab cycling
// Apps never touch window DOM directly; they receive a small `win` handle.
import { bus } from '../core/bus.js';
import { icon } from '../shell/icons.js';
import { dockReserve } from '../core/appearance.js';

const SNAP_EDGE = 10;
const MIN_W = 360;
const MIN_H = 240;

let uid = 0;

export class WindowManager {
  constructor(container) {
    this.container = container;
    this.windows = [];
    this.z = 3000;
    this.cascade = 0;
    this.preview = document.createElement('div');
    this.preview.className = 'snap-preview';
    this.preview.hidden = true;
    document.getElementById('desktop').appendChild(this.preview);

    window.addEventListener('resize', () => this.windows.forEach((w) => this.clampToArea(w)));
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  /** Screen area for windows: everything except the menu bar and the dock (on any edge). */
  workArea() {
    const r = dockReserve();
    return {
      left: r.left,
      top: r.top,
      width: window.innerWidth - r.left - r.right,
      height: window.innerHeight - r.top - r.bottom,
    };
  }

  list() {
    return this.windows.slice();
  }

  findByApp(appId) {
    return this.windows.filter((w) => w.app.id === appId);
  }

  focused() {
    return this.windows.find((w) => w.focused) || null;
  }

  /**
   * Opens an application window.
   * @param {object} app  { id, name, icon, tone, size?:{w,h}, singleton?:boolean, mount(ctx) }
   * @param {object} opts { title?, size?, state? }
   */
  open(app, opts = {}) {
    if (app.singleton) {
      const existing = this.findByApp(app.id)[0];
      if (existing) {
        this.restore(existing);
        this.focus(existing);
        return existing;
      }
    }
    const id = `win-${++uid}`;
    const el = document.createElement('section');
    el.className = 'win';
    el.id = id;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', opts.title || app.name);
    el.innerHTML = `
      <header class="win-titlebar">
        <div class="win-lights">
          <button class="light close" data-act="close" aria-label="Close"></button>
          <button class="light min" data-act="min" aria-label="Minimize"></button>
          <button class="light max" data-act="max" aria-label="Maximize"></button>
        </div>
        <div class="win-title"><span class="win-title-ico">${icon(app.icon || 'dot', 'icon win-title-icon')}</span><span class="win-title-text"></span></div>
      </header>
      <div class="win-body"></div>
      <div class="win-edge-r"></div><div class="win-edge-b"></div><div class="win-resize"></div>`;

    const size = opts.size || app.size || { w: 880, h: 580 };
    const area = this.workArea();
    this.cascade = (this.cascade + 1) % 8;
    const base = { w: Math.min(size.w, area.width - 40), h: Math.min(size.h, area.height - 40) };
    const win = {
      id,
      app,
      el,
      body: el.querySelector('.win-body'),
      focused: false,
      minimized: false,
      maximized: false,
      snap: null,
      rect: {
        x: area.left + 60 + this.cascade * 26,
        y: area.top + 40 + this.cascade * 26,
        w: Math.max(MIN_W, base.w),
        h: Math.max(MIN_H, base.h),
      },
      prevRect: null,
      instance: null,
      setTitle: (t) => {
        el.querySelector('.win-title-text').textContent = t;
        win.title = t;
      },
      close: () => this.close(win),
      minimize: () => this.minimize(win),
      focus: () => this.focus(win),
    };
    this.clampToArea(win, false);
    win.title = opts.title || app.name;
    el.querySelector('.win-title-text').textContent = win.title;
    el.setAttribute('aria-label', win.title);

    this.container.appendChild(el);
    this.windows.push(win);
    this.bindWindow(win);
    this.applyRect(win);
    this.focus(win);

    const ctx = {
      body: win.body,
      win,
      title: (t) => win.setTitle(t),
      wm: this,
      bus,
      params: opts.params || {},
    };
    if (opts.state && typeof opts.state === 'object') Object.assign(ctx, { state: opts.state });
    try {
      win.instance = app.mount(ctx) || null;
    } catch (err) {
      console.error(err);
      win.body.innerHTML = `<div class="empty"><p>${app.name} could not start.</p><p class="muted">${String(err.message || err)}</p></div>`;
    }
    this.emitChange();
    return win;
  }

  bindWindow(win) {
    const { el } = win;
    el.addEventListener('pointerdown', () => this.focus(win), true);

    el.querySelectorAll('.light').forEach((btn) =>
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = btn.dataset.act;
        if (act === 'close') this.close(win);
        if (act === 'min') this.minimize(win);
        if (act === 'max') this.toggleMaximize(win);
      }),
    );

    const titlebar = el.querySelector('.win-titlebar');
    titlebar.addEventListener('dblclick', (e) => {
      if (e.target.closest('.light')) return;
      this.toggleMaximize(win);
    });
    titlebar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('.light')) return;
      this.startMove(win, e);
    });

    el.querySelector('.win-resize').addEventListener('pointerdown', (e) => this.startResize(win, e, 'both'));
    el.querySelector('.win-edge-r').addEventListener('pointerdown', (e) => this.startResize(win, e, 'x'));
    el.querySelector('.win-edge-b').addEventListener('pointerdown', (e) => this.startResize(win, e, 'y'));
  }

  startMove(win, e) {
    e.preventDefault();
    if (win.maximized || win.snap) {
      const prev = win.prevRect || { ...win.rect, w: Math.min(win.rect.w, 880), h: Math.min(win.rect.h, 580) };
      const ratio = prev.w ? (e.clientX - win.el.getBoundingClientRect().left) / win.el.getBoundingClientRect().width : 0.5;
      win.rect = { ...prev, x: e.clientX - prev.w * ratio, y: e.clientY - 18 };
      win.maximized = false;
      win.snap = null;
      win.el.classList.remove('maximized');
      this.applyRect(win);
    }
    const start = { x: e.clientX, y: e.clientY, rx: win.rect.x, ry: win.rect.y };
    win.el.classList.add('dragging');
    const area = this.workArea();
    let target = null;

    const move = (ev) => {
      win.rect.x = start.rx + (ev.clientX - start.x);
      win.rect.y = Math.max(area.top, start.ry + (ev.clientY - start.y));
      this.applyRect(win);
      target = this.snapTarget(ev.clientX, ev.clientY, area);
      this.showPreview(target, area);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      win.el.classList.remove('dragging');
      this.preview.hidden = true;
      if (target === 'max') this.maximize(win);
      else if (target === 'left' || target === 'right') this.snap(win, target);
      else this.clampToArea(win);
      this.emitChange();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  snapTarget(x, y, area) {
    if (y <= area.top + SNAP_EDGE) return 'max';
    if (x <= SNAP_EDGE) return 'left';
    if (x >= window.innerWidth - SNAP_EDGE) return 'right';
    return null;
  }

  showPreview(target, area) {
    if (!target) {
      this.preview.hidden = true;
      return;
    }
    this.preview.hidden = false;
    const gap = 8;
    const r = target === 'max'
      ? { left: area.left + gap, top: area.top + gap, width: area.width - gap * 2, height: area.height - gap * 2 }
      : target === 'left'
        ? { left: area.left + gap, top: area.top + gap, width: area.width / 2 - gap * 1.5, height: area.height - gap * 2 }
        : { left: area.width / 2 + gap / 2, top: area.top + gap, width: area.width / 2 - gap * 1.5, height: area.height - gap * 2 };
    Object.assign(this.preview.style, {
      left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`,
    });
  }

  startResize(win, e, axis) {
    e.preventDefault();
    e.stopPropagation();
    if (win.maximized) return;
    if (win.snap) win.snap = null;
    const start = { x: e.clientX, y: e.clientY, w: win.rect.w, h: win.rect.h };
    win.el.classList.add('resizing');
    const move = (ev) => {
      if (axis !== 'y') win.rect.w = Math.max(MIN_W, start.w + (ev.clientX - start.x));
      if (axis !== 'x') win.rect.h = Math.max(MIN_H, start.h + (ev.clientY - start.y));
      this.clampToArea(win, false);
      this.applyRect(win);
      bus.emit('win:resized', { id: win.id });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      win.el.classList.remove('resizing');
      this.clampToArea(win);
      win.prevRect = null;
      bus.emit('win:resized', { id: win.id });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  applyRect(win) {
    const s = win.el.style;
    s.left = `${win.rect.x}px`;
    s.top = `${win.rect.y}px`;
    s.width = `${win.rect.w}px`;
    s.height = `${win.rect.h}px`;
  }

  clampToArea(win, apply = true) {
    if (win.maximized) return;
    const area = this.workArea();
    const r = win.rect;
    r.w = Math.min(Math.max(r.w, MIN_W), area.width);
    r.h = Math.min(Math.max(r.h, MIN_H), area.height);
    // A window that fits the work area stays fully visible. A window larger
    // than the area (very small screens) is pinned to the top-left corner.
    r.x = r.w <= area.width ? Math.min(Math.max(r.x, area.left), area.left + area.width - r.w) : area.left;
    r.y = r.h <= area.height ? Math.min(Math.max(r.y, area.top), area.top + area.height - r.h) : area.top;
    if (apply) this.applyRect(win);
  }

  rememberRect(win) {
    if (!win.maximized && !win.snap) win.prevRect = { ...win.rect };
  }

  maximize(win) {
    this.rememberRect(win);
    const area = this.workArea();
    win.maximized = true;
    win.snap = null;
    win.rect = { x: area.left, y: area.top, w: area.width, h: area.height };
    win.el.classList.add('maximized');
    this.applyRect(win);
    this.focus(win);
    this.emitChange();
  }

  toggleMaximize(win) {
    if (win.maximized) this.unmaximize(win);
    else this.maximize(win);
  }

  unmaximize(win) {
    const prev = win.prevRect || { x: 120, y: 80, w: 880, h: 580 };
    win.maximized = false;
    win.el.classList.remove('maximized');
    win.rect = { ...prev };
    this.clampToArea(win);
    this.emitChange();
  }

  snap(win, side) {
    this.rememberRect(win);
    const area = this.workArea();
    const gap = 8;
    win.maximized = false;
    win.el.classList.remove('maximized');
    win.snap = side;
    win.el.classList.add('snapping');
    win.rect = side === 'left'
      ? { x: area.left + gap, y: area.top + gap, w: area.width / 2 - gap * 1.5, h: area.height - gap * 2 }
      : { x: area.width / 2 + gap / 2, y: area.top + gap, w: area.width / 2 - gap * 1.5, h: area.height - gap * 2 };
    this.applyRect(win);
    setTimeout(() => win.el.classList.remove('snapping'), 260);
    this.focus(win);
    this.emitChange();
  }

  minimize(win) {
    win.minimized = true;
    win.el.classList.add('minimized');
    if (win.focused) {
      win.focused = false;
      win.el.classList.remove('focused');
      const next = this.windows.filter((w) => !w.minimized).sort((a, b) => b.z - a.z)[0];
      if (next) this.focus(next);
    }
    this.emitChange();
  }

  restore(win) {
    if (!win.minimized) return;
    win.minimized = false;
    win.el.classList.remove('minimized');
    this.focus(win);
    this.emitChange();
  }

  /** Toggles a window from the dock: restore if hidden, minimize if focused, else focus. */
  toggleFromDock(appId) {
    const wins = this.findByApp(appId);
    if (!wins.length) return null;
    const top = wins.sort((a, b) => b.z - a.z)[0];
    if (top.minimized) this.restore(top);
    else if (top.focused) this.minimize(top);
    else this.focus(top);
    return top;
  }

  focus(win) {
    if (win.minimized) return;
    this.windows.forEach((w) => {
      if (w !== win && w.focused) {
        w.focused = false;
        w.el.classList.remove('focused');
      }
    });
    win.focused = true;
    win.el.classList.add('focused');
    win.z = ++this.z;
    win.el.style.zIndex = String(win.z);
    this.emitChange();
  }

  close(win) {
    const idx = this.windows.indexOf(win);
    if (idx < 0) return;
    this.windows.splice(idx, 1);
    try {
      win.instance?.destroy?.();
    } catch (err) {
      console.error(err);
    }
    win.el.classList.add('closing');
    setTimeout(() => win.el.remove(), 200);
    if (win.focused) {
      const next = this.windows.filter((w) => !w.minimized).sort((a, b) => b.z - a.z)[0];
      if (next) this.focus(next);
    }
    this.emitChange();
  }

  closeApp(appId) {
    this.findByApp(appId).forEach((w) => this.close(w));
  }

  onKey(e) {
    if (e.altKey && e.key === 'Tab') {
      e.preventDefault();
      const visible = this.windows.filter((w) => !w.minimized).sort((a, b) => a.z - b.z);
      if (visible.length > 1) this.focus(visible[0]);
    }
  }

  emitChange() {
    bus.emit('wm:change', this.windows.map((w) => ({
      id: w.id, appId: w.app.id, title: w.title, focused: w.focused, minimized: w.minimized,
    })));
  }
}
