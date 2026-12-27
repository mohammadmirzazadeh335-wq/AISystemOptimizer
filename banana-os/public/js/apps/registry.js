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

export const APPS = Object.fromEntries(
  [fileManager, gameCenter, arcade, store, monitor, settings, calculator, editor].map((m) => [m.app.id, m.app]),
);

/** Apps that cannot be uninstalled: the shell depends on them. */
export const PROTECTED_APPS = ['files', 'settings', 'store'];

/** Default dock order for a fresh install. */
export const DOCK_ORDER = ['files', 'games', 'arcade', 'store', 'monitor', 'calc', 'editor', 'settings'];

/**
 * External applications in the planned catalogue. None of these are bundled
 * with this build; they are listed with their real status and roadmap stage.
 */
export const EXTERNAL_CATALOG = [
  { id: 'chrome', name: 'Google Chrome', category: 'Browsers', icon: 'link', tone: 'graphite', compat: 'native-runtime', stage: 'Stage 4', size: 'Not bundled', desc: 'Web browser. Requires the Chromium package to be installed on the host system.' },
  { id: 'media', name: 'Media Player', category: 'Multimedia', icon: 'play', tone: 'purple', compat: 'native-runtime', stage: 'Stage 4', size: 'Not bundled', desc: 'Audio and video playback. Planned on top of GStreamer.' },
  { id: 'terminal', name: 'Terminal', category: 'Development', icon: 'terminal', tone: 'dark', compat: 'native-runtime', stage: 'Stage 4', size: 'Not bundled', desc: 'Shell access. Planned as a PTY bridge in the backend.' },
  { id: 'archive', name: 'Archive Manager', category: 'Utilities', icon: 'archive', tone: 'graphite', compat: 'native-runtime', stage: 'Stage 3', size: 'Not bundled', desc: 'ZIP / TAR / 7z extraction and creation.' },
  { id: 'steam', name: 'Steam', category: 'Games', icon: 'gamepad', tone: 'graphite', compat: 'native-runtime', stage: 'Stage 5', size: 'Not bundled', desc: 'Steam library integration through the Steam client running in Wine/Proton.' },
  { id: 'wine', name: 'Wine / Proton runtime', category: 'Utilities', icon: 'trophy', tone: 'gold', compat: 'native-runtime', stage: 'Stage 5', size: 'Not bundled', desc: 'Runs Windows EXE files. Requires the Wine/Proton packages on the host.' },
  { id: 'droid', name: 'Banana Droid (Waydroid)', category: 'Android Apps', icon: 'android', tone: 'purple', compat: 'native-runtime', stage: 'Stage 5', size: 'Not bundled', desc: 'Android container with APK install. Requires the Waydroid stack on Linux.' },
];

export function appById(id) {
  return APPS[id] || null;
}
