// ============================================================
//  LAST SHELTER — shelter: upgrades & visual effects
// ============================================================
import * as THREE from 'three';
import { UPGRADES } from './config.js';
import { terrainHeight, waterLevel } from './world.js';

export class Shelter {
  constructor(game) {
    this.game = game;
    this.upgrades = []; // ids
    this.garden = false;
    this.lightsOn = false;
    this.fence = null;
    this.windowsMesh = null;
    this.generatorMesh = null;
    this.lightGroup = null;
    this.lightGroupMesh = null;
    this._disposables = new Set();
    this._buildBase();
  }

  _track(obj) {
    this._disposables.add(obj);
    return obj;
  }

  dispose() {
    for (const obj of this._disposables) {
      try { obj.parent?.remove(obj); } catch (e) {}
    }
    this._disposables.clear();
    this.fence = null; this.generatorMesh = null; this.lightGroup = null; this.generatorLights = null;
    if (this.lightGroup && this.lightGroup.parent) this.lightGroup.parent.remove(this.lightGroup);
  }

  _buildBase() {
    // initialize visuals (hidden initially)
    this.lightGroup = new THREE.Group();
    this.lightGroup.visible = false;
    this.game.scene.add(this.lightGroup);
    this._track(this.lightGroup);
  }

  upgradesAvailable() {
    return UPGRADES.filter(u => !this.upgrades.includes(u.id));
  }

  canCraft(id) {
    const up = UPGRADES.find(u => u.id === id);
    if (!up || this.upgrades.includes(id)) return false;
    return this.game.inventory.has(Object.keys(up.needs)[0], 1) || this._hasAll(up.needs);
  }

  _hasAll(needs) {
    for (const [k, n] of Object.entries(needs)) if (this.game.inventory.count(k) < n) return false;
    return true;
  }

  craft(id) {
    const up = UPGRADES.find(u => u.id === id);
    if (!up || this.upgrades.includes(id)) return { ok: false, reason: 'Already done' };
    if (!this._hasAll(up.needs)) return { ok: false, reason: 'Not enough materials' };
    for (const [k, n] of Object.entries(up.needs)) this.game.inventory.remove(k, n);
    this.upgrades.push(id);
    this._applyVisual(id);
    this.game.audio?.play('upgrade');
    return { ok: true };
  }

