// ============================================================
//  LAST SHELTER: ISLAND — Electron main process
//  Runs the game in an offline, self-contained window.
//  Requires: electron (not bundled here — install on the build machine)
// ============================================================
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const GAME_NAME = 'LAST SHELTER: ISLAND';
let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 810,
    minWidth: 1024,
    minHeight: 576,
    backgroundColor: '#0a0e0f',
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    frame: true,
    show: false,
    webPreferences: {
      // SECURITY: no node integration in the renderer
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,           // preload needs minimal fs access via IPC only
      webSecurity: true,
      allowRunningInsecureContent: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  const url = process.env.VITE_DEV_SERVER_URL
    ? `${process.env.VITE_DEV_SERVER_URL}/index.html`
    : `file://${path.join(__dirname, '..', 'dist', 'index.html')}`;

  mainWindow.loadURL(url);
  mainWindow.once('ready-to-show', () => mainWindow.show());

  // Open external links safely in the system browser
  mainWindow.webContents.setWindowOpenHandler(({ url: u }) => {
    if (u.startsWith('http')) require('electron').shell?.openExternal(u);
    return { action: 'deny' };
  });

  // Handle close cleanly
  mainWindow.on('closed', () => { mainWindow = null; });
}

// ---- IPC (limited, controlled) ----
// The game only needs a few operations via the preload bridge.
function safeSetDisplay(state) {
  try {
    // Toggle only fullscreen/kiosk via the main process
    mainWindow.setFullScreen(!!state);
  } catch (e) {}
}

function setupIPC() {
  ipcMain.handle('get-app-info', () => ({
    name: GAME_NAME,
    version: require('../package.json').version,
    platform: process.platform,
    isPackaged: app.isPackaged,
  }));

  ipcMain.handle('set-fullscreen', (_e, state) => { safeSetDisplay(state); return { ok: true }; });
  ipcMain.handle('save-path', () => app.getPath('userData'));
  ipcMain.handle('set-quality', (_e, q) => ({ ok: true, quality: q }));
}

app.whenReady().then(() => {
  setupIPC();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
