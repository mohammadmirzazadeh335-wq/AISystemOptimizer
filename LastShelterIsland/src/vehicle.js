// ============================================================
//  LAST SHELTER — vehicles: van & pickup truck
//  Detailed 3D model, brake/reverse/lights, enter/exit animation,
//  chase-cam support, status display.
// ============================================================
import * as THREE from 'three';
import { terrainHeight } from './world.js';
import { clamp, dist2 } from './util.js';

export class Van {
  constructor(scene, startX, startZ, opts = {}) {
    this.scene = scene;
    this.kind = opts.kind || 'van';   // 'van' | 'pickup'
    this.color = opts.color ?? 0x6a7076;
    this.accel = opts.accel ?? 18;
    this.topSpeed = opts.topSpeed ?? 22;
    this.wheelRadius = opts.wheelRadius ?? 0.42;
    this.bodyW = opts.bodyW ?? 1.9;
    this.bodyD = opts.bodyD ?? 4.2;
    this.x = startX; this.z = startZ;
    this.yaw = 0;
    this.speed = 0;
    this.fuel = 0;
    this.body = 40;
    this.engine = 20;
    this.tires = 30;
    this.repaired = false;
    this.driving = false;
    this.lightsOn = false;
    this.gear = 'N'; // 'D' | 'N' | 'R'
    this._brake = false;
    this._wheelSpin = 0;
    this._enterT = 0; // 0 = outside, 1 = fully entered
    this._exitT = 0;
    this._headBeam = null;
    this._headLights = [];
    this._tailLights = [];
    this._reverseLight = null;
    this._buildMesh();
  }

