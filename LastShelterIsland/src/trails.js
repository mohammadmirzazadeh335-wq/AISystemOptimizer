// ============================================================
//  LAST SHELTER — ground footprints & tire-track decals
// ============================================================
import * as THREE from 'three';
import { terrainHeight } from './world.js';

export class FootprintTrail {
  constructor(scene, max = 140) {
    this.scene = scene;
    this.max = max;
    this.pool = [];
    this.idx = 0;
    this._geo = new THREE.PlaneGeometry(0.24, 0.32);
    this._mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false });
  }

  add(x, z, yaw, opts = {}) {
    const y = terrainHeight(x, z);
    let mesh = this.pool[this.idx];
    if (!mesh) {
      mesh = new THREE.Mesh(this._geo, this._mat.clone());
      mesh.rotation.x = -Math.PI / 2;
      mesh.renderOrder = 2;
      this.scene.add(mesh);
      this.pool.push(mesh);
    } else {
      mesh.material.opacity = opts.opacity ?? 0.4;
      mesh.material.color.set(opts.color ?? 0x1a1410);
    }
    mesh.position.set(x, y + 0.03, z);
    mesh.rotation.z = yaw;
    mesh.scale.setScalar(opts.scale ?? 1);
    mesh.visible = true;
    this.idx = (this.idx + 1) % this.max;
  }

  update(dt) {
    for (const m of this.pool) {
      if (!m || !m.visible) continue;
      m.material.opacity -= dt * 0.055;
      if (m.material.opacity <= 0.02) m.visible = false;
    }
  }

  clear() {
    for (const m of this.pool) if (m) m.visible = false;
  }

  dispose() {
    for (const m of this.pool) { this.scene.remove(m); m.material.dispose(); }
    this._geo.dispose();
    this._mat.dispose();
  }
}
