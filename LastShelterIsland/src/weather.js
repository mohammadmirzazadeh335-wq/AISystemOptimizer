// ============================================================
//  LAST SHELTER — day/night cycle & weather
//  Sky shader color transitions, sun/moon, fog, rain trigger.
//  Effects (rain streaks, dust, stars, clouds) live in effects.js
// ============================================================
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { clamp, lerp } from './util.js';

export class Weather {
  constructor(game) {
    this.game = game;
    this.time = CONFIG.startTime; // 0..1 (0=dawn, 0.5=noon, 1=dawn)
    this.speed = 1 / CONFIG.dayLength; // per real second
    this.weather = 'clear';
    this.weatherT = 0;
    this.weatherDuration = 70 + Math.random() * 80; // seconds until next change
    this.rain = false;
    this.fogNear = 60;
    this.fogFar = 200;
    // cached objects — recreated once, updated in place (avoid per-frame GC churn)
    this._fog = null;
    this._skyTopInst = new THREE.Color();
    this._skyBottomInst = new THREE.Color();
    this._sunColorInst = new THREE.Color();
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
    this.sun.shadow.camera.far = 220;
    this.sun.shadow.camera.left = -70; this.sun.shadow.camera.right = 70;
    this.sun.shadow.camera.top = 70; this.sun.shadow.camera.bottom = -70;
    this.sun.shadow.bias = -0.0006;
    this.game.scene.add(this.sun);
    this.sunTarget = new THREE.Object3D();
    this.sunTarget.position.set(0, 0, 0);
    this.game.scene.add(this.sunTarget);
    this.sun.target = this.sunTarget;
    // moon
    this.moon = new THREE.DirectionalLight(0x5a6a8a, 0.22);
    this.moon.castShadow = false;
    this.game.scene.add(this.moon);
    // fill light — soft bounce from the sky
    this.skyFill = new THREE.HemisphereLight(0x8fb0c8, 0x3a3428, 0.55);
    this.game.scene.add(this.skyFill);
  }

  get t() { return this.time; }

  isNight() { return this.time < 0.06 || this.time > 0.94; }
  isDawn() { return this.time < 0.18 && this.time >= 0.06; }
  isDusk() { return this.time > 0.82 && this.time <= 0.94; }

  cycle(dt) {
    this.time = (this.time + this.speed * dt) % 1;
  }

  // color helpers — write into cached Color instances (no per-frame allocations)
  _skyTopColor() {
    const night = this.isNight();
    this._skyTopInst.setHex(night ? 0x1a2438 : this.isDawn() ? 0x6a86a8 : this.isDusk() ? 0x5a6a9a : 0x3d6a8e);
    return this._skyTopInst;
  }
  _skyBottomColor() {
    const night = this.isNight();
    this._skyBottomInst.setHex(night ? 0x141a28 : this.isDawn() ? 0xe8a878 : this.isDusk() ? 0xf09a5c : 0xbfd4dc);
    return this._skyBottomInst;
  }
  _sunColor() {
    const night = this.isNight();
    this._sunColorInst.setHex(night ? 0x5a6a8a : (this.isDawn() || this.isDusk()) ? 0xffd090 : 0xfff0c0);
    return this._sunColorInst;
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
    const sunX = Math.cos(angle) * 90;
    const sunY = Math.sin(angle) * 70;
    this.sun.position.set(sunX, Math.max(sunY, 4), sunX * 0.3);

    const night = this.isNight() ? 1 : 0;
    // sun intensity
    const sunIntensity = night ? 0.06 : 0.88 + Math.sin((this.time - 0.25) * Math.PI * 2) * 0.35;
    this.sun.intensity = clamp(sunIntensity, 0, 1.25);
    this.sun.color.copy(this._sunColor());
    // moon
    this.moon.intensity = night ? 0.26 : 0.05;
    this.moon.color.setHex(0x7a8aaa);
    this.moon.position.set(-sunX, Math.max(-sunY, 10), 0);
    // ambient
    this.ambient.intensity = night ? 0.18 : 0.5;
    this.ambient.color.setHex(night ? 0x2c3a52 : 0xdde4e0);
    this.skyFill.intensity = night ? 0.12 : 0.55;
    this.skyFill.color.setHex(night ? 0x28324a : 0x8fb0c8);
    this.skyFill.groundColor.setHex(night ? 0x181820 : 0x3a3428);

    // fog — wider at night, denser with rain/fog
    const clearNear = 55, clearFar = 210;
    const fogNear = 14, fogFar = 60;
    const rainNear = 36, rainFar = 85;
    const cloudyNear = 34, cloudyFar = 140;
    let near, far;
    if (this.weather === 'fog') { near = fogNear; far = fogFar; }
    else if (this.weather === 'rain') { near = rainNear; far = rainFar; }
    else if (this.weather === 'cloudy') { near = cloudyNear; far = cloudyFar; }
    else { near = clearNear; far = clearFar; }
    this.fogNear = near; this.fogFar = far;
    // update fog in place — creating THREE.Fog every frame forces GPU re-allocs
    const nightNow = this.isNight();
    if (!this._fog && this.game.scene.fog) this._fog = this.game.scene.fog;
    if (!this._fog) { this._fog = new THREE.Fog(0xb8c4c0, near, far); this.game.scene.fog = this._fog; }
    this._fog.color.setHex(nightNow ? 0x141a28 : 0xb8c4c0);
    this._fog.near = near; this._fog.far = far;
    if (this.game.scene.background instanceof THREE.Color) {
      this.game.scene.background.setHex(nightNow ? 0x0c1018 : 0xb8c4c0);
    } else {
      this.game.scene.background = new THREE.Color(nightNow ? 0x0c1018 : 0xb8c4c0);
    }

    // sky dome colors
    if (this.game.world && this.game.world.sky && this.game.world.sky.material) {
      const u = this.game.world.sky.material.uniforms;
      u.colorTop.value.copy(this._skyTopColor());
      u.colorBottom.value.copy(this._skyBottomColor());
    }

    // trigger effects (rain streaks etc.)
    if (this.game.effects) {
      this.game.effects.setRain(this.rain);
    }
  }

  serialize() { return { time: this.time, weather: this.weather }; }
  load(data) { if (data) { this.time = data.time ?? this.time; this.weather = data.weather ?? this.weather; } }
}
