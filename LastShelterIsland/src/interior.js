// ============================================================
//  LAST SHELTER — building interiors
//  Reusable room builder: floor, walls, ceiling, door (animated),
//  furniture, loot placements, and collider injection.
// ============================================================
import * as THREE from 'three';
import { terrainHeight } from './world.js';
import { lerp, clamp } from './util.js';

// ---------- furniture builders (all positioned relative to room center) ----------
const FURNITURE = {
  bed(opts = {}) {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 2.2), new THREE.MeshStandardMaterial({ color: 0x4a3522, roughness: 0.9 }));
    frame.position.y = 0.32; frame.castShadow = true;
    g.add(frame);
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.22, 2.0), new THREE.MeshStandardMaterial({ color: 0xcfc8b2, roughness: 0.95 }));
    mattress.position.y = 0.5; mattress.castShadow = true;
    g.add(mattress);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.5), new THREE.MeshStandardMaterial({ color: 0xe4ded0, roughness: 0.95 }));
    pillow.position.set(0, 0.66, -0.72);
    g.add(pillow);
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 1.35), new THREE.MeshStandardMaterial({ color: opts.blanketColor ?? 0x6a5a4a, roughness: 0.95 }));
    blanket.position.set(0, 0.62, 0.32);
    g.add(blanket);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.7, 0.18), new THREE.MeshStandardMaterial({ color: 0x4a3522 }));
    rail.position.set(0.75, 0.55, -1.0);
    g.add(rail);
    const rail2 = rail.clone(); rail2.position.x = -0.75;
    g.add(rail2);
    return g;
  },
  table(opts = {}) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(opts.w ?? 1.6, 0.1, opts.d ?? 0.9), new THREE.MeshStandardMaterial({ color: 0x5a4326, roughness: 0.88 }));
    top.position.y = 0.82; top.castShadow = true;
    g.add(top);
    for (const [sx, sz] of [[-0.7, -0.35], [0.7, -0.35], [-0.7, 0.35], [0.7, 0.35]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.78, 0.12), new THREE.MeshStandardMaterial({ color: 0x3a2c1a }));
      leg.position.set(sx, 0.42, sz);
      g.add(leg);
    }
    return g;
  },
  chair() {
    const g = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.09, 0.5), new THREE.MeshStandardMaterial({ color: 0x4a3522, roughness: 0.9 }));
    seat.position.y = 0.45; seat.castShadow = true;
    g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.08), new THREE.MeshStandardMaterial({ color: 0x4a3522 }));
    back.position.set(0, 0.78, -0.22);
    g.add(back);
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.45, 0.07), new THREE.MeshStandardMaterial({ color: 0x2f2314 }));
      leg.position.set(s * 0.2, 0.22, 0.18); g.add(leg);
      const leg2 = leg.clone(); leg2.position.z = -0.18; g.add(leg2);
    }
    return g;
  },
  shelf(opts = {}) {
    const g = new THREE.Group();
    const w = opts.w ?? 1.6, h = opts.h ?? 2.2, d = 0.5;
    const mat = new THREE.MeshStandardMaterial({ color: 0x4a3520, roughness: 0.9 });
    const sides = [new THREE.Mesh(new THREE.BoxGeometry(0.08, h, d), mat), new THREE.Mesh(new THREE.BoxGeometry(0.08, h, d), mat)];
    sides[0].position.set(-w / 2 + 0.04, h / 2, 0); sides[1].position.set(w / 2 - 0.04, h / 2, 0);
    g.add(sides[0], sides[1]);
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), new THREE.MeshStandardMaterial({ color: 0x38281a }));
    back.position.set(0, h / 2, -d / 2 + 0.03);
    g.add(back);
    const shelfMat = mat;
    const shelfH = h / 4;
    for (let i = 0; i < 4; i++) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.08, d - 0.04), shelfMat);
      shelf.position.set(0, 0.35 + i * shelfH, 0);
      shelf.castShadow = true;
      g.add(shelf);
    }
    return g;
  },
  counter(opts = {}) {
    const g = new THREE.Group();
    const w = opts.w ?? 2.6, d = 1.0, h = 1.1;
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.15, d), new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.85 }));
    base.position.y = (h - 0.15) / 2; base.castShadow = true;
    g.add(base);
    const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.18, d + 0.12), new THREE.MeshStandardMaterial({ color: 0x6d5a3e, roughness: 0.6 }));
    top.position.y = h;
    g.add(top);
    return g;
  },
  fridge(opts = {}) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.75), new THREE.MeshStandardMaterial({ color: 0x9aa4ac, roughness: 0.4, metalness: 0.5 }));
    body.position.y = 0.9; body.castShadow = true;
    g.add(body);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.06), new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.5, metalness: 0.6 }));
    handle.position.set(0.36, 1.05, 0.38);
    g.add(handle);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.78, 0.04), new THREE.MeshStandardMaterial({ color: 0xb0b8c0, roughness: 0.4, metalness: 0.5 }));
    door.position.set(0, 1.35, 0.38);
    g.add(door);
    return g;
  },
  desk(opts = {}) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.7), new THREE.MeshStandardMaterial({ color: 0x5a4326, roughness: 0.88 }));
    top.position.y = 0.78; top.castShadow = true;
    g.add(top);
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.78, 0.09), new THREE.MeshStandardMaterial({ color: 0x38281a }));
      leg.position.set(s * 0.65, 0.39, 0);
      g.add(leg);
    }
    const drawer = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 0.5), new THREE.MeshStandardMaterial({ color: 0x4a3522 }));
    drawer.position.set(0, 0.62, 0);
    g.add(drawer);
    return g;
  },
  lamp() {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.06, 10), new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.6 }));
    base.position.y = 0.03;
    g.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 8), new THREE.MeshStandardMaterial({ color: 0x3a322a, roughness: 0.7 }));
    pole.position.y = 0.58;
    g.add(pole);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.32, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xc9a86a, roughness: 0.8, emissive: 0x332211 }));
    shade.position.y = 1.24;
    g.add(shade);
    return g;
  },
  rug() {
    const g = new THREE.Group();
    const r = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), new THREE.MeshStandardMaterial({ color: 0x5a4232, roughness: 1, side: THREE.DoubleSide }));
    r.rotation.x = -Math.PI / 2; r.position.y = 0.02;
    g.add(r);
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1), new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 1, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.025;
    g.add(ring);
    return g;
  },
  cabinet(opts = {}) {
    const g = new THREE.Group();
    const w = 1.4, h = 1.9, d = 0.6;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: 0x463323, roughness: 0.85 }));
    body.position.y = h / 2; body.castShadow = true;
    g.add(body);
    for (let i = 0; i < 3; i++) {
      const drawer = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 0.42, 0.08), new THREE.MeshStandardMaterial({ color: 0x5a4530, roughness: 0.8 }));
      drawer.position.set(0, 0.35 + i * 0.55, d / 2 + 0.02);
      g.add(drawer);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), new THREE.MeshStandardMaterial({ color: 0xb08a4a, metalness: 0.7, roughness: 0.4 }));
      knob.position.set(0, 0.35 + i * 0.55, d / 2 + 0.08);
      g.add(knob);
    }
    return g;
  },
  heater() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3, 0.55), new THREE.MeshStandardMaterial({ color: 0x6a7076, roughness: 0.5, metalness: 0.6 }));
    body.position.y = 0.65; body.castShadow = true;
    g.add(body);
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.06), new THREE.MeshStandardMaterial({ color: 0x2a2e33 }));
    bar1.position.set(0, 1.2, 0.29);
    g.add(bar1);
    return g;
  },
  computer(opts = {}) {
    const g = new THREE.Group();
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.4), new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.5, metalness: 0.4 }));
    stand.position.y = 0.35;
    g.add(stand);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 0.06), new THREE.MeshStandardMaterial({ color: 0x1a2a2a, roughness: 0.3, emissive: 0x103030, emissiveIntensity: 0.7 }));
    screen.position.y = 0.68;
    g.add(screen);
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.35), new THREE.MeshStandardMaterial({ color: 0x30353b, roughness: 0.6 }));
    kb.position.set(0, 0.03, 0.15);
    g.add(kb);
    return g;
  },
  microscope() {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.24), new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.5, metalness: 0.5 }));
    base.position.y = 0.05;
    g.add(base);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.42, 8), new THREE.MeshStandardMaterial({ color: 0xb0b4b8, metalness: 0.7, roughness: 0.3 }));
    arm.position.set(0, 0.3, -0.04);
    arm.rotation.x = 0.22;
    g.add(arm);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.24, 10), new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.4, metalness: 0.5 }));
    tube.position.set(0, 0.46, 0.05);
    tube.rotation.x = 0.22;
    g.add(tube);
    const stage = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.2), new THREE.MeshStandardMaterial({ color: 0x2a2e33 }));
    stage.position.set(0, 0.2, 0.08);
    g.add(stage);
    return g;
  },
  refrigerator2() { return FURNITURE.fridge(); },
  stove() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.9, 0.7), new THREE.MeshStandardMaterial({ color: 0x3a3e42, roughness: 0.5, metalness: 0.5 }));
    body.position.y = 0.45; body.castShadow = true;
    g.add(body);
    for (let i = 0; i < 4; i++) {
      const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 12), new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.7 }));
      burner.position.set((i % 2 - 0.5) * 0.45, 0.91, Math.floor(i / 2) * 0.32 - 0.16);
      g.add(burner);
    }
    const oven = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.08), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3, metalness: 0.5 }));
    oven.position.set(0, 0.45, 0.36);
    g.add(oven);
    return g;
  },
  sink() {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.85, 0.7), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.4, metalness: 0.6 }));
    base.position.y = 0.42; base.castShadow = true;
    g.add(base);
    const basin = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.5), new THREE.MeshStandardMaterial({ color: 0x6a7076, roughness: 0.3, metalness: 0.7 }));
    basin.position.y = 0.9;
    g.add(basin);
    const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0xb0b4b8, metalness: 0.8, roughness: 0.25 }));
    faucet.position.set(0, 1.05, -0.25);
    g.add(faucet);
    return g;
  },
  washingMachine() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.8), new THREE.MeshStandardMaterial({ color: 0xb0b6ba, roughness: 0.4, metalness: 0.4 }));
    body.position.y = 0.43; body.castShadow = true;
    g.add(body);
    const door = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 20), new THREE.MeshStandardMaterial({ color: 0x20262c, roughness: 0.2, metalness: 0.6 }));
    door.rotation.x = Math.PI / 2;
    door.position.set(0, 0.45, 0.42);
    g.add(door);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, 0.06), new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.6 }));
    panel.position.set(0, 0.78, 0.42);
    g.add(panel);
    return g;
  },
  deskChairLamp() {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.05, 8), new THREE.MeshStandardMaterial({ color: 0x2a2620 }));
    base.position.y = 0.03;
    g.add(base);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0x3a322a }));
    arm.rotation.z = 0.6; arm.position.set(0.14, 0.28, 0);
    g.add(arm);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.16, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0xc9a86a, roughness: 0.8, emissive: 0x221a08 }));
    shade.position.set(0.28, 0.48, 0);
    shade.rotation.z = -0.5;
    g.add(shade);
    return g;
  },
};

