// ============================================================
//  LAST SHELTER: ISLAND — preload (context bridge)
//  Exposes a small, controlled API to the renderer.
// ============================================================
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lastshelter', {
  // read-only app metadata
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),
  // fullscreen control (window-level, handled by main)
  setFullscreen: (state) => ipcRenderer.invoke('set-fullscreen', state),
  // save location for Electron (renderer writes there, main validates)
  getSavePath: () => ipcRenderer.invoke('save-path'),
  // simple quality hint
  setQuality: (q) => ipcRenderer.invoke('set-quality', q),
});
