// Appearance: one place that turns the saved settings into the look of the
// shell (accent, light/dark mode, dock position and size, icon size, text size,
// font, window animations) and holds the theme presets. Called on boot and on
// every settings change, so a restart shows exactly what was saved.
import { read } from './store.js';

export const ACCENTS = {
  banana: { label: 'Banana', main: '#ffe135', deep: '#e8b923' },
  gold: { label: 'Gold', main: '#ffd36b', deep: '#c48a12' },
  purple: { label: 'Neon purple', main: '#c9a2ff', deep: '#7c3aed' },
  mint: { label: 'Mint', main: '#8af5c4', deep: '#2fb27a' },
};

export const DOCK_SIZES = {
  small: { label: 'Small', zoom: 0.86 },
  medium: { label: 'Medium', zoom: 1 },
  large: { label: 'Large', zoom: 1.14 },
};

export const ICON_SIZES = {
  small: { label: 'Small', zoom: 0.85 },
  medium: { label: 'Medium', zoom: 1 },
  large: { label: 'Large', zoom: 1.2 },
};

export const FONT_FAMILIES = {
  system: { label: 'System (Inter)', stack: '"Inter", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif' },
  rounded: { label: 'Rounded', stack: '"Nunito", "Trebuchet MS", "Segoe UI", system-ui, sans-serif' },
  mono: { label: 'Monospace', stack: '"JetBrains Mono", "Cascadia Code", ui-monospace, Menlo, Consolas, monospace' },
};

/** Keys that make up an appearance. Themes store exactly these. */
/** Where the dock sits. Keyed by position, unlike DOCK_SIZES (which is keyed by size). */
export const DOCK_POSITIONS = ['bottom', 'left', 'right'];

export const APPEARANCE_KEYS = ['mode', 'accent', 'wallpaper', 'dockPosition', 'dockSize', 'iconSize', 'fontScale', 'fontFamily', 'windowAnimations'];

export const THEME_PRESETS = [
  {
    id: 'banana-night', name: 'Banana Night', desc: 'Dark graphite with banana yellow. The default look.', swatch: ['#07070a', '#ffe135'],
    values: { mode: 'dark', accent: 'banana', wallpaper: 'nebula' },
  },
  {
    id: 'neon-purple', name: 'Neon Purple', desc: 'Violet highlights over a sunrise wallpaper.', swatch: ['#1a0f2e', '#b26bff'],
    values: { mode: 'dark', accent: 'purple', wallpaper: 'sunrise' },
  },
  {
    id: 'graphite', name: 'Graphite Mint', desc: 'Quiet monochrome with mint accents.', swatch: ['#1b1b22', '#8af5c4'],
    values: { mode: 'dark', accent: 'mint', wallpaper: 'mono' },
  },
  {
    id: 'daylight', name: 'Daylight Gold', desc: 'Light interface with gold accents.', swatch: ['#f4f4f7', '#e8b923'],
    values: { mode: 'light', accent: 'gold', wallpaper: 'sunrise' },
  },
];

/** Custom themes the user saved from the current appearance. */
export function customThemes() {
  return read('themes.custom', []);
}

/** Applies every appearance setting to the document. Safe to call repeatedly. */
export function applyAppearance(s) {
  const root = document.documentElement;
  const accent = ACCENTS[s.accent] || ACCENTS.banana;
  root.style.setProperty('--banana', accent.main);
  root.style.setProperty('--gold', accent.deep);
  root.style.setProperty('--accent', accent.main);
  root.classList.toggle('light', s.mode === 'light');
  root.dataset.dock = DOCK_POSITIONS.includes(s.dockPosition) ? s.dockPosition : 'bottom';
  root.style.setProperty('--dock-zoom', String((DOCK_SIZES[s.dockSize] || DOCK_SIZES.medium).zoom));
  root.style.setProperty('--icon-zoom', String((ICON_SIZES[s.iconSize] || ICON_SIZES.medium).zoom));
  root.style.setProperty('--ui-zoom', String(Math.min(120, Math.max(90, Number(s.fontScale) || 100)) / 100));
  root.style.setProperty('--font', (FONT_FAMILIES[s.fontFamily] || FONT_FAMILIES.system).stack);
  root.classList.toggle('no-anim', s.windowAnimations === false);
  const eco = s.performanceMode === 'eco';
  root.classList.toggle('reduce-fx', !!s.reduceFx || eco);
  root.classList.toggle('gaming', s.performanceMode === 'gaming');
}

/**
 * Pixels the windows must keep clear: the menu bar, and the dock on whichever
 * edge it sits. Used by the window manager for maximize and snap areas.
 */
export function dockReserve() {
  const root = document.documentElement;
  const pos = root.dataset.dock || 'bottom';
  const zoom = Number(getComputedStyle(root).getPropertyValue('--dock-zoom')) || 1;
  const thickness = Math.round(96 * zoom);
  return {
    top: 30,
    bottom: pos === 'bottom' ? thickness : 0,
    left: pos === 'left' ? thickness : 0,
    right: pos === 'right' ? thickness : 0,
  };
}