  _applyVisual(id) {
    const z = this.game.world.shelterMain;
    const scene = this.game.scene;
    const cx = 2, cz = 2; // shelter center-ish
    if (id === 'fence') {
      // build perimeter fence
      const fence = new THREE.Group();
      const fenceMat = new THREE.MeshStandardMaterial({ color: 0x4a3f33, roughness: 0.9 });
      const w = 26, d = 20, h = 2.2;
      const mk = (x0, z0, x1, z1) => {
        const dx = x1 - x0, dz = z1 - z0;
        const len = Math.sqrt(dx * dx + dz * dz);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, h, 0.25), fenceMat);
        const dirx = -dz / len, dirz = dx / len;
        const steps = Math.max(1, Math.floor(len / 2.4));
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const px = x0 + dx * t, pz = z0 + dz * t;
          const p = post.clone();
          p.position.set(cx + px, 0, cz + pz);
          p.position.y = terrainHeight(cx + px, cz + pz) + h / 2;
          fence.add(p);
        }
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, len), fenceMat);
        const ang = Math.atan2(dz, dx);
        rail.position.set(cx + (x0 + x1) / 2, 0, cz + (z0 + z1) / 2);
        rail.position.y = terrainHeight(cx + (x0 + x1) / 2, cz + (z0 + z1) / 2) + 1.0;
        rail.rotation.y = -ang;
        rail.rotation.y = Math.atan2(dz, dx) + Math.PI / 2;
        fence.add(rail);
      };
      // corners
      const corners = [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];
      mk(-w/2,-d/2, w/2,-d/2);
      mk(w/2,-d/2, w/2, d/2);
      mk(w/2, d/2,-w/2, d/2);
      mk(-w/2, d/2,-w/2,-d/2);
      this.fence = fence;
      scene.add(fence);
      this._track(fence);
    } else if (id === 'generator') {
      // generator + lights
      const gen = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 1.6), new THREE.MeshStandardMaterial({ color: 0x3a4045, roughness: 0.6, metalness: 0.5 }));
      gen.position.set(cx + 9, terrainHeight(cx + 9, cz - 4) + 0.7, cz - 4);
      gen.castShadow = true;
      scene.add(gen);
      this.generatorMesh = gen;
      this._track(gen);
      // lights at perimeter
      const lightMat = new THREE.MeshBasicMaterial({ color: 0xffdd88 });
      const lampGeo = new THREE.SphereGeometry(0.22, 8, 8);
      const positions = [[-9, 6], [11, 6], [-9, -8], [11, -8]];
      this.lightGroup = new THREE.Group();
      for (const [px, pz] of positions) {
        const lamp = new THREE.Mesh(lampGeo, lightMat);
        const h = terrainHeight(cx + px, cz + pz);
        lamp.position.set(cx + px, h + 1.6, cz + pz);
        this.lightGroup.add(lamp);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.6, 6), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.8 }));
        pole.position.set(cx + px, h + 0.7, cz + pz);
        this.lightGroup.add(pole);
      }
      // actual point lights (cheap) — at night they become active
      this._lights = positions.map(([px, pz]) => {
        const l = new THREE.PointLight(0xffd07a, 0.9, 22, 1.6);
        l.position.set(cx + px, terrainHeight(cx + px, cz + pz) + 2.0, cz + pz);
        scene.add(l);
        return l;
      });
      this.lightGroup.visible = true;
      scene.add(this.lightGroup);
      this.lightsOn = true;
      this._track(this.lightGroup);
      (this._lights || []).forEach(l => this._track(l));
    } else if (id === 'windows' || id === 'roof' || id === 'door') {
      // buff the shelter visual: slightly stronger trim — light/dark swap
      const trim = new THREE.Mesh(new THREE.BoxGeometry(19, 0.4, 0.4), new THREE.MeshStandardMaterial({ color: id === 'roof' ? 0x5a4326 : 0x6a757f, roughness: 0.7 }));
      trim.position.set(cx, terrainHeight(cx, cz) + 4.3, cz - 6.5);
      this.game.scene.add(trim);
      this._track(trim);
    } else if (id === 'water') {
      // rainwater tank
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 3.2, 12), new THREE.MeshStandardMaterial({ color: 0x4a6272, roughness: 0.5, metalness: 0.4 }));
      const h = terrainHeight(cx + 12, cz - 8);
      tank.position.set(cx + 12, h + 1.6, cz - 8);
      tank.castShadow = true;
      scene.add(tank);
      this._track(tank);
    } else if (id === 'workbench') {
      // workshop addon mesh
      const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 1.0), new THREE.MeshStandardMaterial({ color: 0x6d4a2d, roughness: 0.9 }));
      const h = terrainHeight(cx + 8, cz - 3);
      bench.position.set(cx + 8, h + 0.9, cz - 3);
      scene.add(bench);
      this._track(bench);
    } else if (id === 'bunker') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.0, 3.2), new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 1 }));
      const h = terrainHeight(cx - 6, cz - 6);
      box.position.set(cx - 6, h + 1.0, cz - 6);
      box.castShadow = true;
      scene.add(box);
      this._track(box);
    }
  }

  plantGarden() {
    if (this.garden) return;
    this.garden = true;
    const scene = this.game.scene;
    const cx = 2, cz = 2;
    // simple planter boxes
    for (let i = 0; i < 3; i++) {
      const planter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.5, 1.4), new THREE.MeshStandardMaterial({ color: 0x5a4326, roughness: 0.9 }));
      const px = cx - 8 + i * 4, pz = cz + 8;
      const h = terrainHeight(px, pz);
      planter.position.set(px, h + 0.25, pz);
      planter.castShadow = true;
      scene.add(planter);
      this._track(planter);
      // little green tops
      const cropMat = new THREE.MeshStandardMaterial({ color: 0x4f7a45, roughness: 1 });
      for (let j = 0; j < 3; j++) {
        const crop = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 5), cropMat);
        crop.position.set(px - 1.0 + j * 1.0, h + 0.55, pz);
        scene.add(crop);
        this._track(crop);
      }
    }
  }

  // Light up the generator at night
  setNightLights(on) {
    if (!this.lightsOn) return;
    if (this._lights) {
      for (const l of this._lights) l.intensity = on ? 1.0 : 0;
    }
    if (this.lightGroup) this.lightGroup.visible = on;
  }

  serialize() {
    return { upgrades: this.upgrades.slice(), garden: this.garden };
  }

  load(data) {
    if (!data) return;
    for (const id of data.upgrades) {
      if (this.upgrades.includes(id)) continue;
      this.upgrades.push(id);
      this._applyVisual(id);
    }
    if (data.garden && !this.garden) this.plantGarden();
  }
}
