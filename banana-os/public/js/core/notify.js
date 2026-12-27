// Notification centre data. Every notification is stored (so it appears in the
// Notification Center) and optionally shown as a toast unless Do Not Disturb is on.
import { bus } from './bus.js';
import { read, write, getSettings } from './store.js';
import { icon } from '../shell/icons.js';

const MAX = 60;

export function list() {
  return read('notifications', []);
}

export function notify({ title, body = '', app = 'System', tone = 'banana', icon: iconName = 'bell' }) {
  const item = { id: Date.now() + Math.random(), title, body, app, tone, icon: iconName, at: new Date().toISOString() };
  const next = [item, ...list()].slice(0, MAX);
  write('notifications', next);
  bus.emit('notify', item);
  if (!getSettings().dnd) bus.emit('toast', item);
  return item;
}

export function dismiss(id) {
  write('notifications', list().filter((n) => n.id !== id));
}

export function clearAll() {
  write('notifications', []);
}

export function notifyIcon(item) {
  return icon(item.icon || 'bell', 'icon');
}
