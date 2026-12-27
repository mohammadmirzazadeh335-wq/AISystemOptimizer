// Formatting helpers shared by apps.

export function bytes(n, digits = 1) {
  if (n == null || !Number.isFinite(n)) return 'N/A';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = Math.abs(n);
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(i === 0 ? 0 : digits)} ${units[i]}`;
}

export function rate(n) {
  if (n == null || !Number.isFinite(n)) return 'N/A';
  return `${bytes(n)}/s`;
}

export function percent(n, digits = 0) {
  if (n == null || !Number.isFinite(n)) return 'N/A';
  return `${n.toFixed(digits)}%`;
}

export function celsius(n) {
  if (n == null || !Number.isFinite(n)) return 'N/A';
  return `${Math.round(n)} °C`;
}

export function duration(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return 'N/A';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return [d && `${d}d`, h && `${h}h`, `${m}m`].filter(Boolean).join(' ');
}

export function date(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function clock(date = new Date()) {
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function longDate(date = new Date()) {
  return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}
