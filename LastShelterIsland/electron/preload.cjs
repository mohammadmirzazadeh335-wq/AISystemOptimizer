// ============================================================
//  LAST SHELTER: ISLAND — preload (context bridge)
//  Exposes a small, controlled API to the renderer.
//  The renderer has no direct Node access — everything flows
//  through these narrow bridge functions.
// ============================================================
const { contextBridge, ipcRenderer, app } = require('electron');
const fs = require('fs');
const path = require('path');

function savesDir() {
  const dir = path.join(app.getPath('userData'), 'saves');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
  return dir;
}

function safeSlot(slot) {
  // slot names must be path-safe — no traversal possible
  const s = String(slot || 'slot0').replace(/[^a-zA-Z0-9_-]/g, '');
  return s || 'slot0';
}

function slotPath(slot) {
  return path.join(savesDir(), `${safeSlot(slot)}.json`);
}

contextBridge.exposeInMainWorld('lastshelter', {
  // save location (read-only)
  getSavePathSync: () => savesDir(),

  // synchronous persistence — the renderer expects localStorage semantics
  saveSync: (slot, payload) => {
    try {
      fs.writeFileSync(slotPath(slot), String(payload), 'utf8');
      return true;
    } catch (e) { return false; }
  },
  loadSync: (slot) => {
    try { return fs.readFileSync(slotPath(slot), 'utf8'); } catch (e) { return null; }
  },
  hasSaveSync: (slot) => {
    try { return fs.existsSync(slotPath(slot)); } catch (e) { return false; }
  },

  // read-only app metadata
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),

  // window controls (fullscreen/kiosk handled by main)
  setFullscreen: (state) => ipcRenderer.invoke('set-fullscreen', state),
  setQuality: (q) => ipcRenderer.invoke('set-quality', q),
});
