// ============================================================
//  LAST SHELTER — zombies: types, mesh, AI (idle/patrol/chase/attack)
// ============================================================
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { makeRng, clamp, dist2 } from './util.js';
import { terrainHeight } from './world.js';

export const ZOMBIE_TYPES = {
  normal: { name: 'Normal Zombie', color: 0x7a8a5a, speed: 2.4, hp: 55, dmg: 9,  radius: 0.55, aggro: 26, attackRange: 1.6, attackCd: 1.3, reward: 6 },
  fast:   { name: 'Swift Zombie',  color: 0x5a7a6a, speed: 5.4, hp: 34, dmg: 6,  radius: 0.45, aggro: 24, attackRange: 1.5, attackCd: 1.0, reward: 8 },
  heavy:  { name: 'Heavy Zombie',  color: 0x6a5a4a, speed: 1.5, hp: 170, dmg: 22, radius: 0.85, aggro: 24, attackRange: 1.9, attackCd: 1.8, reward: 16 },
  night:  { name: 'Night Walker',  color: 0x4a5a6a, speed: 3.4, hp: 70, dmg: 12, radius: 0.5, aggro: 30, attackRange: 1.6, attackCd: 1.2, reward: 18, nightOnly: true },
  weak:   { name: 'Weak Zombie',   color: 0x8a8a72, speed: 1.15, hp: 26, dmg: 5,  radius: 0.5, aggro: 20, attackRange: 1.4, attackCd: 1.6, reward: 4 },
  special:{ name: 'Infected Brute', color: 0x8a4a3a, speed: 3.0, hp: 120, dmg: 17, radius: 0.78, aggro: 32, attackRange: 1.9, attackCd: 1.5, reward: 22, special: true },
};

export class Zombie {
  constructor(scene, type, x, z, rng) {
    this.type = type;
    this.def = ZOMBIE_TYPES[type];
    this.scene = scene;
    this.rng = rng;
    this.hp = this.def.hp;
    this.x = x; this.z = z;
    this.yaw = Math.random() * Math.PI * 2;
    this.state = 'idle'; // idle | patrol | chase | attack | search
    this.stateT = 0;
    this.patrolTarget = null;
    this.attackT = 0;
    this.respawn = 0;
    this.target = null;
    this.alerted = false;
    this.dead = false;
    this._buildMesh();
  }

