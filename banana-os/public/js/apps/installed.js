// Which built-in apps are installed. Install/uninstall in the Store changes the
// dock and desktop immediately. Protected apps cannot be uninstalled.
import { read, write } from '../core/store.js';
import { bus } from '../core/bus.js';
import { APPS, PROTECTED_APPS, DOCK_ORDER } from './registry.js';

export function getInstalled() {
  const saved = read('installed', null);
  if (!Array.isArray(saved)) return DOCK_ORDER.filter((id) => APPS[id]);
  // Protected apps are always installed, even if the saved list is stale.
  return [...new Set([...PROTECTED_APPS, ...saved])].filter((id) => APPS[id]);
}

export function isInstalled(id) {
  return getInstalled().includes(id);
}

export function install(id) {
  if (!APPS[id]) throw new Error('Unknown app');
  const next = [...new Set([...getInstalled(), id])];
  write('installed', next);
  bus.emit('apps:changed', next);
}

export function uninstall(id) {
  if (PROTECTED_APPS.includes(id)) throw new Error('This app is part of the system and cannot be removed');
  const next = getInstalled().filter((x) => x !== id);
  write('installed', next);
  bus.emit('apps:changed', next);
}
