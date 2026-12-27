// App registry. Every application the shell knows about is listed here.
// Only apps with a real implementation are registered; the Store shows the
// rest of the planned catalogue with an honest availability status.
import * as fileManager from './fileManager.js';
import * as gameCenter from './gameCenter.js';
import * as arcade from './arcade.js';
import * as store from './store.js';
import * as monitor from './performance.js';
import * as settings from './settings.js';
import * as calculator from './calculator.js';
import * as editor from './textEditor.js';
import * as terminal from './terminal.js';
import * as media from './mediaPlayer.js';
import * as screenshot from './screenshot.js';
import * as recorder from './recorder.js';
import * as chrome from './chrome.js';

export const APPS = Object.fromEntries(
  [fileManager, gameCenter, arcade, store, monitor, settings, calculator, editor, terminal, media, screenshot, recorder, chrome].map((m) => [m.app.id, m.app]),
);

/** Apps that cannot be uninstalled: the shell depends on them. */
export const PROTECTED_APPS = ['files', 'settings', 'store'];

/** Default dock order for a fresh install. */
export const DOCK_ORDER = ['files', 'games', 'arcade', 'store', 'monitor', 'calc', 'editor', 'settings'];

/**
 * Planned applications that are not in this build. They are listed with their
 * real status and roadmap stage and cannot be installed yet.
 */
export const EXTERNAL_CATALOG = [
  { id: 'archive', name: 'Archive Manager', category: 'Utilities', icon: 'archive', tone: 'graphite', compat: 'native-runtime', stage: 'Stage 3', size: 'Not bundled', desc: 'ZIP / TAR / 7z extraction and creation.' },
  { id: 'steam', name: 'Steam', category: 'Games', icon: 'gamepad', tone: 'graphite', compat: 'native-runtime', stage: 'Stage 5', size: 'Not bundled', desc: 'Steam library integration through the Steam client running in Wine/Proton.' },
  { id: 'wine', name: 'Wine / Proton runtime', category: 'Utilities', icon: 'trophy', tone: 'gold', compat: 'native-runtime', stage: 'Stage 5', size: 'Not bundled', desc: 'Runs Windows EXE files. Requires the Wine/Proton packages on the host.' },
  { id: 'droid', name: 'Banana Droid (Waydroid)', category: 'Android Apps', icon: 'android', tone: 'purple', compat: 'native-runtime', stage: 'Stage 5', size: 'Not bundled', desc: 'Android container with APK install. Requires the Waydroid stack on Linux.' },
];

export function appById(id) {
  return APPS[id] || null;
}
