// ============================================================
//  LAST SHELTER: ISLAND — Electron main process
//  Runs the game in an offline, self-contained window.
//  Requires: electron (install on the build machine — see README)
// ============================================================
const { app, BrowserWindow, ipcMain, Menu, shell } = require('electron');
const path = require('path');

const GAME_NAME = 'LAST SHELTER: ISLAND';
const APP_VERSION = require('../package.json').version;
let mainWindow = null;

function createMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ label: GAME_NAME, submenu: [
      { role: 'about' },
      { type: 'separator' },
      { role: 'quit' },
    ] }] : []),
    {
      label: 'Game',
      submenu: [
        { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => mainWindow?.reload() },
        { label: 'Toggle Fullscreen', accelerator: 'F11', click: () => mainWindow?.setFullScreen(!mainWindow.isFullScreen()) },
        { type: 'separator' },
        { label: 'Quit', accelerator: 'CmdOrCtrl+Q', click: () => app.quit() },
      ],
    },
    {
      label: 'Window',
      submenu: [
        { label: 'Minimize', accelerator: 'CmdOrCtrl+M', click: () => mainWindow?.minimize() },
        { label: 'Close', accelerator: 'CmdOrCtrl+W', click: () => mainWindow?.close() },
      ],
    },
    {
      label: 'Help',
      submenu: [
        { label: 'About', click: () => showAbout() },
        { label: 'Open External Link…', visible: false, click: () => {} },
      ],
    },
  ];
  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function showAbout() {
  const { dialog } = require('electron');
  dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: GAME_NAME,
    message: GAME_NAME,
    detail: `Version ${APP_VERSION}\nA semi-realistic survival open-world game.\nProcedural low-poly world — no external art assets.`,
    buttons: ['OK'],
  }).catch(() => {});
}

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
      sandbox: false,           // preload uses fs for the save folder (renderer never sees it)
      webSecurity: true,
      allowRunningInsecureContent: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  const iconPath = path.join(__dirname, '..', 'assets', 'icon.png');
  try { mainWindow.setIcon(iconPath); } catch (e) {}
  mainWindow.setMinimumSize(1024, 576);

  const url = process.env.VITE_DEV_SERVER_URL
    ? `${process.env.VITE_DEV_SERVER_URL}/index.html`
    : `file://${path.join(__dirname, '..', 'dist', 'index.html')}`;

  mainWindow.loadURL(url);
  mainWindow.once('ready-to-show', () => mainWindow.show());

  // Open external links safely in the system browser
  mainWindow.webContents.setWindowOpenHandler(({ url: u }) => {
    if (u.startsWith('http')) shell?.openExternal?.(u);
    return { action: 'deny' };
  });

  // Close cleanly
  mainWindow.on('closed', () => { mainWindow = null; });
}

// ---- IPC (limited, controlled) ----
function safeSetDisplay(state) {
  try { mainWindow?.setFullScreen(!!state); } catch (e) {}
}

function setupIPC() {
  ipcMain.handle('get-app-info', () => ({
    name: GAME_NAME,
    version: APP_VERSION,
    platform: process.platform,
    isPackaged: app.isPackaged,
  }));

  ipcMain.handle('set-fullscreen', (_e, state) => { safeSetDisplay(state); return { ok: true }; });
  ipcMain.handle('save-path', () => app.getPath('userData'));
  ipcMain.handle('set-quality', (_e, q) => ({ ok: true, quality: q }));
}

app.whenReady().then(() => {
  setupIPC();
  createMenu();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
