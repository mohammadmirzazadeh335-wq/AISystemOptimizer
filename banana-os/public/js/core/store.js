// Persistent per-user preferences and data. Values live in localStorage under
// the "banana." prefix and every change is broadcast on the bus as "store:<key>".
import { bus } from './bus.js';

const PREFIX = 'banana.';

export const DEFAULT_SETTINGS = {
  accent: 'banana',           // banana | purple | gold | mint
  wallpaper: 'nebula',        // nebula | sunrise | mono
  reduceFx: false,            // disables blur, animations and transitions
  performanceMode: 'balanced', // eco | balanced | gaming | max
  volume: 60,
  brightness: 100,
  showFps: false,
  dnd: false,                 // do not disturb: notifications are stored but not shown as toasts
  autoLaunchGame: false,
  mode: 'dark',               // dark | light
  dockPosition: 'bottom',     // bottom | left | right
  dockSize: 'medium',         // small | medium | large
  iconSize: 'medium',         // small | medium | large (desktop icons)
  fontScale: 100,             // % text size inside windows (90-120)
  fontFamily: 'system',       // system | rounded | mono
  windowAnimations: true,
  startupApps: [],           // app ids opened at sign-in
};

export function read(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw == null ? structuredClone(fallback) : JSON.parse(raw);
  } catch {
    return structuredClone(fallback);
  }
}

export function write(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch (err) {
    console.warn('[store] could not persist', key, err);
  }
  bus.emit(`store:${key}`, value);
  return value;
}

export function update(key, fallback, mutate) {
  const next = mutate(read(key, fallback));
  return write(key, next);
}

export function getSettings() {
  return { ...DEFAULT_SETTINGS, ...read('settings', {}) };
}

export function setSetting(name, value) {
  const next = { ...getSettings(), [name]: value };
  write('settings', next);
  return next;
}