  _buildMesh() {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: this.def.color, roughness: 0.9, metalness: 0, flatShading: true });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(this.def.radius, 0.85, 3, 8), mat);
    body.position.y = 0.95; body.castShadow = true;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(this.def.radius * 0.72, 8, 8), mat);
    head.position.y = 1.72; head.castShadow = true;
    g.add(head);
    // arms
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.6, 2, 6), mat);
    arm.position.set(0.45, 1.1, 0.15); arm.rotation.x = 1.1; arm.castShadow = true;
    g.add(arm);
    const arm2 = arm.clone(); arm2.position.x = -0.45;
    g.add(arm2);
    // legs
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.55, 2, 6), mat);
      leg.position.set(s * 0.22, 0.3, 0); leg.castShadow = true;
      g.add(leg);
    }
    this.mesh = g;
    const y = terrainHeight(this.x, this.z);
    g.position.set(this.x, y, this.z);
    this.scene.add(g);
  }

  reset() {
    this.dead = false;
    this.hp = this.def.hp;
    this.state = 'idle';
    this.stateT = 0;
    this.patrolTarget = null;
    this.alerted = false;
    this.attackT = 0;
    this.mesh.visible = true;
    this.mesh.position.set(this.x, terrainHeight(this.x, this.z), this.z);
  }

  die() {
    this.dead = true;
    this.mesh.visible = false;
  }

  takeDamage(dmg) {
    this.hp -= dmg;
    if (this.hp <= 0) this.die();
    return this.dead;
  }

  // flee position if the player is far
  _updateLogic(dt, game) {
    this.stateT += dt;
    // while driving, zombies stay asleep
    if (game.activeVehicle?.driving) {
      if (this.state === 'chase' || this.state === 'attack' || this.state === 'search') { this.state = 'patrol'; this.stateT = 0; }
      return;
    }
    const p = game.player;
    // choose nearest target (player, companion, or shelter during a siege)
    if (this._siegeMode && game.siegeState?.active) {
      const sp = game.shelterZonePos;
      this._target = { x: sp?.x ?? 0, z: sp?.z ?? 6, isPlayer: false, comp: null, siege: true };
      const d = Math.sqrt(Math.pow((sp?.x ?? 0) - this.x, 2) + Math.pow((sp?.z ?? 6) - this.z, 2));
      // move toward shelter; if very close, stand down
      if (d < 6) { this._siegeMode = false; this.state = 'patrol'; }
      else { this.state = 'chase'; }
      if (this.attackT > 0) this.attackT -= dt;
      return;
    }
    let target = { x: p.pos.x, z: p.pos.z, isPlayer: true, comp: null };
    let bestD = dist2(this.x, this.z, p.pos.x, p.pos.z);
    for (const c of (game.companions?.companions || [])) {
      if (c.down) continue;
      const d = dist2(this.x, this.z, c.x, c.z);
      if (d < bestD * 0.85) { bestD = d; target = { x: c.x, z: c.z, isPlayer: false, comp: c }; }
    }
    this._target = target;
    const d = bestD;

    const isNight = game.isNight();
    const nightActive = !this.def.nightOnly || isNight;

    if (this.state === 'idle') {
      // occasionally become aware
      if (nightActive && d < this.def.aggro && game.visibility.canSee(this.x, this.z, p.pos.x, p.pos.z, 0.85)) {
        this.state = 'chase'; this. alerted = true;
      } else if (this.stateT > 1.6 + this.rng() * 2 && d < this.def.aggro * 0.55 && game.visibility.canSee(this.x, this.z, p.pos.x, p.pos.z, 0.92)) {
        this.state = 'patrol';
      } else if (this.stateT > 3 + this.rng() * 3) {
        this.state = 'patrol';
      }
    } else if (this.state === 'patrol') {
      if (!this.patrolTarget || dist2(this.x, this.z, this.patrolTarget.x, this.patrolTarget.z) < 1.2) {
        const ang = this.rng() * Math.PI * 2;
        const r = 4 + this.rng() * 12;
        this.patrolTarget = { x: this.x + Math.cos(ang) * r, z: this.z + Math.sin(ang) * r };
      }
      // chase if player becomes visible
      const t = this._target;
      if (nightActive && d < this.def.aggro && game.visibility.canSee(this.x, this.z, t.x, t.z, 0.6)) {
        this.state = 'chase'; this.alerted = true;
      }
    } else if (this.state === 'chase') {
      const t = this._target;
      if (!nightActive || d > this.def.aggro * 2.2) {
        this.state = 'patrol'; this.alerted = false;
      } else if (d < this.def.attackRange + 0.4) {
        this.state = 'attack';
      } else if (!game.visibility.canSee(this.x, this.z, t.x, t.z, 0.95) && d > 6) {
        // lost target -> search
        this.state = 'search';
      }
    } else if (this.state === 'search') {
      const t = this._target;
      if (nightActive && d < this.def.aggro * 1.4 && game.visibility.canSee(this.x, this.z, t.x, t.z, 0.92)) {
        this.state = 'chase';
      } else if (this.stateT > 7) {
        this.state = 'patrol'; this.alerted = false; this.stateT = 0;
      }
    } else if (this.state === 'attack') {
      const t = this._target;
      if (t?.siege) { this.state = 'patrol'; }
      else if (d > this.def.attackRange + 1.2) this.state = 'chase';
      else if (this.attackT <= 0) {
        if (t?.isPlayer) game.playerTakeDamageFromZombie?.(this.def.dmg, this.x, this.z);
        else if (t?.comp) {
          t.comp.takeDamage(this.def.dmg);
          game.audio?.play('hurt');
          game.showToast?.(`${t.comp.def.name} is hurt!`, 'warn');
        }
        this.attackT = this.def.attackCd;
      }
    }
    if (this.attackT > 0) this.attackT -= dt;
  }

  _updateMovement(dt, game) {
    let target = null;
    const d = dist2(this.x, this.z, this._target?.x ?? game.player.pos.x, this._target?.z ?? game.player.pos.z);
    if (this.state === 'chase' || this.state === 'search') target = { x: this._target.x, z: this._target.z };
    else if (this.state === 'patrol' && this.patrolTarget) target = this.patrolTarget;
    else return;

    const dx = target.x - this.x, dz = target.z - this.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    let newX = this.x, newZ = this.z;
    if (dist > 0.5) {
      const sp = this.state === 'chase' ? this.def.speed * 1.0 : this.def.speed * 0.45;
      newX += (dx / dist) * sp * dt;
      newZ += (dz / dist) * sp * dt;
      this.yaw = Math.atan2(dx, dz);
    }
    // collision with world (buildings/trees)
    const res = game.world.colliders.collide(newX, newZ);
    newX = res.x; newZ = res.z;
    this.x = newX; this.z = newZ;
    this.mesh.position.set(this.x, terrainHeight(this.x, this.z), this.z);
    this.mesh.rotation.y = this.yaw;
  }

  update(dt, game) {
    if (this.dead) return;
    // night siege: chase shelter when siege is active
    if (game.siegeState?.active) {
      const s = game.shelterZonePos;
      if (s && dist2(this.x, this.z, s.x, s.z) < 80) {
        this.state = 'chase';
        this.alerted = true;
        this._siegeMode = true;
      }
    }
    this._updateLogic(dt, game);
    this._updateMovement(dt, game);
  }

  serialize() {
    return { x: this.x, z: this.z, hp: this.hp, dead: this.dead, yaw: this.yaw };
  }

  load(data) {
    if (!data) return;
    this.x = data.x; this.z = data.z;
    this.hp = data.hp; this.dead = !!data.dead; this.yaw = data.yaw ?? 0;
    if (this.dead) this.mesh.visible = false;
    else { this.mesh.visible = true; this.mesh.position.set(this.x, terrainHeight(this.x, this.z), this.z); this.mesh.rotation.y = this.yaw; }
  }
}

