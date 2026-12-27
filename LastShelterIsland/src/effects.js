// ============================================================
//  LAST SHELTER — v3.2 environment effects
//  Rain streaks, dust motes, clouds, stars — all quality-aware.
// ============================================================
import * as THREE from 'three';
import { CONFIG } from './config.js';

const STREAK_LEN = 1.6;

export class Effects {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.quality = 1;           // 0.5 low, 0.75 medium, 1 high
    this.rainActive = false;
    this.time = 0;
    this._stars = null;
    this._clouds = [];
    this._rain = null;
    this._rainCount = 0;
    this._dust = null;
    this._building = true;
    this._buildStars();
    this._buildClouds();
    this._buildDust();
    this._buildRain(800);
    this._building = false;
  }

  // ---------------- stars ----------------
  _buildStars() {
    const N = 420;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 190 + Math.random() * 80;
      pos[i * 3] = Math.cos(ang) * rad;
      pos[i * 3 + 1] = 55 + Math.random() * 160;
      pos[i * 3 + 2] = Math.sin(ang) * rad;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xdde6ff, size: 0.9, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this._stars = new THREE.Points(geo, mat);
    this._stars.visible = false;
    this.scene.add(this._stars);
  }

  // ---------------- clouds ----------------
  _buildClouds() {
    this._clouds = [];
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, roughness: 1, flatShading: true, depthWrite: false });
    for (let i = 0; i < 9; i++) {
      const group = new THREE.Group();
      const n = 3 + Math.floor(Math.random() * 3);
      for (let j = 0; j < n; j++) {
        const blob = new THREE.Mesh(new THREE.SphereGeometry(6 + Math.random() * 7, 7, 6), mat);
        blob.position.set((Math.random() - 0.5) * 22, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 10);
        blob.scale.y = 0.42;
        group.add(blob);
      }
      const startX = (Math.random() - 0.5) * 260;
      const startZ = (Math.random() - 0.5) * 260;
      group.position.set(startX, 58 + Math.random() * 26, startZ);
      group.userData.speed = 0.6 + Math.random() * 0.9;
      this.scene.add(group);
      this._clouds.push(group);
    }
  }

  // ---------------- rain streaks ----------------
  _buildRain(n) {
    if (this._rain) { this.scene.remove(this._rain); this._rain.geometry.dispose(); this._rain.material.dispose(); }
    const N = n;
    this._rainCount = N;
    const pos = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) {
      const x = (Math.random() - 0.5) * 80;
      const y = Math.random() * 32;
      const z = (Math.random() - 0.5) * 80;
      pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z;
      pos[i * 6 + 3] = x; pos[i * 6 + 4] = y + STREAK_LEN; pos[i * 6 + 5] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xa8c4d4, transparent: true, opacity: 0.5, linewidth: 1, depthWrite: false });
    this._rain = new THREE.LineSegments(geo, mat);
    this._rain.visible = false;
    this.scene.add(this._rain);
  }

  setRain(on) {
    if (this.rainActive === on) return;
    this.rainActive = on;
    if (this._rain) this._rain.visible = on;
  }

  _updateRain(dt) {
    if (!this.rainActive || !this._rain) return;
    const pos = this._rain.geometry.attributes.position;
    const arr = pos.array;
    const speed = 21;
    for (let i = 0; i < arr.length; i += 6) {
      arr[i + 1] -= speed * dt; arr[i + 4] -= speed * dt;
      if (arr[i + 1] < 0) {
        arr[i + 1] = 32; arr[i + 4] = 32 + STREAK_LEN;
        arr[i] = (Math.random() - 0.5) * 80; arr[i + 3] = arr[i];
        arr[i + 2] = (Math.random() - 0.5) * 80; arr[i + 5] = arr[i + 2];
      }
    }
    pos.needsUpdate = true;
    // follow the player/vehicle
    const focus = this.game.activeVehicle?.driving ? this.game.activeVehicle : this.game.player;
    if (focus) {
      const fx = focus.x ?? focus.pos.x, fz = focus.z ?? focus.pos.z;
      this._rain.position.set(fx, 0, fz);
    }
  }

  // ---------------- dust motes ----------------
  _buildDust() {
    const N = 90;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 40;
      pos[i * 3 + 1] = 0.3 + Math.random() * 5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 40;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xd8c8a0, size: 0.12, transparent: true, opacity: 0.4, depthWrite: false, sizeAttenuation: true });
    this._dust = new THREE.Points(geo, mat);
    this.scene.add(this._dust);
  }

  _updateDust(dt) {
    if (!this._dust) return;
    const t = this.time;
    const pos = this._dust.geometry.attributes.position;
    const arr = pos.array;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] += Math.sin(t * 0.7 + i * 0.13) * 0.0018;
      arr[i] += Math.sin(t * 0.35 + i * 0.11) * 0.0035;
      arr[i + 2] += Math.cos(t * 0.3 + i * 0.07) * 0.0035;
    }
    pos.needsUpdate = true;
    const focus = this.game.activeVehicle?.driving ? this.game.activeVehicle : this.game.player;
    if (focus) {
      const fx = focus.x ?? focus.pos.x, fz = focus.z ?? focus.pos.z;
      this._dust.position.set(fx, 0, fz);
    }
  }

  // ---------------- clouds ----------------
  _updateClouds(dt) {
    for (const c of this._clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 170) c.position.x = -170;
    }
  }

  // ---------------- per-frame ----------------
  setQuality(q) {
    this.quality = q;
    const low = q <= 0.55;
    const high = q >= 1.0;
    if (this._stars) this._stars.visible = !low;
    this._clouds.forEach((c, i) => { c.visible = !low || (i % 3 === 0); });
    if (this._rain) this._rain.visible = this.rainActive && !low;
    if (this._dust) this._dust.visible = !low;
    // rebuild rain count based on quality
    const desired = low ? 0 : (q < 0.8 ? 520 : 1000);
    if (desired > 0 && this._rainCount !== desired) this._buildRain(desired);
    else if (desired === 0 && this._rain) this._rain.visible = false;
  }

  update(dt, isNight, isDay) {
    this.time += dt;
    this._updateRain(dt);
    this._updateDust(dt);
    this._updateClouds(dt);
    // stars fade on night
    if (this._stars) {
      const targetOpacity = isNight ? 0.85 : 0;
      const cur = this._stars.material.opacity;
      const next = cur + (targetOpacity - cur) * Math.min(1, dt * 1.5);
      this._stars.material.opacity = next;
      this._stars.visible = next > 0.04;
    }
  }

  dispose() {
    this.scene.remove(this._stars);
    this.scene.remove(this._rain);
    this.scene.remove(this._dust);
    for (const c of this._clouds) this.scene.remove(c);
  }
}
