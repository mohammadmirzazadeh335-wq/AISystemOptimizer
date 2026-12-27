// Game library rules, kept free of DOM code so they can be unit-tested.
// Covers: validating user-added entries, filtering the library, and the
// per-game settings. Settings are stored for each game but no game engine or
// operating system layer applies them yet, so every setting is marked as such.

export const KINDS = ['arcade', 'web', 'exe'];
export const CATEGORIES = ['Web', 'Windows', 'Other'];
export const COVER_MAX_BYTES = 300 * 1024;

/** Per-game settings. `applied: false` means the value is saved but not used yet. */
export const SETTING_DEFS = [
  { key: 'resolution', label: 'Resolution', options: ['Native', '1280×720', '1920×1080', '2560×1440'], def: 'Native' },
  { key: 'windowMode', label: 'Window mode', options: ['Windowed', 'Fullscreen'], def: 'Windowed' },
  { key: 'vsync', label: 'VSync', options: ['On', 'Off'], def: 'Off' },
  { key: 'fpsLimit', label: 'FPS limit', options: ['30', '60', '120', 'Unlimited'], def: 'Unlimited' },
  { key: 'preset', label: 'Graphics preset', options: ['Low', 'Medium', 'High', 'Ultra'], def: 'Medium' },
];

export function defaultSettings() {
  return Object.fromEntries(SETTING_DEFS.map((d) => [d.key, d.def]));
}

/** Keeps only known keys and allowed values; anything else falls back to the default. */
export function sanitizeSettings(input = {}) {
  const out = defaultSettings();
  for (const d of SETTING_DEFS) {
    const v = input?.[d.key];
    if (d.options.includes(v)) out[d.key] = v;
  }
  return out;
}

/**
 * Validates the add/edit form. Returns { ok, errors, value } where value is the
 * clean record. A web game needs http(s); an EXE entry needs a .exe path.
 */
export function validateEntry(raw) {
  const errors = [];
  const title = String(raw.title ?? '').trim();
  const kind = String(raw.kind ?? 'web');
  const target = String(raw.target ?? '').trim();
  const category = String(raw.category ?? (kind === 'exe' ? 'Windows' : 'Web'));
  const note = String(raw.note ?? '').trim().slice(0, 300);
  if (!title) errors.push('Enter a title.');
  if (title.length > 60) errors.push('The title is longer than 60 characters.');
  if (!KINDS.includes(kind) || kind === 'arcade') errors.push('Choose Web game or Windows EXE.');
  if (kind === 'web' && !/^https?:\/\/\S+$/i.test(target)) errors.push('Web games need an http:// or https:// address.');
  if (kind === 'exe' && !/\.exe$/i.test(target)) errors.push('Choose a Windows .exe file path.');
  if (target.length > 400) errors.push('The address or path is too long.');
  if (!CATEGORIES.includes(category)) errors.push('Choose a category.');
  return { ok: errors.length === 0, errors, value: { title, kind, target, category, note } };
}

/**
 * Filters the library list. `filter` is one of: all, installed, favorites,
 * web, runtime. `favorites` is a list of keys. `installState(game)` returns
 * the game's install state.
 */
export function filterGames(games, { query = '', filter = 'all', favorites = [] } = {}) {
  const q = query.trim().toLowerCase();
  return games.filter((g) => {
    if (q && !(g.title.toLowerCase().includes(q) || g.category.toLowerCase().includes(q) || (g.note || '').toLowerCase().includes(q))) return false;
    if (filter === 'installed') return g.installed === true;
    if (filter === 'favorites') return favorites.includes(g.key);
    if (filter === 'web') return g.kind === 'web';
    if (filter === 'runtime') return g.kind === 'exe';
    return true;
  });
}

/** Keeps the N most recent keys, newest first, without duplicates. */
export function pushRecent(list, key, max = 10) {
  return [key, ...list.filter((k) => k !== key)].slice(0, max);
}

/** Reads a File as a data URL after checking type and size. Pure helper for the UI. */
export function checkCover(file) {
  if (!file) return { ok: false, error: 'No file chosen.' };
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return { ok: false, error: 'Choose a PNG, JPEG, WebP or GIF image.' };
  if (file.size > COVER_MAX_BYTES) return { ok: false, error: 'The image is larger than 300 KB.' };
  return { ok: true };
}
