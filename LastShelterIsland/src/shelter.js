// ============================================================
//  LAST SHELTER — Raven Mansion repair system (staged)
// ============================================================
// Every part has real staged repairs:
//   windows:  broken -> boarded -> repaired
//   door:     damaged -> reinforced -> healthy
//   roof:     holed -> temporary -> complete
//   walls:    damaged -> repaired
//   fence:    incomplete -> repaired -> reinforced
//   generator: broken -> starting -> active
//   water:    not installed -> installed -> usable
//   workshop: simple -> equipped
//   basement: locked -> accessible -> equipped
// Stages are visible in the world: overlays on the mansion change, the fence
// appears, the generator lights up, the rainwater tank fills, the basement
// opens. The night-light system only works at generator stage 2 (Active).
import * as THREE from 'three';
import { REPAIRS } from './config.js';
import { terrainHeight } from './world.js';

export const FENCE_PERIMETER = { minX: -22, maxX: 22, minZ: -4, maxZ: 27, gateHalf: 2.5 };

export class Shelter {
  constructor(game) {
    this.game = game;
    this.garden = false;
    this.stages = {};
    for (const p of REPAIRS) this.stages[p.id] = 0;
    this.water = 0;
    this.waterMax = 25;
    this.lightsOn = false;
    this._lights = [];
    this._disposables = new Set();
    this._group = new THREE.Group();
    this._group.name = 'shelter-repair';
    game.scene.add(this._group);

    this._buildMansionOverlays();
    this._buildFence();
    this._buildGate();
    this._buildGenerator();
    this._buildWaterTank();
    this._buildBasement();
    this._buildWorkshopAddon();
    this._registerInteractables();
    this._syncAll();
  }

  _track(obj) { this._disposables.add(obj); return obj; }

  dispose() {
    for (const obj of this._disposables) {
      try { obj.parent?.remove(obj); } catch (e) {}
    }
    this._disposables.clear();
    this._lights = [];
    this._group = null;
    // remove shelter interactables from world lists
    try {
      const it = this.game.world.interactables;
      const ids = ['shelter_water_tap', 'shelter_basement_crate'];
      for (let i = it.length - 1; i >= 0; i--) if (ids.includes(it[i].id)) it.splice(i, 1);
    } catch (e) {}
  }

  // ---------- stage helpers ----------
  partDef(id) { return REPAIRS.find(p => p.id === id) || null; }
  stage(id) { return this.stages[id] ?? 0; }
  maxStage(id) { const p = this.partDef(id); return p ? p.stages.length : 0; }
  nextStage(id) {
    const p = this.partDef(id);
    if (!p) return null;
    const cur = this.stage(id);
    if (cur >= p.stages.length) return null;
    return p.stages[cur];
  }
  stageName(id) {
    const st = this.stage(id);
    if (st === 0) return this._initialLabel(id);
    const p = this.partDef(id);
    const stg = p.stages[st - 1];
    return stg ? stg.name : this._initialLabel(id);
  }
  _initialLabel(id) {
    return { windows: 'Broken', door: 'Damaged', roof: 'Holed', walls: 'Damaged', fence: 'Incomplete', generator: 'Broken', water: 'Not Installed', workshop: 'Simple', basement: 'Locked' }[id] || 'Incomplete';
  }
  totalRepairs() { return REPAIRS.reduce((n, p) => n + p.stages.length, 0); }
  doneRepairs() { return REPAIRS.reduce((n, p) => n + this.stage(p.id), 0); }
  isDone(id) { return this.stage(id) >= this.maxStage(id); }

  inFence(x, z) {
    return x > FENCE_PERIMETER.minX && x < FENCE_PERIMETER.maxX && z > FENCE_PERIMETER.minZ && z < FENCE_PERIMETER.maxZ;
  }

  canRepair(id) {
    const part = this.partDef(id);
    if (!part) return false;
    const next = this.nextStage(id);
    if (!next) return false;
    return this._hasAll(next.needs);
  }
  _hasAll(needs) {
    for (const [k, n] of Object.entries(needs)) if (this.game.inventory.count(k) < n) return false;
    return true;
  }

  repair(id) {
    const part = this.partDef(id);
    if (!part) return { ok: false, reason: 'Unknown part' };
    const next = this.nextStage(id);
    if (!next) return { ok: false, reason: 'Already complete' };
    if (!this._hasAll(next.needs)) return { ok: false, reason: 'Not enough materials' };
    for (const [k, n] of Object.entries(next.needs)) this.game.inventory.remove(k, n);
    this.stages[id] = this.stage(id) + 1;
    this._applyPart(id);
    this.game.audio?.play('upgrade');
    return { ok: true, next: next.name, stage: this.stages[id] };
  }
  // backwards-compatible aliases (old shelter panel used craft())
  canCraft(id) { return this.canRepair(id); }
  craft(id) { return this.repair(id); }

  allgetherDone() {
    return { done: this.doneRepairs(), total: this.totalRepairs() };
  }

