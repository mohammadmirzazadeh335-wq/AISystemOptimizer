// ============================================================
//  LAST SHELTER — v3.2 procedural environment props
//  Reusable low-poly dressing: abandoned cars, debris, lights,
//  docks, runway lamps, antennas and similar set dressing.
// ============================================================
import * as THREE from 'three';
import { terrainHeight } from './world.js';

function matteMat(color, rough = 0.85, metal = 0.05) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

export class Props {
  constructor(scene, mats, colliders = null) {
    this.scene = scene;
    this.mats = mats || {};
    this.colliders = colliders;
  }

  _group(children, x, z, yaw = 0, y = null) {
    const g = new THREE.Group();
    for (const c of children) g.add(c);
    const hgt = y ?? terrainHeight(x, z);
    g.position.set(x, hgt, z);
    g.rotation.y = yaw;
    this.scene.add(g);
    return g;
  }

  // ---------- vehicles ----------
  abandonedCar(x, z, yaw = 0, color = 0x4a5a6a) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 3.3), matteMat(color, 0.55, 0.4));
    body.position.y = 0.55; body.castShadow = true; body.receiveShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 1.7), matteMat(color === 0x334455 ? 0x2a3540 : 0x202830, 0.35, 0.55));
    cabin.position.set(0, 0.95, -0.2);
    cabin.castShadow = true;
    const wheelMat = matteMat(0x141414, 0.95);
    const wheels = [];
    for (const [wx, wz] of [[-0.72, 1.05], [0.72, 1.05], [-0.72, -1.05], [0.72, -1.05]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10), wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.32, wz);
      w.castShadow = true;
      wheels.push(w);
    }
    // headlight
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), new THREE.MeshStandardMaterial({ color: 0xffcc66, emissive: 0x996633, emissiveIntensity: 0.4 }));
    light.position.set(0.45, 0.62, 1.6);
    return this._group([body, cabin, ...wheels, light], x, z, yaw);
  }

  wreckedTruck(x, z, yaw = 0) {
    const g = new THREE.Group();
    const cabMat = matteMat(0x6a5a3c, 0.7, 0.3);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.0, 1.6), cabMat);
    cab.position.set(0, 1.0, -0.9); cab.rotation.z = 0.16; cab.castShadow = true;
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.1, 2.9), matteMat(0x4a4034, 0.85));
    bed.position.set(0, 1.05, 1.1); bed.rotation.z = -0.12; bed.castShadow = true;
    const wheelMat = matteMat(0x131313, 0.95);
    for (const [wx, wz] of [[-0.85, -1.0], [0.85, -1.0], [-0.85, 1.4], [0.85, 1.4]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.26, 10), wheelMat);
      w.rotation.z = Math.PI / 2; w.position.set(wx, 0.34, wz); w.castShadow = true;
      g.add(w);
    }
    g.add(cab, bed);
    const hgt = terrainHeight(x, z);
    g.position.set(x, hgt, z);
    g.rotation.y = yaw; g.rotation.z = 0.05;
    this.scene.add(g);
    return g;
  }

  // ---------- signs / posts ----------
  brokenSign(x, z, yaw = 0, text = 'ROAD') {
    // post tilts, board is dark with faint glow
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.0, 6), matteMat(0x3a342c, 0.9));
    post.position.y = 1.0; post.castShadow = true;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 0.06), matteMat(0x5a4430, 0.85));
    board.position.y = 1.95; board.rotation.z = 0.18; board.castShadow = true;
    const g = this._group([post, board], x, z, yaw);
    // small plaque
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.32), new THREE.MeshBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0.5 }));
    plaque.position.set(0, 1.95, 0.045);
    g.add(plaque);
    return g;
  }

  lightPost(x, z, on = false) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 3.6, 8), matteMat(0x2a2c30, 0.5, 0.7));
    post.position.y = 1.8; post.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.13, 0.55), matteMat(0x2a2c30, 0.5, 0.7));
    head.position.y = 3.55; head.rotation.y = 0.4;
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 6),
      on ? new THREE.MeshStandardMaterial({ color: 0xffe4a0, emissive: 0xffcc66, emissiveIntensity: 1.5 }) : new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.6 })
    );
    lamp.position.set(0.35, 3.42, 0);
    return this._group([post, head, lamp], x, z, 0);
  }

  runwayLight(x, z, yaw = 0, color = 0xffd0a0) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.9, 6), matteMat(0x2a2c30, 0.6, 0.4));
    pole.position.y = 0.45;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), new THREE.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 2.0 }));
    lamp.position.y = 0.92;
    return this._group([pole, lamp], x, z, yaw);
  }

  streetLight(x, z, yaw = 0, on = false) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 3.4, 6), matteMat(0x2d3237, 0.55, 0.55));
    pole.position.y = 1.7;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.09, 0.09), matteMat(0x2d3237, 0.55, 0.55));
    arm.position.set(0.7, 3.3, 0);
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.16, 0.16),
      on ? new THREE.MeshStandardMaterial({ color: 0xffe4a0, emissive: 0xffc966, emissiveIntensity: 1.4 }) : new THREE.MeshStandardMaterial({ color: 0x1e1e1e, roughness: 0.5 })
    );
    lamp.position.set(1.3, 3.22, 0);
    return this._group([pole, arm, lamp], x, z, yaw);
  }

  // ---------- debris / storage ----------
  barrel(x, z, color = 0x4a4438) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.95, 12), matteMat(color, 0.7, 0.4));
    body.position.y = 0.48; body.castShadow = true;
    const band1 = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 12), matteMat(0x2a2c30, 0.5, 0.6));
    band1.position.y = 0.22;
    const band2 = band1.clone(); band2.position.y = 0.72;
    return this._group([body, band1, band2], x, z, Math.random() * Math.PI);
  }

  crate(x, z, yaw = 0, scale = 1) {
    const g = new THREE.Group();
    const mat = matteMat(0x6a5a3c, 0.9);
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.9 * scale, 0.9 * scale, 0.9 * scale), mat);
    c.position.y = 0.45 * scale; c.castShadow = true;
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.94 * scale, 0.1 * scale, 0.94 * scale), matteMat(0x2a2a22, 0.9));
    strap.position.y = 0.45 * scale;
    g.add(c, strap);
    const hgt = terrainHeight(x, z);
    g.position.set(x, hgt, z); g.rotation.y = yaw;
    this.scene.add(g);
    return g;
  }

  crateStack(x, z, count = 3, yaw = 0) {
    const g = new THREE.Group();
    const mat = matteMat(0x6a5a3c, 0.9);
    for (let i = 0; i < count; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), mat);
      c.position.set(Math.sin(i * 2.4) * 0.4, 0.45 + i * 0.92, Math.cos(i * 1.9) * 0.4);
      c.castShadow = true; c.receiveShadow = true;
      c.rotation.y = (i * 0.35) % 0.6;
      g.add(c);
    }
    const hgt = terrainHeight(x, z);
    g.position.set(x, hgt, z); g.rotation.y = yaw;
    this.scene.add(g);
    return g;
  }

  rubble(x, z, s = 1) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.6 * s, 0.35 * s, 0.5 * s), matteMat(0x6a5c4a, 0.95));
      c.position.set((Math.random() - 0.5) * 1.4 * s, 0.18 * s, (Math.random() - 0.5) * 1.2 * s);
      c.rotation.set(Math.random() * 0.8, Math.random() * Math.PI, Math.random() * 0.5);
      c.castShadow = true; c.receiveShadow = true;
      g.add(c);
    }
    const hgt = terrainHeight(x, z);
    g.position.set(x, hgt, z);
    this.scene.add(g);
    return g;
  }

  fence(x, z, len = 6, yaw = 0) {
    const g = new THREE.Group();
    const wood = matteMat(0x5c4630, 0.95);
    // rails
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.07), wood);
    rail.position.y = 1.05; rail.castShadow = true;
    const rail2 = rail.clone(); rail2.position.y = 0.55;
    g.add(rail, rail2);
    const posts = Math.max(2, Math.round(len / 1.5));
    for (let i = 0; i <= posts; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.25, 0.14), wood);
      post.position.set(-len / 2 + (i / posts) * len, 0.62, 0);
      post.castShadow = true;
      g.add(post);
    }
    const hgt = terrainHeight(x, z);
    g.position.set(x, hgt, z); g.rotation.y = yaw;
    this.scene.add(g);
    return g;
  }

  tyreStack(x, z, count = 3) {
    const g = new THREE.Group();
    const rubber = matteMat(0x17181a, 0.92);
    for (let i = 0; i < count; i++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.13, 8, 14), rubber);
      t.rotation.x = Math.PI / 2;
      t.position.y = 0.14 + i * 0.26;
      t.castShadow = true;
      g.add(t);
    }
    const hgt = terrainHeight(x, z);
    g.position.set(x, hgt, z);
    this.scene.add(g);
    return g;
  }

  // ---------- dock / water ----------
  dockPier(x, z, yaw = 0, len = 12) {
    const g = new THREE.Group();
    const wood = matteMat(0x5c4630, 0.9);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, len), wood);
    deck.position.y = 0.55; deck.castShadow = true; deck.receiveShadow = true;
    g.add(deck);
    const plankMat = matteMat(0x6a533a, 0.92);
    const planks = Math.floor(len / 1.4);
    for (let i = 0; i < planks; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.06, 1.15), plankMat);
      plank.position.set(0, 0.69, -len / 2 + 0.7 + i * 1.4);
      g.add(plank);
    }
    for (let i = 0; i < 4; i++) {
      const lx = i % 2 === 0 ? -1.2 : 1.2;
      const lz = -len / 2 + 2 + Math.floor(i / 2) * (len - 4);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.6, 8), wood);
      post.position.set(lx, -0.7, lz);
      post.castShadow = true;
      g.add(post);
    }
    const hgt = terrainHeight(x, z);
    g.position.set(x, hgt + 0.4, z); g.rotation.y = yaw;
    this.scene.add(g);
    return g;
  }

  // ---------- tower / antenna ----------
  antennaTower(x, z, h = 9) {
    const g = new THREE.Group();
    const metal = matteMat(0x4a5058, 0.45, 0.7);
    const legCount = 4;
    for (let i = 0; i < legCount; i++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, h, 6), metal);
      const ang = (i / legCount) * Math.PI * 2 + Math.PI / 4;
      leg.position.set(Math.cos(ang) * 1.1, h / 2, Math.sin(ang) * 1.1);
      leg.rotation.z = Math.cos(ang) * 0.14; leg.rotation.x = Math.sin(ang) * 0.14;
      leg.castShadow = true;
      g.add(leg);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.2, 0.2), metal);
    cross.position.set(0, h * 0.72, 0);
    const cross2 = cross.clone(); cross2.rotation.y = Math.PI / 2; cross2.position.y = h * 0.5;
    const y = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, h, 6), metal);
    y.position.y = h / 2 + 0.4;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), new THREE.MeshStandardMaterial({ color: 0xff5544, emissive: 0xff2211, emissiveIntensity: 2.2 }));
    tip.position.y = h + 0.3;
    g.add(cross, cross2, y, tip);
    const hgt = terrainHeight(x, z);
    g.position.set(x, hgt, z);
    this.scene.add(g);
    return { group: g, tip };
  }

  // ---------- tank wreck ----------
  tankWreck(x, z, yaw = 0) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 3.4), matteMat(0x3d4438, 0.65, 0.3));
    hull.position.y = 0.85; hull.castShadow = true; hull.rotation.z = 0.1;
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, 0.6, 10), matteMat(0x353c30, 0.7, 0.4));
    turret.position.set(0, 1.45, -0.4); turret.rotation.y = 0.7; turret.castShadow = true;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 2.4, 8), matteMat(0x262a22, 0.55, 0.6));
    barrel.rotation.x = Math.PI / 2 - 0.18;
    barrel.rotation.y = 0.7;
    barrel.position.set(Math.sin(0.7) * 1.5, 1.45, 0.4 + Math.cos(0.7) * 1.6);
    barrel.castShadow = true;
    const trackMat = matteMat(0x24262a, 0.95);
    for (const s of [-1, 1]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 3.2), trackMat);
      t.position.set(s * 1.18, 0.45, 0);
      t.castShadow = true;
      g.add(t);
    }
    g.add(hull, turret, barrel);
    const hgt = terrainHeight(x, z);
    g.position.set(x, hgt, z); g.rotation.y = yaw;
    this.scene.add(g);
    this.colliders?.addBox?.(x, z, 1.5, 2.0);
    return g;
  }

  // ---------- industrial / chemical ----------
  pipeStack(x, z, count = 3, yaw = 0) {
    const g = new THREE.Group();
    const mat = matteMat(0x6a5050, 0.55, 0.5);
    for (let i = 0; i < count; i++) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22 + i * 0.06, 0.22 + i * 0.06, 2.6, 10), mat);
      p.position.set(Math.cos(i * 2.1) * 0.55, 1.3, Math.sin(i * 2.1) * 0.55);
      p.castShadow = true;
      g.add(p);
    }
    const hgt = terrainHeight(x, z);
    g.position.set(x, hgt, z); g.rotation.y = yaw;
    this.scene.add(g);
    return g;
  }

  billboard(x, z, yaw = 0, color = 0x3a4a5a, w = 4.2, h = 1.6) {
    const g = new THREE.Group();
    const leg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.2, 6), matteMat(0x2a2c30, 0.6, 0.5));
    leg1.position.set(-w * 0.3, 1.6, 0);
    const leg2 = leg1.clone(); leg2.position.x = w * 0.3;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), matteMat(color, 0.75, 0.2));
    panel.position.y = 3.7; panel.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.28, 0.14), matteMat(0xc4a444, 0.7));
    stripe.position.y = 3.45;
    g.add(leg1, leg2, panel, stripe);
    const hgt = terrainHeight(x, z);
    g.position.set(x, hgt, z); g.rotation.y = yaw;
    this.scene.add(g);
    return g;
  }

  // ---------- palm tree (hotel/beach) ----------
  palmTree(x, z, s = 1) {
    const g = new THREE.Group();
    const trunkMat = matteMat(0x5c4630, 0.95);
    const trunkH = 3.6 * s;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.26 * s, trunkH, 7), trunkMat);
    trunk.position.y = trunkH / 2; trunk.rotation.z = 0.12;
    trunk.castShadow = true;
    g.add(trunk);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f4a2a, roughness: 1, side: THREE.DoubleSide, flatShading: true });
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.9 * s, 2.4 * s, 5), leafMat);
      const ang = (i / 7) * Math.PI * 2;
      leaf.position.set(Math.cos(ang) * 0.7 * s + 0.45 * s, trunkH + 0.2 * s, Math.sin(ang) * 0.7 * s);
      leaf.rotation.set(Math.cos(ang) * 0.95, 0, Math.sin(ang) * 0.95);
      leaf.castShadow = true;
      g.add(leaf);
    }
    const hgt = terrainHeight(x, z);
    g.position.set(x, hgt, z);
    this.scene.add(g);
    this.colliders?.addCircle?.(x, z, 0.4 * s);
    return g;
  }

  // ---------- hotel sign ----------
  hotelSign(x, z, yaw = 0) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 4.4, 8), matteMat(0x3a3c44, 0.5, 0.6));
    pole.position.y = 2.2; pole.castShadow = true;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.3, 0.18), matteMat(0x2a2430, 0.6, 0.3));
    panel.position.y = 4.55; panel.castShadow = true;
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 1.05), new THREE.MeshStandardMaterial({ color: 0xff9dc0, emissive: 0xdd3377, emissiveIntensity: 1.35, roughness: 0.5 }));
    glow.position.set(0, 4.55, 0.11);
    g.add(pole, panel, glow);
    const hgt = terrainHeight(x, z);
    g.position.set(x, hgt, z); g.rotation.y = yaw;
    this.scene.add(g);
    return g;
  }

  // ---------- dock lamp post (waterfront) ----------
  dockLamp(x, z, yaw = 0, on = true) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 2.8, 6), matteMat(0x3a3026, 0.85));
    pole.position.y = 1.4; pole.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.34), matteMat(0x2a2824, 0.6, 0.4));
    head.position.y = 2.85;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffa040, emissiveIntensity: on ? 1.6 : 0 }));
    lamp.position.y = 2.72;
    return this._group([pole, head, lamp], x, z, yaw);
  }

  // ---------- pool fence around shelter ----------
  guardRail(x, z, len = 6, yaw = 0) {
    const g = new THREE.Group();
    const mat = matteMat(0x5a6066, 0.5, 0.6);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.07), mat);
    rail.position.y = 0.9;
    const rail2 = rail.clone(); rail2.position.y = 0.55;
    const posts = Math.max(2, Math.round(len / 1.8));
    for (let i = 0; i <= posts; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.95, 6), mat);
      post.position.set(-len / 2 + (i / posts) * len, 0.48, 0);
      g.add(post);
    }
    g.add(rail, rail2);
    const hgt = terrainHeight(x, z);
    g.position.set(x, hgt, z); g.rotation.y = yaw;
    this.scene.add(g);
    return g;
  }
}