export class ZombieManager {
  constructor(scene, game, spawns) {
    this.scene = scene;
    this.game = game;
    this.rng = makeRng(999);
    this.zombies = [];
    for (const s of spawns) this.zombies.push(new Zombie(scene, s.type, s.x, s.z, this.rng));
    this.activeCount = 0;
  }

  update(dt) {
    const game = this.game;
    let active = 0;
    for (const z of this.zombies) {
      if (z.dead) continue;
      const d = dist2(z.x, z.z, game.player.pos.x, game.player.pos.z);
      if (d > CONFIG.zombie.despawnDist) continue; // cull off-screen
      z.update(dt, game);
      active++;
    }
    this.activeCount = active;
  }

  nearest(x, z) { return null; }

  // spawn based on zones (called at world init)
  static generateSpawns(zones) {
    const spawns = [];
    const rng = makeRng(777);
    for (const zone of zones) {
      if (zone.id === 'shelter') continue; // shelter relatively safe
      let count = 0;
      if (zone.id === 'city') count = 14;
      else if (zone.id === 'forest') count = 12;
      else if (zone.id === 'industrial') count = 14;
      else if (zone.id === 'barracks') count = 11;
      else if (zone.id === 'beach') count = 6;
      else if (zone.id === 'airport') count = 6;
      for (let i = 0; i < count; i++) {
        const ang = rng() * Math.PI * 2;
        const rad = rng() * (zone.r * 0.8);
        const x = zone.cx + Math.cos(ang) * rad;
        const z = zone.cz + Math.sin(ang) * rad;
        const r = rng();
        let type = 'normal';
        if (zone.id === 'barracks' && r < 0.22) type = 'heavy';
        else if (zone.id === 'industrial' && r < 0.12) type = 'special';
        else if (r < 0.15) type = 'fast';
        else if (r < 0.25) type = 'night';
        else if (r < 0.34) type = 'weak';
        spawns.push({ type, x, z });
      }
    }
    return spawns;
  }
}
