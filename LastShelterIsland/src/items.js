// ============================================================
//  LAST SHELTER — items & inventory model
// ============================================================
import { ITEMS, RECIPES, VAN_UPGRADES } from './config.js';
import { clamp } from './util.js';

export class Inventory {
  constructor(size = 24) {
    this.size = size;
    this.slots = Array.from({ length: size }, () => null); // { item, n }
  }

  count(itemId) {
    let n = 0;
    for (const s of this.slots) if (s && s.item === itemId) n += s.n;
    return n;
  }

  has(itemId, n = 1) { return this.count(itemId) >= n; }

  add(itemId, n = 1) {
    if (!ITEMS[itemId]) return false;
    const def = ITEMS[itemId];
    let stack = def.stack;
    let remaining = n;
    // merge into existing stacks
    for (const s of this.slots) {
      if (!s) continue;
      if (s.item !== itemId) continue;
      const free = stack - s.n;
      if (free > 0) { const add = Math.min(free, remaining); s.n += add; remaining -= add; if (remaining <= 0) return true; }
    }
    // fill empty slots
    for (let i = 0; i < this.slots.length; i++) {
      if (this.slots[i]) continue;
      if (remaining <= 0) break;
      this.slots[i] = { item: itemId, n: Math.min(stack, remaining) };
      remaining -= this.slots[i].n;
    }
    return remaining <= 0;
  }

  remove(itemId, n = 1) {
    if (this.count(itemId) < n) return false;
    let remaining = n;
    for (let i = this.slots.length - 1; i >= 0 && remaining > 0; i--) {
      const s = this.slots[i];
      if (!s || s.item !== itemId) continue;
      const take = Math.min(s.n, remaining);
      s.n -= take; remaining -= take;
      if (s.n <= 0) this.slots[i] = null;
    }
    return true;
  }

  removeN(itemId, n) { return this.remove(itemId, n); }


  serialize() {
    return this.slots.map(s => s ? { item: s.item, n: s.n } : null);
  }

  load(data) {
    if (!Array.isArray(data)) return;
    this.slots = Array.from({ length: this.size }, () => null);
    for (let i = 0; i < Math.min(data.length, this.size); i++) {
      const s = data[i];
      if (s && ITEMS[s.item] && s.n > 0) this.slots[i] = { item: s.item, n: s.n };
    }
  }

  // list occupied slots
  occupied() {
    return this.slots.filter(s => s);
  }

  capacityLeft() { return this.slots.filter(s => !s).length; }
}

export { RECIPES, ITEMS, VAN_UPGRADES };
