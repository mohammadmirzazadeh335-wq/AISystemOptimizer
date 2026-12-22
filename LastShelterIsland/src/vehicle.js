// ============================================================
//  LAST SHELTER — van vehicle (simple kinematics)
// ============================================================
import * as THREE from 'three';
import { terrainHeight } from './world.js';
import { clamp, dist2 } from './util.js';

export class Van {
  constructor(scene, startX, startZ) {
    this.scene = scene;
    this.x = startX; this.z = startZ;
    this.yaw = 0;
    this.speed = 0;
    this.fuel = 0;          // 0..100 (tank)
    this.body = 40;         // 0..100
    this.engine = 20;       // 0..100
    this.tires = 30;        // 0..100
    this.repaired = false;
    this.driving = false;
    this._buildMesh();
  }

  _buildMesh() {
    const g = new THREE.Group();
    // body
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x6a7076, roughness: 0.55, metalness: 0.4 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 4.2), bodyMat);
    body.position.y = 1.15; body.castShadow = true;
    g.add(body);
    // cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.85, 1.5), new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.5, metalness: 0.3 }));
    cab.position.set(0, 1.85, -1.4); cab.castShadow = true;
    g.add(cab);
    // windshield
    const shield = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.7), new THREE.MeshStandardMaterial({ color: 0x101820, roughness: 0.2, metalness: 0.4, emissive: 0x050a10 }));
    shield.position.set(0, 2.0, -2.05); g.add(shield);
    // wheels
    this.wheels = [];
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });
    const wheelPositions = [[-1.0, 1.3],[1.0, 1.3],[-1.0, -1.3],[1.0, -1.3]];
    for (const [wx, wz] of wheelPositions) {
      const w = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.35, 12), wheelMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      w.add(tire);
      w.position.set(wx, 0.45, wz);
      g.add(w);
      this.wheels.push(w);
    }
    // headlights
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xffe9a1 });
    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), lightMat);
      hl.position.set(s * 0.6, 1.15, -2.15);
      g.add(hl);
    }
    this.mesh = g;
    this.mesh.position.set(this.x, terrainHeight(this.x, this.z) + 0.35, this.z);
    this.scene.add(g);
  }

  get health() { return Math.min(this.body, this.engine, this.tires); }

  isRepairable() { return this.engine >= 60 && this.tires >= 60 && this.body >= 50; }

  repair(game, part) {
    if (part === 'body' && game.inventory.has('metal', 4) && game.inventory.has('plastic', 2)) {
      game.inventory.remove('metal', 4); game.inventory.remove('plastic', 2);
      this.body = 100; return true;
    }
    if (part === 'engine' && game.inventory.has('metal', 4) && game.inventory.has('circuit', 1) && game.inventory.has('battery', 1)) {
      game.inventory.remove('metal', 4); game.inventory.remove('circuit', 1); game.inventory.remove('battery', 1);
      this.engine = 100; return true;
    }
    if (part === 'tires' && game.inventory.has('plastic', 2)) {
      game.inventory.remove('plastic', 2);
      this.tires = 100; return true;
    }
    if (part === 'fuel' && game.inventory.has('metal', 2) && game.inventory.has('fuel', 3)) {
      game.inventory.remove('metal', 2); game.inventory.remove('fuel', 3);
      this.fuel = 60; return true;
    }
    return false;
  }

  fillFuel(game, n = 15) {
    // consume fuel from inventory
    if (game.inventory.count('fuel') < n) n = game.inventory.count('fuel');
    if (n <= 0) return false;
    game.inventory.remove('fuel', n);
    this.fuel = Math.min(100, this.fuel + n * 5);
    return true;
  }

  toggleDrive(game) {
    if (!this.repaired) {
      game.showToast('The van is not repaired yet', 'warn');
      return;
    }
    this.driving = !this.driving;
    game.audio?.play('ui');
  }

  update(dt, game) {
    if (!this.driving) {
      // idle
      return;
    }
    // simple kinematics
    const input = game.input;
    const accel = (input.vertical ?? 0) * 18; // -1..1
    const steer = (input.horizontal ?? 0) * 2.2;
    this.speed += accel * dt;
    this.speed *= (1 - 0.9 * dt); // drag
    this.speed = clamp(this.speed, -6, 22);
    this.yaw -= steer * dt * (Math.abs(this.speed) / 8 + 0.4);
    const dx = Math.sin(this.yaw), dz = Math.cos(this.yaw);
    this.x += dx * this.speed * dt;
    this.z += dz * this.speed * dt;
    // bounds
    const edge = Math.sqrt(this.x * this.x + this.z * this.z);
    if (edge > 100) { const s = 100 / edge; this.x *= s; this.z *= s; this.speed = 0; }
    // terrain
    const ty = terrainHeight(this.x, this.z);
    this.mesh.position.set(this.x, ty + 0.35, this.z);
    this.mesh.rotation.y = this.yaw;
    this.mesh.rotation.z = clamp(-steer * 0.02 * Math.abs(this.speed), -0.15, 0.15);
    // wheels spin
    for (const w of this.wheels) { w.rotation.x += (this.speed / 0.4) * dt; w.rotation.y = 0; }
    // fuel drain
    if (Math.abs(this.speed) > 0.5) this.fuel = Math.max(0, this.fuel - dt * (0.6 + Math.abs(this.speed) * 0.05));
    if (this.fuel <= 0) { this.speed = 0; game.showToast('Van is out of fuel!', 'warn'); this.driving = false; }
    // damage from high speed bumps
    // (kept simple)
    // fade out body damage over time if driving
  }

  dispose() {
    if (this.mesh && this.mesh.parent) this.mesh.parent.remove(this.mesh);
  }

  serialize() {
    return { x: this.x, z: this.z, yaw: this.yaw, fuel: this.fuel, body: this.body, engine: this.engine, tires: this.tires, repaired: this.repaired, driving: this.driving };
  }

  load(data) {
    if (!data) return;
    this.x = data.x; this.z = data.z; this.yaw = data.yaw;
    this.fuel = data.fuel ?? this.fuel;
    this.body = data.body ?? this.body;
    this.engine = data.engine ?? this.engine;
    this.tires = data.tires ?? this.tires;
    this.repaired = !!data.repaired;
    this.driving = false; // always exit drive mode on load
    this.mesh.position.set(this.x, terrainHeight(this.x, this.z) + 0.35, this.z);
    this.mesh.rotation.y = this.yaw;
  }
}
