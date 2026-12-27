// ============================================================
//  LAST SHELTER — zombies: types, mesh, AI (idle/patrol/chase/attack)
// ============================================================
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { makeRng, clamp, dist2 } from './util.js';
import { terrainHeight } from './world.js';
import { buildHumanoidRig } from './rig.js';
import { RigAnimator } from './anim.js';
import { FENCE_PERIMETER } from './shelter.js';

const ZOMBIE_VISUAL = {
  normal:  { scale: 0.98, skin: 0x8a8a68, jacket: 0x424e38, pants: 0x2e3324, boots: 0x241a12, hood: false, cap: false, hair: 0x2a241a },
  fast:    { scale: 0.82, skin: 0x7a8a6a, jacket: 0x33473a, pants: 0x262e24, boots: 0x1e1610, hood: false, cap: false, hair: 0x1c1610 },
  heavy:   { scale: 1.38, skin: 0x85705c, jacket: 0x3c3226, pants: 0x2a241c, boots: 0x1c140c, hood: false, cap: false, hair: 0x231a10 },
  night:   { scale: 0.95, skin: 0x8a7a8a, jacket: 0x2a3542, pants: 0x202833, boots: 0x161818, hood: true, cap: false, hair: 0 },
  weak:    { scale: 0.74, skin: 0x9a8a78, jacket: 0x4a4636, pants: 0x302d24, boots: 0x1a140e, hood: false, cap: false, hair: 0x2a221a },
  special: { scale: 1.18, skin: 0x9a4a3a, jacket: 0x4a2620, pants: 0x2a1c18, boots: 0x1a100c, hood: false, cap: true, hair: 0 },
};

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
    const v = ZOMBIE_VISUAL[this.type] || ZOMBIE_VISUAL.normal;
    this.rig = buildHumanoidRig({
      skin: v.skin, jacket: v.jacket, pants: v.pants, boots: v.boots,
      accent: 0x1a1e16, scale: v.scale, zombie: true,
      hood: v.hood, cap: v.cap, hair: v.hair || null, face: true,
    });
    this.animator = new RigAnimator();
    this.animator.setZombieMode(true);
    const g = this.rig.root;
    // night walkers: semi-transparent + pale glow
    if (this.type === 'night') {
      g.traverse(o => {
        if (o.isMesh) {
          o.material = o.material.clone();
          o.material.transparent = true;
          o.material.opacity = 0.78;
          o.material.emissive = new THREE.Color(0x1a2432);
          o.material.emissiveIntensity = 0.35;
        }
      });
    }
    // infected brute: reddish glow
    if (this.type === 'special') {
      g.traverse(o => {
        if (o.isMesh) {
          o.material = o.material.clone();
          o.material.emissive = new THREE.Color(0x3a120a);
          o.material.emissiveIntensity = 0.4;
        }
      });
    }
    this.mesh = g;
    const y = terrainHeight(this.x, this.z);
    g.position.set(this.x, y, this.z);
    this.scene.add(g);
  }

  reset() {
    this.dead = false;
    this._deathTimer = 0;
    this.hp = this.def.hp;
    this.state = 'idle';
    this.stateT = 0;
    this.patrolTarget = null;
    this.alerted = false;
    this.attackT = 0;
    this.mesh.visible = true;
    this.mesh.position.set(this.x, terrainHeight(this.x, this.z), this.z);
    if (this.animator) this.animator.revive?.();
  }

  die() {
    this.dead = true;
    this.animator?.triggerDeath?.();
    this._deathTimer = 0;
  }

  takeDamage(dmg) {
    this.hp -= dmg;
    this.animator?.triggerHit?.();
    // also flash red briefly
    this._flash = 0.16;
    if (this.hp <= 0) this.die();
    return this.dead;
  }

  _updateFlash(dt) {
    if (this._flash > 0) {
      this._flash = Math.max(0, this._flash - dt);
      const intensity = 0.35 + 0.65 * (this._flash / 0.16);
      this.mesh.traverse(o => {
        if (o.isMesh && o.material.emissive) o.material.emissive.setHex(0xff3020);
      });
      this.mesh.traverse(o => {
        if (o.isMesh && o.material.emissiveIntensity !== undefined) o.material.emissiveIntensity = 0.6 * intensity;
      });
      if (this._flash === 0) this._restoreEmissive();
    }
  }

  _restoreEmissive() {
    const base = this.type === 'night' ? 0x1a2432 : (this.type === 'special' ? 0x3a120a : 0x000000);
    const baseI = this.type === 'night' ? 0.35 : (this.type === 'special' ? 0.4 : 0);
    this.mesh.traverse(o => {
      if (o.isMesh && o.material.emissive) {
        o.material.emissive.setHex(base);
        o.material.emissiveIntensity = baseI;
      }
    });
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
      // move toward shelter; stand down once they are clear of the mansion
      const win = game.shelter ? game.shelter.stage('windows') : 0;
      const door = game.shelter ? game.shelter.stage('door') : 0;
      const stand = (win >= 2 || door >= 2) ? 10 : door === 1 ? 8 : 6;
      // a repaired fence also keeps the dead back from the mansion: stand down earlier
      const fence = game.shelter ? game.shelter.stage('fence') : 0;
      const fenceStand = fence >= 1 ? Math.max(stand, 12) : stand;
      if (d < fenceStand) { this._siegeMode = false; this.state = 'patrol'; }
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
        this.animator?.triggerAttack?.();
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

    // funnel zombies through the shelter gate when their target is inside the fence
    const fence = game.shelter ? game.shelter.stage('fence') : 0;
    if (fence >= 1 && game.shelter) {
      const inside = game.shelter.inFence(this.x, this.z);
      if (!inside && game.shelter.inFence(target.x, target.z)) {
        const gate = { x: 0, z: FENCE_PERIMETER.minZ - 0.6 };
        const dGate = Math.hypot(gate.x - this.x, gate.z - this.z);
        if (dGate > 1.6) target = gate;
      }
    }

    const dx = target.x - this.x, dz = target.z - this.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    let newX = this.x, newZ = this.z;
    if (dist > 0.5) {
      let sp = this.state === 'chase' ? this.def.speed * 1.0 : this.def.speed * 0.45;
      // reinforced fence: zombies inside the perimeter move slower
      if (fence >= 2 && game.shelter && game.shelter.inFence(this.x, this.z)) sp *= 0.55;
      newX += (dx / dist) * sp * dt;
      newZ += (dz / dist) * sp * dt;
      this.yaw = Math.atan2(dx, dz);
    }
    // collision with world (buildings/trees)
    const res = game.world.colliders.collide(newX, newZ);
    newX = res.x; newZ = res.z;
    // fence: block zombie entry except through the gate corridor (x -2.5..2.5 at the north edge)
    if (fence >= 1 && game.shelter) {
      const insBefore = game.shelter.inFence(this.x, this.z);
      const insAfter = game.shelter.inFence(newX, newZ);
      if (!insBefore && insAfter) {
        const throughGate = newX >= FENCE_PERIMETER.gateHalf * -1 && newX <= FENCE_PERIMETER.gateHalf && this.z <= FENCE_PERIMETER.minZ && newZ > FENCE_PERIMETER.minZ;
        if (!throughGate) { newX = this.x; newZ = this.z; }
      }
    }
    this.x = newX; this.z = newZ;
    this.mesh.position.set(this.x, terrainHeight(this.x, this.z), this.z);
    this.mesh.rotation.y = this.yaw;
  }

  update(dt, game) {
    if (this.dead) {
      // play death animation briefly, then hide
      if (this._deathTimer === undefined || this._deathTimer < 0.95) {
        this._deathTimer = (this._deathTimer ?? 0) + dt;
        this.animator?.update(dt, this.rig, { moving: false, jumping: false, sprinting: false, speedNorm: 0 });
      }
      if (this._deathTimer >= 0.95) this.mesh.visible = false;
      return;
    }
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
    this._updateFlash(dt);
    // animation
    const targetSpeed = this.state === 'chase' ? 1.1 : this.state === 'search' ? 0.75 : 0.45;
    this.animator.setState(this.state === 'chase' ? 'run' : 'walk');
    this.animator.update(dt, this.rig, {
      moving: this.state === 'chase' || this.state === 'search' || this.state === 'patrol',
      jumping: false,
      sprinting: false,
      speedNorm: targetSpeed,
    });
    // sync mesh position/rotation after rig movement
    this.mesh.position.set(this.x, terrainHeight(this.x, this.z), this.z);
    this.mesh.rotation.y = this.yaw;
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

  // spawn a single zombie (used for the airport ambush)
  spawn(type, x, z) {
    const z2 = new Zombie(this.scene, type, x, z, this.rng);
    this.zombies.push(z2);
    return z2;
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
      else if (zone.id === 'hotel') count = 6;
      else if (zone.id === 'research') count = 8;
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
