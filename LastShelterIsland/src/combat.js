// ============================================================
//  LAST SHELTER — combat: melee & pistol firing, raycast hit test
// ============================================================
import * as THREE from 'three';
import { clamp } from './util.js';

export const WEAPONS = {
  knife:   { name: 'Knife',      dmg: 24, range: 2.7, rate: 0.85, windup: 0.16 },
  pistol:  { name: 'Sidearm',    dmg: 30, range: 62,  rate: 0.34, windup: 0.12, mag: 8, recoil: 0.22 },
  melee:   { name: 'Heavy Club', dmg: 36, range: 2.4, rate: 1.2, windup: 0.28 },
  axe:     { name: 'Axe',        dmg: 38, range: 3.0, rate: 1.05, windup: 0.28 },
  rifle:   { name: 'Rifle',      dmg: 46, range: 95,  rate: 0.52, windup: 0.32, mag: 6, recoil: 0.34 },
};

// Per-weapon visual config for the hand-held mesh
export const WEAPON_MESH = {
  knife:  { geo: 'blade',  color: 0xd0d4d8, scale: 0.55 },
  pistol: { geo: 'pistol', color: 0x3a3a3a, scale: 0.8 },
  melee:  { geo: 'club',   color: 0x6d4a2d, scale: 0.85 },
  axe:    { geo: 'axe',    color: 0x687c88, scale: 0.9 },
  rifle:  { geo: 'rifle',  color: 0x46504a, scale: 1.0 },
};

export class Combat {
  constructor(game) {
    this.game = game;
    this.activeWeapon = 'knife'; // default
    this.lastFireT = -999;
    this.lastMeleeT = -999;
    this.flash = 0; // muzzle flash timer
    this.bobT = 0;
    this.mag = 0;      // current magazine rounds (gun weapons only)
    this.aiming = false;
  }

  magSize() {
    const w = WEAPONS[this.activeWeapon];
    return w?.mag ?? 0;
  }

  isGun() {
    const w = WEAPONS[this.activeWeapon];
    return !!(w && w.mag);
  }

  magReserve() { return this.game?.inventory?.count?.('ammo') ?? 0; }

  has(item) { return this.game.inventory.has(item, 1); }

  setWeaponByItem(itemId) {
    if (itemId === 'knife') this.activeWeapon = 'knife';
    else if (itemId === 'pistol') this.activeWeapon = 'pistol';
    else if (itemId === 'melee')  this.activeWeapon = 'melee';
    else if (itemId === 'axe') this.activeWeapon = 'axe';
    else if (itemId === 'rifle') this.activeWeapon = 'rifle';
    this.mag = this.magSize();
  }

  // main attack (F)
  attack() {
    const g = this.game;
    const p = g.player;
    const weapon = WEAPONS[this.activeWeapon];
    p.attackAnim?.();
    const now = performance.now() / 1000;
    if (now - this.lastMeleeT < weapon.rate) return false; // rate limit
    if (this.activeWeapon === 'pistol' || this.activeWeapon === 'rifle') {
      // needs ammo in magazine
      if (this.mag <= 0) {
        g.showToast('Magazine empty — press R to reload', 'low');
        return false;
      }
      this.mag--;
      this.lastMeleeT = now;
      this.flash = 0.12;
      this.lastFireT = now;
      // fire: hit test in camera direction
      const dir = new THREE.Vector3();
      g.camera.getWorldDirection(dir);
      this._hitScan(g.player.pos.x + 0, g.player.pos.z + 0, dir);
      g.audio?.play('shoot');
      return true;
    } else {
      // melee swing
      this.lastMeleeT = now;
      this.flash = 0.1;
      g.audio?.play('melee');
      // hit scan in front of player
      const dir = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      this._hitScan(p.pos.x, p.pos.z, dir, weapon.range);
      return true;
    }
  }

  _hitScan(x, z, dir, rangeOverride = 999) {
    const g = this.game;
    const weapon = WEAPONS[this.activeWeapon];
    const range = rangeOverride < 900 ? rangeOverride : weapon.range;
    const zombies = g.zombies.zombies;
    let best = null;
    let bestD = Infinity;
    for (const z of zombies) {
      if (z.dead) continue;
      const dx = z.x - x, dz = z.z - z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > range) continue;
      // angle check vs dir
      let dot = 0;
      if (this.activeWeapon === 'pistol') {
        // dir is world-space camera direction; compare to normalized zombie-to-player
        const nd = new THREE.Vector3(dx, 0, dz).normalize();
        dot = dir.dot(nd);
        if (dot < 0.94) continue;
      } else {
        // melee: must be roughly in front
        const nd = new THREE.Vector3(dx, 0, dz).normalize();
        dot = new THREE.Vector3(Math.sin(g.player.yaw), 0, Math.cos(g.player.yaw)).dot(nd);
        if (dot < 0.4) continue;
      }
      if (d < bestD) { bestD = d; best = z; }
    }
    if (best) {
      const killed = best.takeDamage(weapon.dmg);
      g.audio?.play('hit');
      g.showHitMarker?.();
      if (killed) {
        g.onZombieKilled?.(best);
        g.zombies.nearest(best.x, best.z); // not used; keep alive
      }
      return true;
    }
    return false;
  }

  // reload: refill magazine from inventory reserve
  reload() {
    const g = this.game;
    const size = this.magSize();
    if (!size) { g.showToast('Nothing to reload', 'info'); return { ok: false }; }
    if (this.mag >= size) { g.showToast('Magazine already full', 'info'); return { ok: false }; }
    const reserve = g.inventory.count('ammo');
    const need = size - this.mag;
    const take = Math.min(need, reserve);
    if (take <= 0) { g.showToast('No ammo left', 'low'); return { ok: false }; }
    g.inventory.remove('ammo', take);
    this.mag += take;
    g.audio?.play('refill');
    return { ok: true };
  }

  // update per frame — nothing fancy
  update(dt, game) {
    if (this.flash > 0) this.flash -= dt;
  }
}
