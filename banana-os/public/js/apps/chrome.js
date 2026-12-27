// Chrome Launcher: starts Google Chrome or Chromium from this machine when the
// backend finds one on PATH. If no browser is installed, the window says so and
// shows what to install; nothing is downloaded or faked.
import { icon } from '../shell/icons.js';
import { api, checkBackend, status as backend } from '../core/api.js';
import { escapeHtml } from '../core/format.js';
import { notify } from '../core/notify.js';

export const app = {
  id: 'chrome',
  name: 'Chrome Launcher',
  icon: 'chrome',
  tone: 'graphite',
  size: { w: 620, h: 420 },
  singleton: true,
  mount(ctx) {
    const { body, title } = ctx;
    title('Chrome Launcher');
    let info = null;
    let disposed = false;

    body.innerHTML = `
      <div class="app-content tool">
        <div class="tool-head">
          <div class="h1" style="font-size:20px">Chrome Launcher</div>
          <div class="muted">Starts the web browser installed on this computer. Banana OS does not bundle a browser.</div>
        </div>
        <div id="cl-status"></div>
        <form class="tool-row" id="cl-form" style="margin-top:12px">
          <input class="field" id="cl-url" placeholder="Optional address, e.g. https://example.com" aria-label="Address" style="flex:1" />
          <button class="btn primary" id="cl-launch" type="submit" disabled>${icon('play')}Launch</button>
        </form>
        <div class="muted small" style="margin-top:8px">Only http and https addresses are passed to the browser.</div>
      </div>`;
    const $ = (s) => body.querySelector(s);

    function render() {
      if (!backend.online) {
        $('#cl-status').innerHTML = '<div class="notice err">Needs the Banana OS backend, which checks this machine for an installed browser. Start it with npm start.</div>';
        $('#cl-launch').disabled = true;
        return;
      }
      if (!info) {
        $('#cl-status').innerHTML = '<div class="muted">Checking this machine…</div>';
        return;
      }
      if (!info.installed) {
        $('#cl-status').innerHTML = `<div class="notice err"><b>No Chrome or Chromium was found on this computer.</b><br>${escapeHtml(info.hint || '')}</div>`;
        $('#cl-launch').disabled = true;
        return;
      }
      $('#cl-status').innerHTML = `<div class="notice ok">Found <b>${escapeHtml(info.name)}</b> at <code>${escapeHtml(info.path)}</code></div>`;
      $('#cl-launch').disabled = false;
    }

    async function refresh() {
      await checkBackend();
      if (disposed) return;
      try {
        const res = await api.get('/api/apps/status');
        info = res.apps.find((a) => a.id === 'chrome') || null;
      } catch {
        info = null;
      }
      render();
    }

    $('#cl-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const url = $('#cl-url').value.trim();
      try {
        const res = await api.post('/api/apps/launch', { id: 'chrome', url: url || undefined });
        notify({ title: 'Browser started', body: `${info.name} (pid ${res.pid})`, icon: 'chrome', app: 'Chrome Launcher' });
      } catch (err) {
        notify({ title: 'Could not start the browser', body: err.message, icon: 'chrome', tone: 'gold', app: 'Chrome Launcher' });
      }
    });

    refresh();
    return {
      destroy() {
        disposed = true;
      },
    };
  },
};
