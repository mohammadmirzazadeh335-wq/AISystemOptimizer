// ============================================================
//  LAST SHELTER — Tank: full model, tread animation, turret, repairs
// ============================================================
import * as THREE from 'three';
import { terrainHeight } from './world.js';
import { clamp, dist2 } from './util.js';

export class Tank {
  constructor(scene, startX, startZ, opts = {}) {
    this.scene = scene;
    this.kind = 'tank';
    this.color = opts.color ?? 0x3a4038;
    this.accel = opts.accel ?? 10;
    this.topSpeed = opts.topSpeed ?? 12;
    this.x = startX; this.z = startZ;
    this.yaw = opts.yaw ?? 0;
    this.speed = 0;
    this.fuel = 0;
    this.body = 40;
    this.engine = 20;
    this.tires = 30; // tracks
    this.repaired = false;
    this.driving = false;
    this.lightsOn = false;
    this._wheelSpin = 0;
    this._treadSpin = 0;
    this._turretYaw = 0;
    this._headBeam = null;
    this._headLights = [];
    this._tailLights = [];
    this._headlamp = null;
    this._buildMesh();
  }

  _buildMesh() {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: this.color, roughness: 0.75, metalness: 0.3, flatShading: true });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a2e2a, roughness: 0.85, metalness: 0.15 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x555a54, roughness: 0.45, metalness: 0.6 });

    // --- treads (left/right) ---
    this._treads = [];
    for (const s of [-1, 1]) {
      const tread = new THREE.Group();
      // track band (box)
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.1, 4.8), new THREE.MeshStandardMaterial({ color: 0x1a1c1a, roughness: 0.95 }));
      band.position.y = 0.6; band.castShadow = true;
      tread.add(band);
      // wheels in tread (visual bumps)
      for (let i = 0; i < 5; i++) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.1, 12), metalMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(0, 0.62, -1.8 + i * 0.9);
        tread.add(w);
      }
      tread.position.set(s * 1.25, 0, 0);
      g.add(tread);
      this._treads.push(tread);
    }
    // --- chassis ---
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 4.6), mat);
    hull.position.y = 1.35; hull.castShadow = true;
    g.add(hull);
    // armor skirt on sides
    for (const s of [-1, 1]) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.55, 4.1), darkMat);
      skirt.position.set(s * 1.45, 1.5, 0);
      skirt.castShadow = true;
      g.add(skirt);
    }
    // front armor plate (sloped)
    const belly = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.5, 0.6), darkMat);
    belly.position.set(0, 1.1, -2.45);
    belly.rotation.x = 0.5;
    g.add(belly);
    // rear engine deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.45, 1.1), darkMat);
    deck.position.set(0, 1.9, 1.75);
    g.add(deck);
    // exhaust pipes
    for (const s of [-1, 1]) {
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.9, 8), metalMat);
      ex.position.set(s * 0.5, 2.15, 2.1);
      ex.rotation.x = 0.35;
      g.add(ex);
    }

    // --- turret (group for rotational animation) ---
    const turret = new THREE.Group();
    turret.position.set(0, 2.05, -0.3);
    g.add(turret);
    this._turret = turret;
    const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 0.55, 16), mat);
    turretBase.position.y = 0.3; turretBase.castShadow = true;
    turret.add(turretBase);
    // turret crest
    const crest = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mat);
    crest.position.y = 0.55; crest.castShadow = true;
    turret.add(crest);
    // hatch
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 10), metalMat);
    hatch.position.set(0.3, 0.85, 0.2);
    turret.add(hatch);
    // barrel
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 3.4, 10), metalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.35, -2.0);
    barrel.castShadow = true;
    turret.add(barrel);
    // muzzle brake
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.42, 10), metalMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.35, -3.55);
    turret.add(muzzle);
    // MG
    const mg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.75), darkMat);
    mg.position.set(-0.35, 0.42, -0.9);
    turret.add(mg);

    // lights
    const hlMat = new THREE.MeshBasicMaterial({ color: 0x2a2418 });
    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), hlMat.clone());
      hl.position.set(s * 0.8, 1.85, -2.25);
      g.add(hl);
      this._headLights.push(hl);
    }
    const beam = new THREE.SpotLight(0xffeec0, 0, 22, 0.55, 0.5, 1.2);
    beam.position.set(0, 1.9, -2.2);
    const beamTarget = new THREE.Object3D();
    beamTarget.position.set(0, 0.4, -12);
    g.add(beamTarget);
    beam.target = beamTarget;
    g.add(beam);
    this._headBeam = beam;
    // tail lights
    for (const s of [-1, 1]) {
      const tl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), new THREE.MeshBasicMaterial({ color: 0x551511 }));
      tl.position.set(s * 0.8, 1.4, 2.35);
      g.add(tl);
      this._tailLights.push(tl);
    }

    this.mesh = g;
    this.mesh.position.set(this.x, terrainHeight(this.x, this.z) + 0.1, this.z);
    this.mesh.rotation.y = this.yaw;
    this.scene.add(g);
  }

  get health() { return Math.min(this.body, this.engine, this.tires); }
  isRepairable() { return this.engine >= 55 && this.tires >= 55 && this.body >= 45; }

  repair(game, part) {
    if (part === 'body' && game.inventory.has('metal', 5) && game.inventory.has('plastic', 3)) {
      game.inventory.remove('metal', 5); game.inventory.remove('plastic', 3);
      this.body = 100; return true;
    }
    if (part === 'engine' && game.inventory.has('metal', 5) && game.inventory.has('circuit', 2) && game.inventory.has('battery', 2)) {
      game.inventory.remove('metal', 5); game.inventory.remove('circuit', 2); game.inventory.remove('battery', 2);
      this.engine = 100; return true;
    }
    if (part === 'tires' && game.inventory.has('plastic', 4) && game.inventory.has('rubber', 1) === false) {
      if (game.inventory.count('plastic') >= 4) {
        game.inventory.remove('plastic', 4);
        this.tires = 100; return true;
      }
      return false;
    }
    if (part === 'fuel' && game.inventory.has('metal', 3) && game.inventory.has('fuel', 4)) {
      game.inventory.remove('metal', 3); game.inventory.remove('fuel', 4);
      this.fuel = 70; return true;
    }
    return false;
  }

  fillFuel(game, n = 20) {
    if (game.inventory.count('fuel') < n) n = game.inventory.count('fuel');
    if (n <= 0) return false;
    game.inventory.remove('fuel', n);
    this.fuel = Math.min(100, this.fuel + n * 4);
    return true;
  }

  toggleDrive(game) {
    if (!this.repaired) {
      game.showToast('Tank is not repaired yet', 'warn');
      return;
    }
    this.driving = !this.driving;
    if (this.driving) game.audio?.play('engineStart');
    else game.audio?.play('ui');
  }

  toggleLights() {
    this.lightsOn = !this.lightsOn;
    this._applyLights();
  }
  _applyLights() {
    for (const l of this._headLights) l.material.color.setHex(this.lightsOn ? 0xffeecc : 0x2a2418);
    if (this._headBeam) this._headBeam.intensity = this.lightsOn ? 3.2 : 0;
  }

  update(dt, game) {
    if (!this.driving) return;
    const input = game.input;
    const vertical = input.vertical ?? 0;
    const steer = (input.horizontal ?? 0);
    const brake = input.key ? input.key('Space') : false;

    // tanks drive on tracks: steering = differential arc + slow speed
    let accel = 0;
    if (vertical > 0.1) accel = vertical * this.accel;
    else if (vertical < -0.1) accel = vertical * this.accel * 0.55;
    if (brake) accel = -Math.sign(this.speed) * 18;
    this.speed += accel * dt;
    this.speed -= this.speed * 1.2 * dt;
    this.speed = clamp(this.speed, -5, this.topSpeed);

    // arc steering (tanks rotate faster at low speed)
    const turnEffect = steer * (0.55 + 0.75 * Math.max(0.2, 1 - Math.abs(this.speed) / this.topSpeed)) * (this.speed < 0 ? -1 : 1);
    this.yaw += turnEffect * dt * (Math.abs(this.speed) > 0.2 ? 1 : 0.35);

    const dx = Math.sin(this.yaw), dz = Math.cos(this.yaw);
    this.x += dx * this.speed * dt;
    this.z += dz * this.speed * dt;

    // bounds
    const edge = Math.sqrt(this.x * this.x + this.z * this.z);
    if (edge > 100) { const s = 100 / edge; this.x *= s; this.z *= s; this.speed = 0; }

    const ty = terrainHeight(this.x, this.z);
    this.mesh.position.set(this.x, ty + 0.1, this.z);
    this.mesh.rotation.y = this.yaw;

    // tread animation
    this._treadSpin += this.speed * 0.8 * dt;
    for (const t of this._treads) {
      t.position.z = Math.sin(this._treadSpin) * 0.03; // subtle rumble
    }

    // turret tracks goal (player) smoothly
    const turretGoal = Math.atan2((this._targetX ?? game.player.pos.x) - this.x, (this._targetZ ?? game.player.pos.z) - this.z) - this.yaw;
    const norm = Math.atan2(Math.sin(turretGoal), Math.cos(turretGoal));
    this._turretYaw = this._turretYaw + (norm - this._turretYaw) * Math.min(1, dt * 4);
    this._turret.rotation.y = this._turretYaw;

    // engine bob
    this.mesh.position.y = ty + 0.1 + Math.sin(performance.now() * 0.006) * 0.03 * Math.min(1, Math.abs(this.speed) / 6);

    // fuel drain
    if (Math.abs(this.speed) > 0.5) this.fuel = Math.max(0, this.fuel - dt * (0.5 + Math.abs(this.speed) * 0.055));
    if (this.fuel <= 0 && Math.abs(this.speed) > 0.4) {
      this.speed = 0;
      game.showToast('Tank is out of fuel!', 'warn');
      this.driving = false;
    }
    // tracks damage over time
    if (Math.abs(this.speed) > this.topSpeed * 0.75 && this.tires < 50) this.tires = Math.max(0, this.tires - dt * 1.4);
  }

  dispose() {
    if (this.mesh && this.mesh.parent) this.mesh.parent.remove(this.mesh);
  }

  serialize() {
    return { x: this.x, z: this.z, yaw: this.yaw, fuel: this.fuel, body: this.body, engine: this.engine, tires: this.tires, repaired: this.repaired, driving: this.driving, lightsOn: this.lightsOn };
  }

  load(data) {
    if (!data) return;
    this.x = data.x; this.z = data.z; this.yaw = data.yaw;
    this.fuel = data.fuel ?? this.fuel;
    this.body = data.body ?? this.body;
    this.engine = data.engine ?? this.engine;
    this.tires = data.tires ?? this.tires;
    this.repaired = !!data.repaired;
    this.lightsOn = !!data.lightsOn;
    this.driving = false;
    this._applyLights();
    this.mesh.position.set(this.x, terrainHeight(this.x, this.z) + 0.1, this.z);
    this.mesh.rotation.y = this.yaw;
  }
}
