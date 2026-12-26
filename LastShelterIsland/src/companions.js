// ============================================================
//  LAST SHELTER — companions: mechanic & doctor AI
// ============================================================
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { terrainHeight } from './world.js';
import { dist2, lerp as lerpCompanion } from './util.js';
import { buildHumanoidRig } from './rig.js';
import { RigAnimator } from './anim.js';

const COMPANION_VISUAL = {
  mechanic: { skin: 0xc9a184, jacket: 0x3a5a7a, pants: 0x2a3a4a, boots: 0x1e1610, accent: 0x24303a, cap: true, hair: 0x2c2014 },
  doctor:   { skin: 0xc9a184, jacket: 0xe4e0d2, pants: 0x5a5058, boots: 0xa09080, accent: 0x30303a, cap: true, hair: 0x3a2a18 },
};

export const COMPANION_DEFS = [
  {
    id: 'mechanic',
    name: 'Dane',
    role: 'Mechanic',
    color: 0x3a5a7a,
    desc: 'Repairs machines, van and the generator.',
    hp: 80,
  },
  {
    id: 'doctor',
    name: 'Mara',
    role: 'Doctor',
    color: 0x6a5a7a,
    desc: 'Heals the player and other companions.',
    hp: 92,
  },
];

export class Companion {
  constructor(scene, def, x, z) {
    this.def = def;
    this.scene = scene;
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.x = x; this.z = z;
    this.yaw = 0;
    this.state = 'follow'; // follow | shelter | rest | attack | down
    this.down = false;
    this._buildMesh();
  }

  _buildMesh() {
    const v = COMPANION_VISUAL[this.def.id] || COMPANION_VISUAL.mechanic;
    this.rig = buildHumanoidRig({
      skin: v.skin, jacket: v.jacket, pants: v.pants, boots: v.boots,
      accent: v.accent, cap: v.cap, hair: v.hair || null, face: true,
    });
    this.animator = new RigAnimator();
    this.mesh = this.rig.root;
    // doctor: white medical cross on chest
    if (this.def.id === 'doctor') {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.05), new THREE.MeshStandardMaterial({ color: 0xc04040, roughness: 0.6 }));
      cross.position.set(0.08, 1.25, 0.32);
      this.mesh.add(cross);
    }
    // mechanic: tool belt
    if (this.def.id === 'mechanic') {
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.3), new THREE.MeshStandardMaterial({ color: 0x3a2e1e, roughness: 0.9 }));
      belt.position.set(0, 1.02, 0.02);
      this.mesh.add(belt);
    }
    this.mesh.position.set(this.x, terrainHeight(this.x, this.z), this.z);
    this.scene.add(this.mesh);
  }

  takeDamage(amount) {
    if (this.down) return;
    this.hp -= amount;
    this.animator?.triggerHit?.();
    if (this.hp <= 0) { this.hp = 0; this.down = true; this.state = 'down'; this.animator?.triggerDeath?.(); }
  }


  heal(amount) {
    if (this.down && this.hp >= this.maxHp * 0.5) this.down = false;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    if (this.hp > 0) this.down = false;
  }

  revive() {
    this.down = false;
    this.hp = Math.floor(this.maxHp * 0.5);
    this.state = 'follow';
    this.animator?.revive?.();
    this.mesh.rotation.z = 0;
  }

  update(dt, game) {
    if (this.down) {
      // downed — stay at shelter area
      return;
    }
    const p = game.player;
    const d = dist2(this.x, this.z, p.pos.x, p.pos.z);
    let target = null;
    if (this.state === 'rest' || this.state === 'shelter') {
      // stay in shelter area
      target = { x: p.pos.x, z: p.pos.z }; // placeholder
      // Actually move toward the shelter bed position in game
      const s = game.shelterBedPos();
      target = s;
      if (d > 14) this.state = 'follow'; // resume following if far
    } else {
      // follow player with offset
      const offAngle = (this.def.id === 'mechanic' ? 2.4 : -2.4);
      const offR = 2.2;
      target = {
        x: p.pos.x + Math.cos(offAngle) * offR,
        z: p.pos.z + Math.sin(offAngle + 1.2) * offR,
      };
    }
    if (target) {
      const dx = target.x - this.x, dz = target.z - this.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist > 0.7) {
        const speed = this.state === 'rest' || this.state === 'shelter' ? 4.2 : 5.6;
        const move = Math.min(dt * speed * 1.0, dist);
        this.x += (dx / dist) * move;
        this.z += (dz / dist) * move;
        this.yaw = Math.atan2(dx, dz);
      }
    }
    // keep within island
    const edge = Math.sqrt(this.x * this.x + this.z * this.z);
    if (edge > 100) { this.x *= 100 / edge; this.z *= 100 / edge; }
    const res = game.world.colliders.collide(this.x, this.z);
    this.x = res.x; this.z = res.z;
    this.mesh.position.set(this.x, terrainHeight(this.x, this.z), this.z);
    this.mesh.rotation.y = this.yaw;
    // animation
    const moving = !this.down && (Math.abs(target?.x - this.x) > 0.5 || Math.abs(target?.z - this.z) > 0.5);
    this.animator?.setState(this.down ? 'idle' : (moving ? 'walk' : 'idle'));
    this.animator?.update(dt, this.rig, { moving: moving && !this.down, jumping: false, sprinting: false, speedNorm: moving ? 0.7 : 0 });
    // downed: slow fall to side
    if (this.down) {
      this.mesh.rotation.z = lerpCompanion(this.mesh.rotation.z, 1.35, Math.min(1, dt * 4));
      this.mesh.position.y = terrainHeight(this.x, this.z) + 0.15;
    } else {
      this.mesh.rotation.z = lerpCompanion(this.mesh.rotation.z, 0, Math.min(1, dt * 4));
    }
  }

  serialize() {
    return { x: this.x, z: this.z, hp: this.hp, down: this.down, state: this.state };
  }
  load(data) {
    if (!data) return;
    this.x = data.x; this.z = data.z; this.hp = data.hp; this.down = !!data.down; this.state = data.state ?? 'follow';
  }
}

export class CompanionManager {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    const shelter = game.world.shelterMain;
    // place companions near the mansion
    this.companions = COMPANION_DEFS.map((def, i) => new Companion(scene, def, -3 + i * 6, -2 + i * 1));
  }

  update(dt) {
    for (const c of this.companions) c.update(dt, this.game);
  }

  rest() {
    for (const c of this.companions) if (!c.down) c.state = 'rest';
  }

  nearestTo(x, z) {
    let best = null, bd = Infinity;
    for (const c of this.companions) {
      const d = dist2(c.x, c.z, x, z);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }


  heal(amount) {
    for (const c of this.companions) {
      if (!c.down) c.heal(amount);
    }
  }

  serialize() { return this.companions.map(c => ({ x: c.x, z: c.z, hp: c.hp, down: c.down, state: c.state, id: c.def.id })); }

  load(data) {
    if (!Array.isArray(data)) return;
    for (const d of data) {
      const c = this.companions.find(c => c.def.id === d.id);
      if (c) c.load(d);
    }
  }
}