  _buildMesh() {
    const g = new THREE.Group();
    const W = this.bodyW, D = this.bodyD;
    const mat = new THREE.MeshStandardMaterial({ color: this.color, roughness: 0.42, metalness: 0.5 });
    // --- chassis floor pan ---
    const pan = new THREE.Mesh(new THREE.BoxGeometry(W + 0.05, 0.22, D + 0.05), new THREE.MeshStandardMaterial({ color: 0x24282c, roughness: 0.8, metalness: 0.3 }));
    pan.position.y = 0.55; pan.castShadow = true;
    g.add(pan);
    if (this.kind === 'pickup') {
      // ----- PICKUP TRUCK: cab + cargo bed -----
      // cab
      const cab = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.95, 1.9), mat);
      cab.position.set(0, 1.28, -D / 2 + 1.0); cab.castShadow = true;
      g.add(cab);
      // hood (sloped)
      const hood = new THREE.Mesh(new THREE.BoxGeometry(W - 0.15, 0.42, 1.0), mat);
      hood.position.set(0, 1.06, -D / 2 + 0.35);
      hood.rotation.x = 0.08;
      hood.castShadow = true;
      g.add(hood);
      // bed walls
      const wallMat = mat;
      const bedW = W - 0.1, bedD = D - 2.2;
      const bed = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.06, bedD), new THREE.MeshStandardMaterial({ color: this.color, roughness: 0.75, metalness: 0.2 }));
      bed.position.set(0, 1.05, D / 2 - bedD / 2 - 0.05);
      bed.castShadow = true;
      g.add(bed);
      for (const s of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, bedD), wallMat);
        wall.position.set(s * (bedW / 2 - 0.05), 1.36, D / 2 - bedD / 2 - 0.05);
        wall.castShadow = true;
        g.add(wall);
      }
      const tailWall = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.62, 0.1), wallMat);
      tailWall.position.set(0, 1.36, D / 2 - 0.05);
      tailWall.castShadow = true;
      g.add(tailWall);
      // windshield
      const shieldMat = new THREE.MeshStandardMaterial({ color: 0x1a2228, roughness: 0.12, metalness: 0.45, emissive: 0x05090d });
      const shield = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.35, 0.62), shieldMat);
      shield.position.set(0, 1.62, -D / 2 + 1.95);
      shield.rotation.x = -0.12;
      g.add(shield);
      // side windows
      for (const s of [-1, 1]) {
        const side = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.55), shieldMat);
        side.position.set(s * (W / 2 - 0.04), 1.55, -D / 2 + 1.85);
        side.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        g.add(side);
      }
      // mirrors
      for (const s of [-1, 1]) {
        const stem = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.3), new THREE.MeshStandardMaterial({ color: 0x1a1a1a }));
        stem.position.set(s * (W / 2 + 0.16), 1.5, -D / 2 + 0.4);
        g.add(stem);
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.2, 0.05), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3, metalness: 0.7 }));
        mirror.position.set(s * (W / 2 + 0.28), 1.52, -D / 2 + 0.4);
        g.add(mirror);
      }
    } else {
      // ----- VAN -----
      const body = new THREE.Mesh(new THREE.BoxGeometry(W, 1.5, D), mat);
      body.position.y = 1.15; body.castShadow = true;
      g.add(body);
      // hood
      const hood = new THREE.Mesh(new THREE.BoxGeometry(W - 0.15, 0.42, 0.95), mat);
      hood.position.set(0, 1.62, -D / 2 + 0.5); hood.castShadow = true;
      g.add(hood);
      // cab windshield
      const shieldMat = new THREE.MeshStandardMaterial({ color: 0x161c22, roughness: 0.15, metalness: 0.4, emissive: 0x0a1018 });
      const shield = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.35, 0.6), shieldMat);
      shield.position.set(0, 1.88, -D / 2 + 0.06);
      g.add(shield);
      // roof rack rails
      for (const s of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.6 }));
        rail.rotation.x = Math.PI / 2;
        rail.position.set(s * (W / 2 - 0.2), 1.98, D / 4);
        g.add(rail);
      }
      // side windows
      for (const s of [-1, 1]) {
        const side = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.5), shieldMat);
        side.position.set(s * (W / 2 - 0.04), 1.78, -D / 2 + 0.55);
        side.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        g.add(side);
      }
      // exhaust pipe
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.8, 8), new THREE.MeshStandardMaterial({ color: 0x6a6e72, roughness: 0.5, metalness: 0.8 }));
      exhaust.position.set(W / 2 - 0.2, 0.5, D / 2 + 0.05);
      exhaust.rotation.x = 0.35;
      g.add(exhaust);
    }
    // bumpers
    const bumperMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.6, metalness: 0.6 });
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(W + 0.15, 0.26, 0.25), bumperMat);
    bumperF.position.set(0, 0.78, -D / 2 - 0.12);
    g.add(bumperF);
    const bumperB = new THREE.Mesh(new THREE.BoxGeometry(W + 0.15, 0.26, 0.25), bumperMat);
    bumperB.position.set(0, 0.78, D / 2 + 0.12);
    g.add(bumperB);
    // wheels
    this.wheels = [];
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.9 });
    const hubMat = new THREE.MeshStandardMaterial({ color: 0x90959a, metalness: 0.7, roughness: 0.35 });
    const wr = this.wheelRadius;
    const wheelX = this.kind === 'pickup' ? 0.95 : 1.0;
    const wheelOffsetD = this.kind === 'pickup' ? D * 0.33 : D * 0.28;
    const wheelPositions = [[-wheelX, wheelOffsetD], [wheelX, wheelOffsetD], [-wheelX, -wheelOffsetD], [wheelX, -wheelOffsetD]];
    for (const [wx, wz] of wheelPositions) {
      const w = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, 0.42, 14), wheelMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      w.add(tire);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(wr * 0.45, wr * 0.45, 0.44, 10), hubMat);
      hub.rotation.z = Math.PI / 2;
      w.add(hub);
      w.position.set(wx * (W / 2), 0.45, wz);
      g.add(w);
      this.wheels.push(w);
    }
    // headlights
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xffe9a1 });
    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), hlMat);
      hl.position.set(s * (W / 2 - 0.3), 1.15, -D / 2 - 0.1);
      g.add(hl);
      this._headLights.push(hl);
    }
    // headlight beam (hidden by default)
    const beam = new THREE.SpotLight(0xffeec0, 0, 18, 0.7, 0.5, 1.2);
    beam.position.set(0, 1.2, -D / 2 + 0.2);
    const beamTarget = new THREE.Object3D();
    beamTarget.position.set(0, 0.5, -D / 2 - 10);
    g.add(beamTarget);
    beam.target = beamTarget;
    g.add(beam);
    this._headBeam = beam;
    // tail lights
    const tlMat = new THREE.MeshBasicMaterial({ color: 0x551511 });
    for (const s of [-1, 1]) {
      const tl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), tlMat.clone());
      tl.position.set(s * (W / 2 - 0.25), 1.12, D / 2 + 0.1);
      g.add(tl);
      this._tailLights.push(tl);
    }
    // reverse light (white, off by default)
    const rlMat = new THREE.MeshBasicMaterial({ color: 0x222222 });
    this._reverseLight = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), rlMat);
    this._reverseLight.position.set(0, 0.95, D / 2 + 0.1);
    g.add(this._reverseLight);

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
    if (game.inventory.count('fuel') < n) n = game.inventory.count('fuel');
    if (n <= 0) return false;
    game.inventory.remove('fuel', n);
    this.fuel = Math.min(100, this.fuel + n * 5);
    return true;
  }

  toggleDrive(game) {
    if (!this.repaired) {
      game.showToast(`${this.kind === 'pickup' ? 'Pickup truck' : 'Van'} is not repaired yet`, 'warn');
      return;
    }
    this.driving = !this.driving;
    if (this.driving) {
      this._enterT = 0; // start enter animation
      game.audio?.play('engineStart');
    } else {
      this._exitT = 0; // start exit animation
      game.audio?.play('ui');
    }
  }

  toggleLights() {
    this.lightsOn = !this.lightsOn;
    this._applyLights();
  }

  _applyLights() {
    const on = this.lightsOn;
    for (const l of this._headLights) l.material.color.setHex(on ? 0xffe9a1 : 0x2a2418);
    if (this._headBeam) this._headBeam.intensity = on ? 2.6 : 0;
    // tail lights follow lights too
    // (brake/reverse states handled in update)
  }

  _applyBrakeLights() {
    const braking = this._brake || this.gear === 'R';
    for (const t of this._tailLights) t.material.color.setHex(braking ? 0xff4030 : (this.lightsOn ? 0x8a2a1a : 0x551511));
    if (this._reverseLight) this._reverseLight.material.color.setHex(this.gear === 'R' ? 0xeeeeee : 0x222222);
  }

  enterAnimActive() { return this.driving && this._enterT < 1; }
  exitAnimActive() { return !this.driving && this._exitT > 0 && this._exitT < 1; }

  update(dt, game) {
    if (!this.driving) {
      if (this._exitT > 0 && this._exitT < 1) this._exitT = Math.min(1, this._exitT + dt * 2.4);
      this._applyBrakeLights();
      return;
    }
    if (this._enterT < 1) this._enterT = Math.min(1, this._enterT + dt * 2.4);
    // --- kinematics ---
    const input = game.input;
    const vertical = input.vertical ?? 0;
    const steer = (input.horizontal ?? 0);
    // brake: Space held while driving
    this._brake = (input.key ? input.key('Space') : false);
    const brakeForce = this._brake ? 26 : 0;
    // gear logic
    if (vertical > 0.1) this.gear = 'D';
    else if (vertical < -0.1) this.gear = 'R';
    else if (Math.abs(this.speed) < 0.4) this.gear = 'N';
    else this.gear = this.gear === 'R' ? 'N' : 'D'; // coast: hold current gear until stop

    // acceleration
    let accel = 0;
    if (this.gear === 'D' && !this._brake && this.fuel > 0) accel = vertical * this.accel;
    else if (this.gear === 'R' && !this._brake && this.fuel > 0) accel = -vertical * this.accel * 0.45; // S = reverse
    this.speed += accel * dt;
    // drag + brake
    this.speed -= this.speed * 1.0 * dt;
    if (this._brake) this.speed -= Math.sign(this.speed) * brakeForce * dt;
    this.speed = clamp(this.speed, -7, this.topSpeed);
    if (this._brake && Math.abs(this.speed) < 0.6) this.speed = 0;

    // steering (speed-dependent, gentle at low speed)
    const steerEffect = steer * 2.3 * (0.4 + Math.min(1, Math.abs(this.speed) / 10)) * (this.speed < 0 ? -1 : 1);
    this.yaw -= steerEffect * dt;

    // move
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
    // roll into steering
    this.mesh.rotation.z = clamp(-steer * 0.05 * Math.abs(this.speed) / this.topSpeed, -0.14, 0.14);

    // wheels spin + steering yaw on front wheels (indices 2,3)
    this._wheelSpin += (this.speed / Math.max(0.1, this.wheelRadius)) * dt;
    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i];
      w.rotation.x = this._wheelSpin;
      w.rotation.y = (i === 2 || i === 3) ? steer * 0.35 : 0;
    }

    // fuel drain
    if (Math.abs(this.speed) > 0.5) this.fuel = Math.max(0, this.fuel - dt * (0.55 + Math.abs(this.speed) * 0.045));
    if (this.fuel <= 0 && Math.abs(this.speed) > 0.4) {
      this.speed = 0;
      game.showToast('Vehicle is out of fuel!', 'warn');
      this.driving = false;
    }
    // damage from travel
    if (Math.abs(this.speed) > this.topSpeed * 0.85 && this.body < 40) {
      this.body = Math.max(0, this.body - dt * 1.5);
    }

    // lights state (full beam when on, brake/reverse lights)
    this._applyBrakeLights();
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
    this.mesh.position.set(this.x, terrainHeight(this.x, this.z) + 0.35, this.z);
    this.mesh.rotation.y = this.yaw;
  }
}
