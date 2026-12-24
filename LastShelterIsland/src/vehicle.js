// ============================================================
//  LAST SHELTER — van vehicle (simple kinematics)
// ============================================================
import * as THREE from 'three';
import { terrainHeight } from './world.js';
import { clamp, dist2 } from './util.js';

export class Van {
  constructor(scene, startX, startZ, opts = {}) {
    this.scene = scene;
    this.kind = opts.kind || 'van';   // 'van' | 'truck' | 'pickup'
    this.color = opts.color ?? 0x6a7076;
    this.accel = opts.accel ?? 18;
    this.topSpeed = opts.topSpeed ?? 22;
    this.wheelRadius = opts.wheelRadius ?? 0.42;
    this.bodyW = opts.bodyW ?? 1.9;
    this.bodyD = opts.bodyD ?? 4.2;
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
    const W = this.bodyW, D = this.bodyD;
    // main body
    const bodyMat = new THREE.MeshStandardMaterial({ color: this.color, roughness: 0.5, metalness: 0.45 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, 1.45, D), bodyMat);
    body.position.y = 1.12; body.castShadow = true;
    g.add(body);
    // hood (front)
    const hood = new THREE.Mesh(new THREE.BoxGeometry(W - 0.15, 0.5, 1.0), bodyMat);
    hood.position.set(0, 1.55, -D / 2 + 0.55); hood.castShadow = true;
    g.add(hood);
    // cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.78, 1.35), new THREE.MeshStandardMaterial({ color: this.color, roughness: 0.45, metalness: 0.4 }));
    cab.position.set(0, 1.78, -D / 2 + 0.75); cab.castShadow = true;
    g.add(cab);
    // windshield + side windows
    const shieldMat = new THREE.MeshStandardMaterial({ color: 0x181e24, roughness: 0.15, metalness: 0.4, emissive: 0x0a1018 });
    const shield = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.4, 0.62), shieldMat);
    shield.position.set(0, 1.85, -D / 2 + 0.06);
    g.add(shield);
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.55), shieldMat);
      side.position.set(s * (W / 2 - 0.06), 1.85, -D / 2 + 0.75);
      side.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.add(side);
    }
    // bumper front & back
    const bumperMat = new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.6, metalness: 0.5 });
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, 0.28, 0.22), bumperMat);
    bumperF.position.set(0, 0.72, -D / 2 - 0.1);
    g.add(bumperF);
    const bumperB = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, 0.28, 0.22), bumperMat);
    bumperB.position.set(0, 0.72, D / 2 + 0.1);
    g.add(bumperB);
    // wheels
    this.wheels = [];
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 });
    const hubMat = new THREE.MeshStandardMaterial({ color: 0x8a8f94, metalness: 0.6, roughness: 0.4 });
    const wr = this.wheelRadius;
    const wheelPositions = [[-1.0, 1.25],[1.0, 1.25],[-1.0, -1.25],[1.0, -1.25]];
    for (const [wx, wz] of wheelPositions) {
      const w = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, 0.38, 14), wheelMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      w.add(tire);
      // hub
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(wr * 0.5, wr * 0.5, 0.4, 10), hubMat);
      hub.rotation.z = Math.PI / 2;
      w.add(hub);
      w.position.set(wx * (W / 2), 0.45, wz * (D / 2.4));
      g.add(w);
      this.wheels.push(w);
    }
    // headlights + taillights
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xffe9a1 });
    const tlMat = new THREE.MeshBasicMaterial({ color: 0xd8402f });
    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), hlMat);
      hl.position.set(s * (W / 2 - 0.3), 1.12, -D / 2 - 0.08);
      g.add(hl);
      const tl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), tlMat);
      tl.position.set(s * (W / 2 - 0.25), 1.12, D / 2 + 0.05);
      g.add(tl);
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
    const accel = (input.vertical ?? 0) * this.accel; // -1..1
    const steer = (input.horizontal ?? 0) * 2.2;
    this.speed += accel * dt;
    this.speed *= (1 - 0.9 * dt); // drag
    this.speed = clamp(this.speed, -6, this.topSpeed);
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