  // ============================================================
  //  BUILD — all visuals are created once; stage changes only toggle
  // ============================================================
  _mat(color, opts = {}) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.06, ...opts });
    this._disposables.add(m);
    return m;
  }
  _box(parent, mat, w, h, d, x, y, z, ry = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    this._disposables.add(m);
    return m;
  }

  _buildMansionOverlays() {
    const M = this.game.world.shelterMain;
    const w = M?.geometry?.parameters?.width ?? 17;
    const d = M?.geometry?.parameters?.depth ?? 12;
    const h = M?.geometry?.parameters?.height ?? 4.2;
    const x0 = M?.position?.x ?? 0;
    const z0 = M?.position?.z ?? 12;
    const hgt = terrainHeight(x0, z0);
    this.mansion = { x: x0, z: z0, w, d, h, hgt };
    const front = z0 + d / 2;   // 18
    const back = z0 - d / 2;    // 6
    const winL = -w / 2, winR = w / 2;

    // ---- windows (8 panes, matching _building formula) ----
    this._winGroups = { broken: new THREE.Group(), boarded: new THREE.Group(), repaired: new THREE.Group() };
    const frameMat = this._mat(0x2a2118, { roughness: 0.9 });
    const plankMat = this._mat(0x6d4a2d, { roughness: 0.95 });
    const cleanMat = this._mat(0xbfd8e2, { roughness: 0.15, metalness: 0.3, emissive: 0x88aacc, emissiveIntensity: 0.28 });
    const brokenMat = this._mat(0x1c2228, { roughness: 0.2, metalness: 0.35 });
    const crackMat = this._mat(0x0a0c0e, { roughness: 1 });
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? 'front' : 'back';
      const off = (i % 3 - 1) * (w * 0.26);
      const wy = hgt + h * 0.45 + (Math.floor(i / 2) % 3) * 0.9;
      const rotY = side === 'front' ? 0 : Math.PI;
      const z = side === 'front' ? front + 0.06 : back - 0.06;
      const x = x0 + off;
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1), frameMat);
      frame.position.set(x, wy, z - (side === 'front' ? 0.016 : -0.016));
      frame.rotation.y = rotY;
      this._winGroups.broken.add(frame); this._winGroups.boarded.add(frame); this._winGroups.repaired.add(frame.clone());
      // broken: dark pane + cracks
      const bp = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.92), brokenMat);
      bp.position.set(x, wy, z); bp.rotation.y = rotY;
      const c1 = this._box(this._winGroups.broken, crackMat, 0.04, 0.85, 0.02, x - 0.14, wy, z + (side === 'front' ? 0.01 : -0.01), 0.5);
      const c2 = this._box(this._winGroups.broken, crackMat, 0.04, 0.7, 0.02, x + 0.18, wy, z + (side === 'front' ? 0.01 : -0.01), -0.7);
      this._winGroups.broken.add(bp);
      // boarded: dark pane + 2 planks
      const bd = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.92), brokenMat);
      bd.position.set(x, wy, z); bd.rotation.y = rotY;
      const p1 = this._box(this._winGroups.boarded, plankMat, 1.05, 0.22, 0.04, x, wy + 0.24, z + (side === 'front' ? 0.03 : -0.03), 0.07);
      const p2 = this._box(this._winGroups.boarded, plankMat, 1.05, 0.22, 0.04, x, wy - 0.22, z + (side === 'front' ? 0.03 : -0.03), -0.05);
      this._winGroups.boarded.add(bd);
      // repaired: bright pane
      const rp = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.92), cleanMat);
      rp.position.set(x, wy, z); rp.rotation.y = rotY;
      this._winGroups.repaired.add(rp);
    }
    for (const g of Object.values(this._winGroups)) { g.name = 'windows-stage'; this._group.add(g); this._disposables.add(g); }

    // ---- walls: cracks vs patches ----
    this._wallGroups = { damaged: new THREE.Group(), repaired: new THREE.Group() };
    const wallCrackMat = this._mat(0x141010, { roughness: 1 });
    const patchMat = this._mat(0x8a7f4a, { roughness: 0.9 });
    const patchLight = this._mat(0xb5ac98, { roughness: 0.95 });
    const wallSpots = [ // x offset, z side (+1 front/-1 back), y offset
      [-6.4, 1, 2.0], [5.4, 1, 2.3], [-2.2, -1, 2.4], [4.6, -1, 1.8],
    ];
    for (const [off, s, wy] of wallSpots) {
      const z = s > 0 ? front + 0.05 : back - 0.05;
      const g1 = this._box(this._wallGroups.damaged, wallCrackMat, 0.09, 2.2, 0.03, x0 + off, hgt + wy, z, 0.12);
      const g2 = this._box(this._wallGroups.damaged, wallCrackMat, 0.09, 1.5, 0.03, x0 + off + 0.3, hgt + wy - 0.6, z, -0.35);
      const p1 = this._box(this._wallGroups.repaired, patchMat, 1.1, 0.85, 0.05, x0 + off, hgt + wy, s > 0 ? front + 0.06 : back - 0.06, 0.02);
      const p2 = this._box(this._wallGroups.repaired, patchLight, 0.5, 0.5, 0.04, x0 + off + 0.9, hgt + wy - 0.7, s > 0 ? front + 0.05 : back - 0.05, -0.05);
    }
    for (const g of Object.values(this._wallGroups)) { this._group.add(g); this._disposables.add(g); }

    // ---- roof: holes vs tarp vs flashing ----
    this._roofGroups = { hole: new THREE.Group(), tarped: new THREE.Group(), complete: new THREE.Group() };
    const roofY = hgt + h + 0.24;
    const holeMat = this._mat(0x161310, { roughness: 1 });
    const holeGeo = new THREE.CircleGeometry(0.62, 10);
    for (const [hx, hz] of [[-3.2, 1.6], [3.4, -1.8], [0.6, 3.2]]) {
      const hole = new THREE.Mesh(holeGeo, holeMat);
      hole.rotation.x = -Math.PI / 2;
      hole.position.set(x0 + hx, roofY + 0.23, z0 + hz);
      this._roofGroups.hole.add(hole);
      this._disposables.add(hole);
    }
    const dust = this._box(this._roofGroups.hole, holeMat, 3.4, 0.02, 1.6, x0 - 3, roofY + 0.22, z0 + 1.6, 0.15);
    // tarped
    const tarp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, 0.1, d * 0.5), this._mat(0x5a6a58, { roughness: 0.95 }));
    tarp.position.set(x0 + 3.4, roofY + 0.34, z0 - 1.8);
    tarp.rotation.z = 0.05;
    tarp.rotation.x = -0.04;
    this._roofGroups.tarped.add(tarp);
    this._disposables.add(tarp);
    const hole2 = new THREE.Mesh(holeGeo, holeMat);
    hole2.rotation.x = -Math.PI / 2;
    hole2.position.set(x0 - 3.4, roofY + 0.23, z0 + 1.8);
    this._roofGroups.tarped.add(hole2);
    this._disposables.add(hole2);
    // complete: metal flashing strip along ridge + corner clips
    const flash = this._box(this._roofGroups.complete, this._mat(0x9aa4ac, { roughness: 0.3, metalness: 0.8 }), w * 0.56, 0.12, 0.5, x0, roofY + 0.5, z0, 0);
    const edge = this._box(this._roofGroups.complete, this._mat(0x6a7480, { roughness: 0.5, metalness: 0.6 }), w + 0.2, 0.1, 0.3, x0, roofY + 0.25, z0 + d / 2 + 0.32, 0);
    for (const g of Object.values(this._roofGroups)) { this._group.add(g); this._disposables.add(g); }

    // ---- door overlays on mansion front (z = front) ----
    this._doorGroups = { damaged: new THREE.Group(), reinforced: new THREE.Group(), healthy: new THREE.Group() };
    const doorY = hgt + 1.2;
    const damageMat = this._mat(0x554038, { roughness: 1 });
    const rivetsMat = this._mat(0x111111, { roughness: 0.4, metalness: 0.8 });
    const dPlate = this._box(this._doorGroups.damaged, damageMat, 2.1, 2.45, 0.08, x0, doorY, front + 0.12, 0);
    for (const [rx, ry] of [[-0.7, 0.85], [0.7, 0.85], [-0.7, -0.85], [0.7, -0.85]]) {
      const r = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), rivetsMat);
      r.position.set(x0 + rx, doorY + ry, front + 0.16);
      this._doorGroups.damaged.add(r);
      this._disposables.add(r);
    }
    const crackLine = this._box(this._doorGroups.damaged, this._mat(0x050505, { roughness: 1 }), 0.05, 2.1, 0.02, x0 + 0.25, doorY, front + 0.17, 0.28);
    // reinforced: steel plate + corner rivets + bolt
    const rPlate = this._box(this._doorGroups.reinforced, this._mat(0x4a5560, { roughness: 0.45, metalness: 0.75 }), 2.0, 2.35, 0.09, x0, doorY, front + 0.13, 0);
    for (const [rx, ry] of [[-0.78, 1.0], [0.78, 1.0], [-0.78, -1.0], [0.78, -1.0]]) {
      const r = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), rivetsMat);
      r.position.set(x0 + rx, doorY + ry, front + 0.19);
      this._doorGroups.reinforced.add(r);
      this._disposables.add(r);
    }
    const bolt = this._box(this._doorGroups.reinforced, this._mat(0x2a2a2a, { metalness: 0.9, roughness: 0.3 }), 0.3, 0.12, 0.14, x0 + 0.75, doorY, front + 0.2, 0);
    // healthy: polished + trim
    const hPlate = this._box(this._doorGroups.healthy, this._mat(0x5f6d7a, { roughness: 0.22, metalness: 0.85 }), 1.85, 2.25, 0.08, x0, doorY, front + 0.13, 0);
    const hTrim = this._box(this._doorGroups.healthy, this._mat(0xd8c28a, { roughness: 0.5, metalness: 0.35 }), 0.22, 2.3, 0.06, x0 - 0.6, doorY, front + 0.18, 0);
    const hLock = this._box(this._doorGroups.healthy, this._mat(0xd8c28a, { metalness: 0.7, roughness: 0.35 }), 0.16, 0.34, 0.1, x0 + 0.72, doorY - 0.1, front + 0.19, 0);
    for (const g of Object.values(this._doorGroups)) { this._group.add(g); this._disposables.add(g); }
  }

  _buildFence() {
    const { minX, maxX, minZ, maxZ, gateHalf } = FENCE_PERIMETER;
    const woodMat = this._mat(0x5d4a34, { roughness: 0.95 });
    const woodDark = this._mat(0x4a3a2a, { roughness: 1 });
    const steelMat = this._mat(0x59604f, { roughness: 0.5, metalness: 0.55 });
    const concreteMat = this._mat(0x6a6a64, { roughness: 0.9 });

    this._fenceGroups = { broken: new THREE.Group(), repaired: new THREE.Group(), reinforced: new THREE.Group() };

    const postStep = 2.6;
    const sides = [
      { x0: minX, z0: minZ, x1: minX, z1: maxZ },   // west
      { x0: maxX, z0: minZ, x1: maxX, z1: maxZ },   // east
      { x0: minX, z0: maxZ, x1: maxX, z1: maxZ },   // back
      { x0: minX, z0: minZ, x1: -gateHalf, z1: minZ },  // front-left
      { x0: gateHalf, z0: minZ, x1: maxX, z1: minZ },   // front-right
    ];
    const placePosts = (g, step, broken, h) => {
      for (const s of sides) {
        const len = Math.hypot(s.x1 - s.x0, s.z1 - s.z0);
        const steps = Math.max(1, Math.floor(len / step));
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const px = s.x0 + (s.x1 - s.x0) * t;
          const pz = s.z0 + (s.z1 - s.z0) * t;
          // broken stage: skip some + tilt
          if (broken && (i % 3 === 1)) continue;
          const postH = h * (broken && (i % 2 === 0) ? 0.72 : 1.0);
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, postH, 0.26), broken ? woodDark : (g === this._fenceGroups.reinforced ? steelMat : woodMat));
          post.position.set(px, terrainHeight(px, pz) + postH / 2, pz);
          if (broken && (i % 2 === 1)) post.rotation.z = 0.16;
          post.castShadow = true;
          g.add(post);
          this._disposables.add(post);
          if (g === this._fenceGroups.reinforced) {
            const cap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.34), steelMat);
            cap.position.set(px, terrainHeight(px, pz) + postH + 0.05, pz);
            g.add(cap);
            this._disposables.add(cap);
          }
        }
      }
    };
    placePosts(this._fenceGroups.broken, 3.6, true, 2.0);
    placePosts(this._fenceGroups.repaired, postStep, false, 2.2);
    placePosts(this._fenceGroups.reinforced, postStep, false, 2.3);

    const rails = (g, mat) => {
      for (const s of sides) {
        const len = Math.hypot(s.x1 - s.x0, s.z1 - s.z0);
        if (len < 2) continue;
        const midX = (s.x0 + s.x1) / 2, midZ = (s.z0 + s.z1) / 2;
        const ang = Math.atan2(s.z1 - s.z0, s.x1 - s.x0);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.12), mat);
        rail.position.set(midX, terrainHeight(midX, midZ) + 1.05, midZ);
        rail.rotation.y = -ang;
        rail.castShadow = true;
        g.add(rail);
        this._disposables.add(rail);
        const rail2 = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.12), mat);
        rail2.position.set(midX, terrainHeight(midX, midZ) + 1.65, midZ);
        rail2.rotation.y = -ang;
        rail2.castShadow = true;
        g.add(rail2);
        this._disposables.add(rail2);
      }
    };
    rails(this._fenceGroups.repaired, woodMat);
    rails(this._fenceGroups.reinforced, steelMat);

    // gate pillars (always visible) + gate planks (stage >= 1)
    this._gatePillars = new THREE.Group();
    for (const s of [-1, 1]) {
      const gx = s * (FENCE_PERIMETER.gateHalf + 0.25);
      const gz = FENCE_PERIMETER.minZ;
      const pg = new THREE.Mesh(new THREE.BoxGeometry(0.62, 2.7, 0.62), concreteMat);
      pg.position.set(gx, terrainHeight(gx, gz) + 1.35, gz);
      pg.castShadow = true;
      this._gatePillars.add(pg);
      this._disposables.add(pg);
      const lampBase = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.3), this._mat(0x2a2a2a, { metalness: 0.6, roughness: 0.5 }));
      lampBase.position.set(gx, terrainHeight(gx, gz) + 2.78, gz);
      this._gatePillars.add(lampBase);
      this._disposables.add(lampBase);
    }
    this._gate = new THREE.Group();
    this._group.add(this._gatePillars);
    this._group.add(this._gate);
    for (const g of Object.values(this._fenceGroups)) { this._group.add(g); this._disposables.add(g); }
  }

  _buildGate() {
    // gate planks (shown only when fence repaired) — sits between the pillars
    const woodMat = this._mat(0x5d4a34, { roughness: 0.95 });
    const gz = FENCE_PERIMETER.minZ;
    const lim = FENCE_PERIMETER.gateHalf - 0.1;
    for (const s of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(lim - 0.15, 1.7, 0.12), woodMat);
      panel.position.set(s * (lim / 2 + 0.1), terrainHeight(0, gz) + 1.05, gz);
      panel.rotation.y = s * 0.35;
      panel.castShadow = true;
      this._gate.add(panel);
      this._disposables.add(panel);
    }
  }

  _buildGenerator() {
    this._genWreck = new THREE.Group();
    this._genStarting = new THREE.Group();
    this._genActive = new THREE.Group();
    const gx = -18.5, gz = 1.5;
    const hgt = terrainHeight(gx, gz);
    const genMat = this._mat(0x3a4045, { roughness: 0.55, metalness: 0.5 });
    const wreckMat = this._mat(0x3c362f, { roughness: 0.9 });
    // wreck base (stage 0)
    const slab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.28, 1.7), wreckMat);
    slab.position.set(gx, hgt + 0.14, gz);
    slab.receiveShadow = true;
    this._genWreck.add(slab);
    this._disposables.add(slab);
    const wreckPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.5, 8), wreckMat);
    wreckPost.position.set(gx - 1.1, hgt + 0.6, gz + 0.55);
    wreckPost.rotation.z = 0.35;
    this._genWreck.add(wreckPost);
    this._disposables.add(wreckPost);
    // starting (stage 1)
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.35, 1.55), genMat);
    body.position.set(gx, hgt + 0.95, gz);
    body.castShadow = true;
    this._genStarting.add(body);
    this._disposables.add(body);
    this._genStartingLed = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshStandardMaterial({ color: 0xff4444, emissive: 0xff2222, emissiveIntensity: 2 }));
    this._genStartingLed.position.set(gx + 0.75, hgt + 1.55, gz - 0.6);
    this._genStarting.add(this._genStartingLed);
    this._disposables.add(this._genStartingLed);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 1.0, 8), wreckMat);
    exhaust.position.set(gx - 0.7, hgt + 1.75, gz);
    this._genStarting.add(exhaust);
    this._disposables.add(exhaust);
    // active (stage 2): same body + 4 perimeter lamps
    const bodyA = body.clone(); bodyA.material = genMat; bodyA.position.copy(body.position);
    this._genActive.add(bodyA);
    this._disposables.add(bodyA);
    this._lampGroup = new THREE.Group();
    const lampGeo = new THREE.SphereGeometry(0.22, 8, 8);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffdd88 });
    this._lampMat = lampMat;
    this._lampPositions = [[gx - 1.5, gz - 1.5], [gx + 1.5, gz - 1.5], [gx - 1.5, gz + 1.5], [gx + 1.5, gz + 1.5]].map(([px, pz]) => [px, pz]);
    // perimeter lamps around the yard (fence corners)
    const corners = [[-20, 1], [20, 1], [-20, 23], [20, 23]];
    for (const [px, pz] of corners) {
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(px, terrainHeight(px, pz) + 2.0, pz);
      this._lampGroup.add(lamp);
      this._disposables.add(lamp);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.8, 6), this._mat(0x2a2a2a, { roughness: 0.8 }));
      pole.position.set(px, terrainHeight(px, pz) + 0.9, pz);
      this._lampGroup.add(pole);
      this._disposables.add(pole);
      const l = new THREE.PointLight(0xffd07a, 0, 22, 1.6);
      l.position.set(px, terrainHeight(px, pz) + 2.4, pz);
      this.game.scene.add(l);
      this._disposables.add(l);
      this._lights.push(l);
    }
    this._genActive.add(this._lampGroup);
    this._group.add(this._genWreck); this._group.add(this._genStarting); this._group.add(this._genActive);
    this._disposables.add(this._genWreck); this._disposables.add(this._genStarting); this._disposables.add(this._genActive);
  }

  _buildWaterTank() {
    this._waterInstalled = new THREE.Group();
    this._waterUsable = new THREE.Group();
    const tx = 16.4, tz = 6.6;
    const hgt = terrainHeight(tx, tz);
    const tankMat = this._mat(0x4a6272, { roughness: 0.5, metalness: 0.4 });
    const legMat = this._mat(0x3a3a36, { roughness: 0.9 });
    for (const [lx, lz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.1, 8), legMat);
      leg.position.set(tx + lx, hgt + 0.55, tz + lz);
      this._waterInstalled.add(leg);
      this._disposables.add(leg);
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.3, 16), tankMat);
    tank.position.set(tx, hgt + 1.1 + 1.15, tz);
    tank.castShadow = true;
    this._waterInstalled.add(tank);
    this._disposables.add(tank);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.15, 0.22, 16), this._mat(0x33414b, { roughness: 0.6, metalness: 0.35 }));
    cap.position.set(tx, hgt + 2.4 + 1.15, tz);
    this._waterInstalled.add(cap);
    this._disposables.add(cap);
    // usable: tap + spout + gauge + glow ring
    const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.55, 8), this._mat(0x9aa0a6, { metalness: 0.8, roughness: 0.3 }));
    tap.rotation.z = Math.PI / 2;
    tap.position.set(tx - 1.35, hgt + 1.55, tz);
    this._waterUsable.add(tap);
    this._disposables.add(tap);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.35, 8), tap.material);
    spout.position.set(tx - 1.65, hgt + 1.3, tz);
    this._waterUsable.add(spout);
    this._disposables.add(spout);
    this._waterGauge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.5, 0.1), new THREE.MeshBasicMaterial({ color: 0x53e08a }));
    this._waterGauge.position.set(tx - 0.6, hgt + 1.4, tz - 1.32);
    this._waterUsable.add(this._waterGauge);
    this._disposables.add(this._waterGauge);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.05, 8, 24), new THREE.MeshBasicMaterial({ color: 0x66e0a0, transparent: true, opacity: 0.75 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(tx, hgt + 0.75, tz);
    this._waterUsable.add(ring);
    this._disposables.add(ring);
    this._waterTapPos = { x: tx - 1.35, z: tz };
    this._group.add(this._waterInstalled); this._group.add(this._waterUsable);
    this._disposables.add(this._waterInstalled); this._disposables.add(this._waterUsable);
  }

  _buildBasement() {
    this._basementLocked = new THREE.Group();
    this._basementAccessible = new THREE.Group();
    this._basementEquipped = new THREE.Group();
    const bx = 14, bz = 12;
    const hgt = terrainHeight(bx, bz);
    const frameMat = this._mat(0x3a3733, { roughness: 0.7, metalness: 0.35 });
    const darkMat = this._mat(0x0d0b09, { roughness: 1 });
    const metalDark = this._mat(0x2e2a26, { roughness: 0.8, metalness: 0.3 });
    // frame (all stages)
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.3, 2.6), frameMat);
    frame.position.set(bx, hgt + 0.15, bz);
    frame.receiveShadow = true;
    this._basementLocked.add(frame); this._basementAccessible.add(frame.clone()); this._basementEquipped.add(frame.clone());
    this._disposables.add(frame);
    // hatch door (locked stage 0 — closed with padlock)
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 2.2), metalDark);
    hatch.position.set(bx, hgt + 0.32, bz);
    this._basementLocked.add(hatch);
    this._disposables.add(hatch);
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.14), this._mat(0xd8c28a, { metalness: 0.8, roughness: 0.3 }));
    lock.position.set(bx + 0.7, hgt + 0.4, bz - 0.5);
    this._basementLocked.add(lock);
    this._disposables.add(lock);
    // open state: dark interior + ladder + cover hinged aside
    const hole = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 2.1), darkMat);
    hole.position.set(bx, hgt + 0.28, bz);
    this._basementAccessible.add(hole); this._disposables.add(hole);
    const cover = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.2, 2.2), metalDark);
    cover.position.set(bx + 1.45, hgt + 0.2, bz);
    cover.rotation.y = 0.3;
    this._basementAccessible.add(cover); this._disposables.add(cover);
    for (let i = 0; i < 3; i++) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.08), this._mat(0x8a6a3d, { roughness: 0.9 }));
      rung.position.set(bx - 0.6 + i * 0.6, hgt + 0.45, bz + 1.15);
      this._basementAccessible.add(rung); this._disposables.add(rung);
    }
    // equipped: + crates beside hatch
    for (const [cx2, cz2, s] of [[17.6, 11.2, 0.75], [17.0, 13.6, 0.6]]) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), this._mat(0x6d5233, { roughness: 0.9 }));
      crate.position.set(cx2, terrainHeight(cx2, cz2) + s / 2, cz2);
      crate.rotation.y = Math.random() * 0.6;
      crate.castShadow = true;
      this._basementEquipped.add(crate); this._disposables.add(crate);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(s * 1.02, s * 0.18, s * 1.02), this._mat(0x2e2620, { roughness: 0.9 }));
      strap.position.set(cx2, terrainHeight(cx2, cz2) + s * 0.55, cz2);
      strap.rotation.y = crate.rotation.y;
      this._basementEquipped.add(strap); this._disposables.add(strap);
    }
    // supply crate (one-time loot) at (17.4, 12.2)
    this._basementCrateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 0.85), this._mat(0x4c5a3f, { roughness: 0.8, metalness: 0.15 }));
    this._basementCrateMesh.position.set(16.7, terrainHeight(16.7, 12.4) + 0.28, 12.4);
    this._basementCrateMesh.castShadow = true;
    this._basementEquipped.add(this._basementCrateMesh);
    this._disposables.add(this._basementCrateMesh);
    this._group.add(this._basementLocked); this._group.add(this._basementAccessible); this._group.add(this._basementEquipped);
    this._disposables.add(this._basementLocked); this._disposables.add(this._basementAccessible); this._disposables.add(this._basementEquipped);
  }

  _buildWorkshopAddon() {
    this._workshopSimple = new THREE.Group();
    this._workshopEquipped = new THREE.Group();
    const wx = 13.5, wz = 5.9;
    const hgt = terrainHeight(wx, wz);
    const benchMat = this._mat(0x6d4a2d, { roughness: 0.9 });
    const metalMat = this._mat(0x4e5a62, { roughness: 0.45, metalness: 0.6 });
    const woodenPad = this._mat(0x5d4a34, { roughness: 0.95 });
    // simple: small workbench slab only
    const slab = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.18, 1.0), benchMat);
    slab.position.set(wx, hgt + 0.85, wz);
    slab.castShadow = true;
    this._workshopSimple.add(slab);
    this._disposables.add(slab);
    // equipped: bench + vise + toolbox + shelf + oil drum
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.2, 1.05), benchMat);
    bench.position.set(wx, hgt + 0.92, wz);
    bench.castShadow = true;
    this._workshopEquipped.add(bench);
    this._disposables.add(bench);
    for (const [lx, lz] of [[-1.05, -0.4], [1.05, -0.4], [-1.05, 0.4], [1.05, 0.4]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.14), woodenPad);
      leg.position.set(wx + lx, hgt + 0.44, wz + lz);
      this._workshopEquipped.add(leg);
      this._disposables.add(leg);
    }
    const vise = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.3), metalMat);
    vise.position.set(wx - 0.8, hgt + 1.18, wz - 0.1);
    this._workshopEquipped.add(vise);
    this._disposables.add(vise);
    const toolbox = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.36, 0.4), this._mat(0x7a3a2a, { roughness: 0.65, metalness: 0.2 }));
    toolbox.position.set(wx + 0.85, hgt + 1.25, wz + 0.15);
    toolbox.castShadow = true;
    this._workshopEquipped.add(toolbox);
    this._disposables.add(toolbox);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.95, 12), this._mat(0x3a4045, { metalness: 0.55, roughness: 0.5 }));
    drum.position.set(wx + 1.7, terrainHeight(wx + 1.7, wz) + 0.48, wz);
    drum.castShadow = true;
    this._workshopEquipped.add(drum);
    this._disposables.add(drum);
    this._group.add(this._workshopSimple); this._group.add(this._workshopEquipped);
    this._disposables.add(this._workshopSimple); this._disposables.add(this._workshopEquipped);
  }

  _registerInteractables() {
    const world = this.game.world;
    const tap = this._waterTapPos;
    if (tap && !world.interactables.find(i => i.id === 'shelter_water_tap')) {
      world.interactables.push({ id: 'shelter_water_tap', type: 'water_tap', name: 'Rainwater Tap', x: tap.x, z: tap.z, mesh: this._waterTapMesh = this._findTapMesh(), data: null });
    }
    if (!world.interactables.find(i => i.id === 'shelter_basement_crate')) {
      world.interactables.push({ id: 'shelter_basement_crate', type: 'chest', name: 'Basement Supplies', x: 16.7, z: 12.4, mesh: this._basementCrateMesh, data: { items: [{ item: 'wood', n: 4 }, { item: 'metal', n: 3 }, { item: 'cloth', n: 3 }, { item: 'plastic', n: 2 }] } });
    }
  }
  _findTapMesh() { return this._waterUsable.children[0] || null; }

  // ============================================================
  //  SYNC — visibility for the current stage
  // ============================================================
  _syncAll() {
    this._syncMansion();
    this._syncFence();
    this._syncGenerator();
    this._syncWater();
    this._syncBasement();
    this._syncWorkshop();
  }

  _applyPart(id) {
    if (id === 'windows' || id === 'roof' || id === 'walls' || id === 'door') this._syncMansion();
    if (id === 'fence') this._syncFence();
    if (id === 'generator') this._syncGenerator();
    if (id === 'water') this._syncWater();
    if (id === 'basement') this._syncBasement();
    if (id === 'workshop') this._syncWorkshop();
  }

  _syncMansion() {
    const win = this.stage('windows');
    this._winGroups.broken.visible = win === 0;
    this._winGroups.boarded.visible = win === 1;
    this._winGroups.repaired.visible = win >= 2;
    const roof = this.stage('roof');
    this._roofGroups.hole.visible = roof === 0;
    this._roofGroups.tarped.visible = roof === 1;
    this._roofGroups.complete.visible = roof >= 2;
    const walls = this.stage('walls');
    this._wallGroups.damaged.visible = walls === 0;
    this._wallGroups.repaired.visible = walls >= 1;
    const door = this.stage('door');
    this._doorGroups.damaged.visible = door === 0;
    this._doorGroups.reinforced.visible = door === 1;
    this._doorGroups.healthy.visible = door >= 2;
  }

  _syncFence() {
    const f = this.stage('fence');
    this._fenceGroups.broken.visible = f === 0;
    this._fenceGroups.repaired.visible = f === 1;
    this._fenceGroups.reinforced.visible = f >= 2;
    this._gate.visible = f >= 1;
  }

  _syncGenerator() {
    const g = this.stage('generator');
    this._genWreck.visible = g === 0;
    this._genStarting.visible = g === 1;
    this._genActive.visible = g >= 2;
    this._syncLights();
  }

  _syncWater() {
    const w = this.stage('water');
    this._waterInstalled.visible = w >= 1;
    this._waterUsable.visible = w >= 2;
    this.updateWaterGauge();
    // tap mesh interactable visibility follows stage 2
    const tap = this.game.world.interactables.find(i => i.id === 'shelter_water_tap');
    if (tap) tap._consumed = w < 2;
  }

  _syncBasement() {
    const b = this.stage('basement');
    this._basementLocked.visible = b === 0;
    this._basementAccessible.visible = b === 1;
    this._basementEquipped.visible = b >= 2;
    const crate = this.game.world.interactables.find(i => i.id === 'shelter_basement_crate');
    if (crate) {
      crate._consumed = b < 2;
      if (crate.mesh) crate.mesh.visible = b >= 2;
    }
  }

  _syncWorkshop() {
    const w = this.stage('workshop');
    this._workshopSimple.visible = w === 0;
    this._workshopEquipped.visible = w >= 1;
  }

  _syncLights() {
    // generator perimeter lamps: only when generator is Active and lights are on (at night)
    const lamps = this.stage('generator') >= 2 && this.lightsOn;
    for (const l of this._lights) l.intensity = lamps ? 1.0 : 0;
    if (this._lampGroup) this._lampGroup.visible = this.stage('generator') >= 2 && this.lightsOn;
  }

  setNightLights(on) {
    this.lightsOn = !!on;
    this._syncLights();
  }

  _syncMansionWindowsVisibility() { /* reserved */ }

  // ============================================================
  //  GARDEN
  // ============================================================
  plantGarden() {
    if (this.garden) return;
    this.garden = true;
    this._gardenBuilt = true;
    const scene = this.game.scene;
    const cx = -5, cz = 22.5;
    for (let i = 0; i < 3; i++) {
      const planter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.5, 1.4), new THREE.MeshStandardMaterial({ color: 0x5a4326, roughness: 0.9 }));
      const px = cx - 3.5 + i * 3.5, pz = cz;
      const h = terrainHeight(px, pz);
      planter.position.set(px, h + 0.25, pz);
      planter.castShadow = true;
      scene.add(planter);
      this._track(planter);
      const cropMat = new THREE.MeshStandardMaterial({ color: 0x4f7a45, roughness: 1 });
      for (let j = 0; j < 3; j++) {
        const crop = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 5), cropMat);
        crop.position.set(px - 1.0 + j * 1.0, h + 0.58, pz);
        scene.add(crop);
        this._track(crop);
      }
    }
  }

  // ============================================================
  //  UPDATE — water fill, generator blink, gauge
  // ============================================================
  update(dt) {
    // water auto-collects (rains collect faster)
    if (this.stage('water') >= 2) {
      const raining = this.game.weather?.rain;
      const rate = raining ? 0.12 : 0.035;
      if (this.water < this.waterMax) {
        this.water = Math.min(this.waterMax, this.water + rate * dt);
        this.updateWaterGauge();
      }
    }
    // generator blink while starting
    if (this._genStartingLed) {
      const t = performance.now() / 1000;
      this._genStartingLed.material.emissiveIntensity = 1.6 + Math.sin(t * 7) * 1.2;
    }
  }

  updateWaterGauge() {
    if (!this._waterGauge) return;
    const frac = Math.max(0.03, this.water / this.waterMax);
    this._waterGauge.scale.y = frac;
    // keep gauge's bottom anchored to the tank leg
    this._waterGauge.position.y = terrainHeight(16.4, 6.6) + 0.85 + 0.75 * frac;
  }

  drink() {
    if (this.stage('water') < 2) return { ok: false, reason: 'Tank not usable yet' };
    if (this.water < 1) return { ok: false, reason: 'Tank is empty' };
    this.water -= 1;
    const p = this.game.player;
    if (p) p.thirst = Math.min(this.game.player.maxThirst ?? 100, p.thirst + 45);
    this.updateWaterGauge();
    return { ok: true, water: this.water };
  }

  // ============================================================
  //  SAVE / LOAD
  // ============================================================
  serialize() {
    return { stages: { ...this.stages }, garden: this.garden, water: this.water };
  }

  load(data) {
    if (!data) return;
    if (data.stages && typeof data.stages === 'object') {
      for (const p of REPAIRS) {
        const s = data.stages[p.id];
        if (typeof s === 'number') this.stages[p.id] = Math.max(0, Math.min(s, p.stages.length));
      }
    } else if (Array.isArray(data.upgrades)) {
      // legacy save: single upgrades map to full stages
      const map = { windows: 2, door: 2, roof: 2, walls: 1, fence: 1, generator: 2, water: 2, workbench: 1, workshop: 1, bunker: 2 };
      for (const id of data.upgrades) {
        const target = map[id];
        if (!target) continue;
        const partId = id === 'workbench' ? 'workshop' : id === 'bunker' ? 'basement' : id;
        if (!this.stages.hasOwnProperty(partId)) continue;
        if (this.stages[partId] < target) this.stages[partId] = target;
      }
    }
    this.garden = !!data.garden;
    this.water = typeof data.water === 'number' ? Math.max(0, Math.min(data.water, this.waterMax)) : 0;
    this._syncAll();
    if (this.garden && this.stage('workshop') === 0) { /* garden built regardless */ }
    if (data.garden && !this._gardenBuilt) this.plantGarden();
  }
}
