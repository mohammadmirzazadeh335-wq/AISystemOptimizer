// ============================================================
//  LAST SHELTER — companions: mechanic & doctor AI
// ============================================================
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { terrainHeight } from './world.js';
import { dist2 } from './util.js';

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
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: this.def.color, roughness: 0.85 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.9, 4, 10), mat);
    body.position.y = 0.95; body.castShadow = true;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 10), new THREE.MeshStandardMaterial({ color: 0xc9a184, roughness: 0.7 }));
    head.position.y = 1.62;
    g.add(head);
    // legs
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.55, 3, 8), mat);
      leg.position.set(s * 0.2, 0.3, 0);
      g.add(leg);
    }
    // arms
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.6, 3, 8), mat);
      arm.position.set(s * 0.5, 1.1, 0);
      g.add(arm);
    }
    this.mesh = g;
    this.mesh.position.set(this.x, terrainHeight(this.x, this.z), this.z);
    this.scene.add(g);
  }

  takeDamage(amount) {
    if (this.down) return;
    this.hp -= amount;
    if (this.hp <= 0) { this.hp = 0; this.down = true; this.state = 'down'; }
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