// ---------- room builder ----------
export class Interior {
  constructor(opts) {
    // opts: { id, name, centerX, centerZ, w, d, floorH, wallH, floor, wall, ceiling, doorSide, loot: [...], furniture: [...] }
    this.id = opts.id;
    this.name = opts.name || opts.id;
    this.cx = opts.centerX ?? opts.cx;
    this.cz = opts.centerZ ?? opts.cz;
    this.w = opts.w;
    this.d = opts.d;
    this.floorH = opts.floorH ?? terrainHeight(this.cx, this.cz);
    this.wallH = opts.wallH ?? 4.0;
    this.doorSide = opts.doorSide || 'front';
    this.doorOpen = 0;
    this.doorOpenTarget = 0;
    this.group = new THREE.Group();
    this.group.name = `interior-${this.id}`;
    this.colliders = [];
    this.interactables = []; // registered in world.interactables by name
    this.loot = opts.loot || [];
    this.furnitureList = opts.furniture || [];
    this._build();
  }

  _build() {
    const g = this.group;
    const cx = this.cx, cz = this.cz, w = this.w, d = this.d, hh = this.floorH;
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x8a857a, roughness: 0.95, side: THREE.BackSide });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 0.95 });
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x6a655c, roughness: 0.95, side: THREE.BackSide });
    const wallH = this.wallH;

    // floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, hh + 0.05, cz);
    floor.receiveShadow = true;
    g.add(floor);

    // ceiling
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(cx, hh + wallH, cz);
    g.add(ceil);

    // 4 inner walls (skip front side — door gap)
    const wallMatB = wallMat;
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(w, wallH), wallMatB);
    backWall.position.set(cx, hh + wallH / 2, cz - d / 2);
    g.add(backWall);
    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(d, wallH), wallMatB);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(cx - w / 2, hh + wallH / 2, cz);
    g.add(leftWall);
    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(d, wallH), wallMatB);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(cx + w / 2, hh + wallH / 2, cz);
    g.add(rightWall);
    // front wall with door gap: two side panels
    const gapHalf = 1.0; // door half-width
    const segW = (w - gapHalf * 2) / 2;
    for (const s of [-1, 1]) {
      const seg = new THREE.Mesh(new THREE.PlaneGeometry(segW, wallH), wallMatB);
      seg.position.set(cx + s * (gapHalf + segW / 2), hh + wallH / 2, cz + d / 2);
      seg.rotation.y = Math.PI;
      g.add(seg);
    }
    // front lintel above door
    const lintel = new THREE.Mesh(new THREE.PlaneGeometry(gapHalf * 2, wallH - 2.3), wallMatB);
    lintel.rotation.y = Math.PI;
    lintel.position.set(cx, hh + 2.3 + (wallH - 2.3) / 2, cz + d / 2);
    g.add(lintel);

    // door (pivot at hinge, opens outward)
    const doorPivot = new THREE.Group();
    const doorW = gapHalf * 2;
    const doorH = 2.3;
    doorPivot.position.set(cx - gapHalf, hh, cz + d / 2);
    const doorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(doorW, doorH),
      new THREE.MeshStandardMaterial({ color: this.doorColor ?? 0x5a4326, roughness: 0.9, side: THREE.DoubleSide })
    );
    doorMesh.position.set(doorW / 2, doorH / 2, 0);
    doorMesh.castShadow = true;
    doorPivot.add(doorMesh);
    // door handle
    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshStandardMaterial({ color: 0xb0a060, metalness: 0.7, roughness: 0.35 }));
    handle.position.set(doorW - 0.22, 1.05, 0.06);
    doorPivot.add(handle);
    g.add(doorPivot);
    this.doorPivot = doorPivot;
    this.doorMesh = doorMesh;
    this.doorX = cx;
    this.doorZ = cz + d / 2;

    // door collider (thin box across the doorway when closed)
    this.doorCollider = { cx, cz: cz + d / 2, hw: gapHalf + 0.08, hd: 0.18, id: `door_${this.id}` };

    // furniture
    for (const f of this.furnitureList) this._addFurniture(f);

    // ambient interior light
    this.light = new THREE.PointLight(0xffe6b8, 1.4, 14, 1.8);
    this.light.position.set(this.cx, hh + this.wallH - 0.4, this.cz);
    g.add(this.light);
  }

  _addFurniture(def) {
    const builder = FURNITURE[def.type] || FURNITURE.table;
    const mesh = builder(def);
    const hgt = terrainHeight(def.x, def.z);
    mesh.position.set(def.x, hgt + 0.05 + (def.dy || 0), def.z);
    if (def.rot) mesh.rotation.y = def.rot;
    this.group.add(mesh);
    this.interactables.push({ type: 'furniture', name: def.name || def.type, x: def.x, z: def.z, mesh, def });
    // collision box for big furniture
    const size = def.size || this._defaultSize(def.type);
    if (size) this.colliders.push({ cx: def.x, cz: def.z, hw: size.w / 2, hd: size.d / 2, id: `furn_${def.type}_${this.id}` });
  }

  _defaultSize(type) {
    const sizes = {
      bed: { w: 1.6, d: 2.3 }, table: { w: 1.7, d: 1.0 }, desk: { w: 1.6, d: 0.8 },
      shelf: { w: 1.7, d: 0.6 }, counter: { w: 2.7, d: 1.1 }, fridge: { w: 1.0, d: 0.85 },
      cabinet: { w: 1.5, d: 0.7 }, heater: { w: 1.0, d: 0.65 }, computer: { w: 0.95, d: 0.55 },
      stove: { w: 1.1, d: 0.8 }, sink: { w: 1.0, d: 0.8 }, washingMachine: { w: 0.95, d: 0.9 },
    };
    return sizes[type] || null;
  }

  inside(x, z) {
    // inside the room (allow door gap)
    const hw = this.w / 2 - 0.4, hd = this.d / 2 - 0.4;
    const dx = x - this.cx, dz = z - this.cz;
    const inX = Math.abs(dx) < hw, inZ = Math.abs(dz) < hd;
    if (inX && inZ) return 'inside';
    // door gap corridor
    if (dz > 0 && dz < this.d / 2 + 1.2 && Math.abs(dx) < 1.15) {
      return 'door-zone';
    }
    return null;
  }

  distanceToDoor(x, z) {
    const dx = x - this.doorX, dz = z - this.doorZ;
    return Math.sqrt(dx * dx + dz * dz);
  }

  // called every frame by the game
  update(dt, px, pz) {
    const d = this.distanceToDoor(px, pz);
    // door opens when player is near either side of the door
    if (d < 2.6) this.doorOpenTarget = 1;
    else {
      // stay open if player is inside
      const inside = this.inside(px, pz);
      this.doorOpenTarget = (inside === 'inside') ? 0.85 : 0;
    }
    this.doorOpen = lerp(this.doorOpen, this.doorOpenTarget, Math.min(1, dt * 5.5));
    if (this.doorPivot) this.doorPivot.rotation.y = -this.doorOpen * 1.95;
    return this.doorOpen;
  }

  // is the doorway currently passable (open enough)?
  doorPassable() { return this.doorOpen > 0.55; }
}

// ---------- helper: interior loot ----------
export function makeLootChest(scene, id, x, z, items, label) {
  const hgt = terrainHeight(x, z);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.9), new THREE.MeshStandardMaterial({ color: 0x3b4a36, roughness: 0.8, metalness: 0.2 }));
  mesh.position.set(x, hgt + 0.3, z);
  mesh.castShadow = true;
  mesh.userData.interactable = true;
  scene.add(mesh);
  return { id, type: 'loot', name: label || 'Chest', x, z, mesh, data: { items } };
}
