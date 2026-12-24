// ============================================================
//  LAST SHELTER — day/night cycle & weather
// ============================================================
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { clamp, lerp, smoothstep } from './util.js';

export class Weather {
  constructor(game) {
    this.game = game;
    this.time = CONFIG.startTime; // 0..1 (0=dawn-ish, 0.5=noon, 1=dawn)
    this.speed = 1 / CONFIG.dayLength; // per real second
    this.weather = 'clear';
    this.weatherT = 0;
    this.weatherDuration = 70 + Math.random() * 80; // seconds until next weather change
    this.rain = false;
    this.fogNear = 60;
    this.fogFar = 200;
    this.rainParticles = null;
    this._build();
  }

  _build() {
    // ambient light
    this.ambient = new THREE.AmbientLight(0x9aa5a8, 0.35);
    this.game.scene.add(this.ambient);
    // sun
    this.sun = new THREE.DirectionalLight(0xfff2d0, 1.0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 200;
    this.sun.shadow.camera.left = -60; this.sun.shadow.camera.right = 60;
    this.sun.shadow.camera.top = 60; this.sun.shadow.camera.bottom = -60;
    this.game.scene.add(this.sun);
    this.sunTarget = new THREE.Object3D();
    this.sunTarget.position.set(0, 0, 0);
    this.game.scene.add(this.sunTarget);
    this.sun.target = this.sunTarget;
    // dim moon light at night
    this.moon = new THREE.DirectionalLight(0x5a6a8a, 0.15);
    this.moon.castShadow = false;
    this.game.scene.add(this.moon);
  }

  // get t = time of day, 0..1 where 0/1 = dawn/dusk, 0.5=noon
  get t() { return this.time; }
  get isNight() { return this.time < 0.08 || this.time > 0.92 || this.time > 1.05; }

  isNight() { return this.time < 0.06 || this.time > 0.94; }

  cycle(dt) {
    this.time = (this.time + this.speed * dt) % 1;
  }

  apply(dt, playerPos) {
    this.cycle(dt);
    // weather timer
    this.weatherT += dt;
    if (this.weatherT > this.weatherDuration) {
      this.weatherT = 0;
      this.weatherDuration = 70 + Math.random() * 80;
      const prev = this.weather;
      const opts = ['clear', 'cloudy', 'rain', 'fog'];
      let next = opts[Math.floor(Math.random() * opts.length)];
      if (next === prev) next = opts[Math.floor(Math.random() * opts.length)];
      this.weather = next;
      this.game.showToast?.(`Weather: ${next}`, 'info');
    }
    this.rain = this.weather === 'rain';
    // sun position
    const angle = (this.time - 0.25) * Math.PI * 2; // dawn at 0
    const sunX = Math.cos(angle) * 80;
    const sunY = Math.sin(angle) * 60;
    this.sun.position.set(sunX, Math.max(sunY, 4), sunX * 0.3);
    // colors / intensity
    const night = this.isNight() ? 1 : 0;
    const sunIntensity = night ? 0.05 : 0.85 + Math.sin((this.time - 0.25) * Math.PI * 2) * 0.35;
    this.sun.intensity = clamp(sunIntensity, 0, 1.2);
    this.sun.color.setHex(night ? 0x5a6a8a : 0xfff0c0);
    // ambient
    this.ambient.intensity = night ? 0.12 : 0.45;
    this.ambient.color.setHex(night ? 0x3a4662 : 0xdde4e0);
    // fog
    const clearNear = 55, clearFar = 200;
    const fogNear = 16, fogFar = 60;
    const rainNear = 40, rainFar = 90;
    const cloudyNear = 35, cloudyFar = 150;
    let near, far;
    if (this.weather === 'fog') { near = fogNear; far = fogFar; }
    else if (this.weather === 'rain') { near = rainNear; far = rainFar; }
    else if (this.weather === 'cloudy') { near = cloudyNear; far = cloudyFar; }
    else { near = clearNear; far = clearFar; }
    this.fogNear = near; this.fogFar = far;
    this.game.scene.fog = new THREE.Fog(this.isNight() ? 0x1a1f2e : 0xb8c4c0, near, far);
    // rain
    this._updateRain();
  }

  _updateRain() {
    if (!this.rain && this.rainParticles) {
      this.rainParticles.visible = false;
      return;
    }
    if (this.rain && !this.rainParticles) {
      // create rain particles
      const geo = new THREE.BufferGeometry();
      const N = 600;
      const pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 90;
        pos[i * 3 + 1] = Math.random() * 30 + 5;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const rain = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xaac0d0, size: 0.25, sizeAttenuation: true, transparent: true, opacity: 0.6 }));
      rain.userData.speed = 22;
      this.game.scene.add(rain);
      this.rainParticles = rain;
    }
    if (this.rain && this.rainParticles) {
      const pos = this.rainParticles.geometry.attributes.position;
      const arr = pos.array;
      const speed = this.rainParticles.userData.speed;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= speed * 0.016;
        if (arr[i + 1] < 0) { arr[i + 1] = 30; arr[i] = (Math.random() - 0.5) * 90; arr[i + 2] = (Math.random() - 0.5) * 90; }
      }
      pos.needsUpdate = true;
      // follow player
      const av = this.game.activeVehicle;
      const focus = av && av.driving ? av : this.game.player;
      this.rainParticles.position.x = focus.x ?? focus.pos.x;
      this.rainParticles.position.z = focus.z ?? focus.pos.z;
      this.rainParticles.visible = true;
    }
  }

  serialize() { return { time: this.time, weather: this.weather }; }
  load(data) { if (data) { this.time = data.time ?? this.time; this.weather = data.weather ?? this.weather; } }
}
