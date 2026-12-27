// ============================================================
//  LAST SHELTER — persistence abstraction
//  Web build: localStorage.  Electron build: userData/saves/*.json
//  (via the preload bridge exposed as window.lastshelter)
// ============================================================

function bridge() {
  try {
    if (typeof window !== 'undefined' && window.lastshelter) return window.lastshelter;
  } catch (e) {}
  return null;
}

export function hasSave(slot = 'slot0') {
  const b = bridge();
  if (b?.hasSaveSync) {
    try { return !!b.hasSaveSync(slot); } catch (e) { return false; }
  }
  try { return !!localStorage.getItem(`lastshelter.${slot}`); } catch (e) { return false; }
}

export function readSave(slot = 'slot0') {
  const b = bridge();
  if (b?.loadSync) {
    try {
      const raw = b.loadSync(slot);
      if (raw) return raw;
    } catch (e) {}
  }
  try { return localStorage.getItem(`lastshelter.${slot}`); } catch (e) { return null; }
}

export function writeSave(slot = 'slot0', payload) {
  const b = bridge();
  if (b?.saveSync) {
    try { if (b.saveSync(slot, payload)) return true; } catch (e) {}
  }
  try { localStorage.setItem(`lastshelter.${slot}`, payload); return true; } catch (e) { return false; }
}

export function appSavePath() {
  const b = bridge();
  if (b?.getSavePathSync) { try { return b.getSavePathSync(); } catch (e) {} }
  return null;
}
