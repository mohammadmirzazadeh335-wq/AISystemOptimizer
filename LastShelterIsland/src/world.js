// ============================================================
//  LAST SHELTER — world: terrain, water, zones, buildings, props
// ============================================================
import * as THREE from 'three';
import { fbm, makeRng, clamp, lerp } from './util.js';
import { CONFIG, ZONES, ISLAND_RADIUS } from './config.js';

const TERRAIN_RADIUS = ISLAND_RADIUS + 14;

export function terrainHeight(x, z) {
  const d = Math.sqrt(x * x + z * z);
  const edge = clamp(1 - (d - ISLAND_RADIUS * 0.55) / (ISLAND_RADIUS * 0.5), 0, 1);
  const base = fbm(x * 0.045 + 3.7, z * 0.045 + 8.1, 4) * 7.5;
  // Slight plateau in the central area so roads read
  const plateau = clamp(1 - (d - 26) / 40, 0, 1) * 1.2;
  const h = (base + plateau) * smoothstep(0, 1, edge) - 2.4 * (1 - edge);
  return h;
}
function smoothstep(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
export function waterLevel() { return 0.25; }

export class Colliders {
  constructor() { this.boxes = []; this.circles = []; }
  addBox(cx, cz, hw, hd) { this.boxes.push({ cx, cz, hw, hd }); }
  addCircle(cx, cz, r) { this.circles.push({ cx, cz, r }); }
  collide(px, pz) {
    // returns corrected x,z
    for (const b of this.boxes) {
      // box clamp
      const dx = px - b.cx, dz = pz - b.cz;
      if (Math.abs(dx) < b.hw && Math.abs(dz) < b.hd) {
        // push out along smallest penetration
        const pxOver = b.hw - Math.abs(dx), pzOver = b.hd - Math.abs(dz);
        if (pxOver < pzOver) px = b.cx + Math.sign(dx) * (b.hw + 0.001);
        else pz = b.cz + Math.sign(dz) * (b.hd + 0.001);
      }
    }
    for (const c of this.circles) {
      const dx = px - c.cx, dz = pz - c.cz;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < c.r && d > 0.0001) {
        px = c.cx + (dx / d) * (c.r + 0.001);
        pz = c.cz + (dz / d) * (c.r + 0.001);
      }
    }
    return { x: px, z: pz };
  }
}

export class World {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.colliders = new Colliders();
    this.interactables = []; // { id, type, name, x, z, mesh, data }
    this.pickups = [];       // loot piles
    this.buildings = [];
    this.zoneMesh = [];
    this._build();
  }

  _makeMaterials() {
    return {
      terrain: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true }),
      water: new THREE.MeshStandardMaterial({ color: 0x1e3a4a, transparent: true, opacity: 0.82, roughness: 0.25, metalness: 0.4, flatShading: true }),
      road: new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.95, metalness: 0 }),
      dirt: new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1, metalness: 0 }),
      buildingA: new THREE.MeshStandardMaterial({ color: 0x6e6258, roughness: 0.9, metalness: 0.05 }),
      buildingB: new THREE.MeshStandardMaterial({ color: 0x51494a, roughness: 0.9, metalness: 0.05 }),
      buildingC: new THREE.MeshStandardMaterial({ color: 0x4a545e, roughness: 0.85, metalness: 0.08 }),
      roof: new THREE.MeshStandardMaterial({ color: 0x3b342f, roughness: 0.95, metalness: 0 }),
      windowLit: new THREE.MeshStandardMaterial({ color: 0xffcf6e, emissive: 0xffaa44, emissiveIntensity: 1.1, roughness: 0.4 }),
      windowDark: new THREE.MeshStandardMaterial({ color: 0x1c2228, roughness: 0.2, metalness: 0.4, emissive: 0x000000 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x6d4a2d, roughness: 0.9, metalness: 0 }),
      woodDark: new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.95, metalness: 0 }),
      metal: new THREE.MeshStandardMaterial({ color: 0x6a7078, roughness: 0.5, metalness: 0.6 }),
      rust: new THREE.MeshStandardMaterial({ color: 0x7a4a2a, roughness: 0.9, metalness: 0.25 }),
      leafA: new THREE.MeshStandardMaterial({ color: 0x2f4a2a, roughness: 1, flatShading: true }),
      leafB: new THREE.MeshStandardMaterial({ color: 0x38543a, roughness: 1, flatShading: true }),
      trunk: new THREE.MeshStandardMaterial({ color: 0x4a3520, roughness: 1, metalness: 0 }),
      rock: new THREE.MeshStandardMaterial({ color: 0x5b5f63, roughness: 0.95, metalness: 0.05, flatShading: true }),
      grass: new THREE.MeshStandardMaterial({ color: 0x3f6233, roughness: 1, metalness: 0 }),
      sand: new THREE.MeshStandardMaterial({ color: 0x9a8663, roughness: 1, metalness: 0 }),
      concrete: new THREE.MeshStandardMaterial({ color: 0x7d7a72, roughness: 0.9, metalness: 0.05 }),
      whiteMetal: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.4, metalness: 0.5 }),
    };
  }

  _build() {
    this.mats = this._makeMaterials();
    this._terrain();
    this._water();
    this._zonedPoles();
    this._roads();
    this._shelter();
    this._city();
    this._forest();
    this._industrial();
    this._barracks();
    this._beach();
    this._airport();
    this._outerScatter();
  }

  // ---------- terrain ----------
  _terrain() {
    const size = TERRAIN_RADIUS * 2;
    const seg = 150;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cWater = new THREE.Color(0x6f5e3f);
    const cGrass = new THREE.Color(0x4c6a38);
    const cGrass2 = new THREE.Color(0x567a3a);
    const cSand = new THREE.Color(0xa08a5e);
    const cRock = new THREE.Color(0x6a675f);
    const cDirt = new THREE.Color(0x6b5539);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = terrainHeight(x, z);
      pos.setY(i, h);
      const n = fbm(x * 0.08 + 11, z * 0.08 + 4, 3);
      let c;
      const d = Math.sqrt(x * x + z * z);
      if (h < waterLevel() + 0.25) c = cSand;
      else if (h < waterLevel() + 0.9) c = d < 20 ? cDirt : cSand;
      else if (h > 6.6) c = cRock;
      else c = lerpColor(cGrass, cGrass2, n);
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.mats.terrain);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.name = 'terrain';
    this.scene.add(mesh);
  }

  _water() {
    const geo = new THREE.PlaneGeometry(TERRAIN_RADIUS * 2.2, TERRAIN_RADIUS * 2.2, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(geo, this.mats.water);
    water.position.y = waterLevel();
    this.scene.add(water);
    this.water = water;
  }

  // ---------- zone markers (soft rings) ----------
  _zonedPoles() {
    for (const z of ZONES) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(z.r - 0.5, z.r + 0.5, 48),
        new THREE.MeshBasicMaterial({ color: z.color, transparent: true, opacity: 0.18, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      const y = Math.max(terrainHeight(z.cx, z.cz), waterLevel() + 0.15) + 0.35;
      ring.position.set(z.cx, y, z.cz);
      this.scene.add(ring);
      this.zoneMesh.push(ring);
    }
  }

  // ---------- roads ----------
  _roads() {
    this._roads = [];
    const mat = this.mats.road;
    const dirtMat = this.mats.dirt;
    // Instead of fighting rotation, build paths in world space:
    const buildPath = (x0, z0, x1, z1, width, mat) => {
      const dx = x1 - x0, dz = z1 - z0;
      const len = Math.sqrt(dx * dx + dz * dz);
      const dirX = dx / len, dirZ = dz / len;
      const perpX = -dirZ, perpZ = dirX;
      const segs = Math.max(2, Math.floor(len / 3));
      const geo = new THREE.PlaneGeometry(width, len, 1, segs);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const w = pos.getX(i); // lateral offset
        const l = pos.getZ(i); // along-length offset (-len/2..len/2)
        const wx = x0 + perpX * w + dirX * l;
        const wz = z0 + perpZ * w + dirZ * l;
        const hh = terrainHeight(wx, wz);
        pos.setXYZ(i, wx, hh + 0.05, wz);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this._roads.push(mesh);
    };
    // Paths between zone centers
    const shelter = ZONES[0], city = ZONES[1], forest = ZONES[2], industrial = ZONES[3], barracks = ZONES[4], beach = ZONES[5], airport = ZONES[6];
    buildPath(shelter.cx, shelter.cz, city.cx, city.cz, 5, mat);
    buildPath(shelter.cx, shelter.cz, industrial.cx, industrial.cz, 5, mat);
    buildPath(shelter.cx, shelter.cz, barracks.cx, barracks.cz, 4.5, mat);
    buildPath(shelter.cx, shelter.cz, beach.cx, beach.cz, 4.5, mat);
    buildPath(shelter.cx, shelter.cz, forest.cx, forest.cz, 4, dirtMat);
    buildPath(shelter.cx, shelter.cz, airport.cx, airport.cz, 5, mat);
    buildPath(city.cx, city.cz, forest.cx, forest.cz, 3.5, dirtMat);
    buildPath(industrial.cx, industrial.cz, barracks.cx, barracks.cz, 3.5, dirtMat);
    buildPath(beach.cx, beach.cz, airport.cx, airport.cz, 4, dirtMat);
  }

  // ---------- props helpers ----------
  _tree(x, z, s = 1, type = 'leaf') {
    const hgt = terrainHeight(x, z);
    const group = new THREE.Group();
    const trunkH = 2.4 * s;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28 * s, 0.42 * s, trunkH, 7),
      this.mats.trunk
    );
    trunk.position.y = trunkH / 2;
    trunk.castShadow = true;
    group.add(trunk);
    if (type === 'pine') {
      const leaves = new THREE.Mesh(
        new THREE.ConeGeometry(1.5 * s, 3.6 * s, 7),
        Math.random() < 0.5 ? this.mats.leafA : this.mats.leafB
      );
      leaves.position.y = trunkH + 1.4 * s;
      leaves.castShadow = true;
      group.add(leaves);
    } else {
      const blob = new THREE.Mesh(
        new THREE.SphereGeometry(1.55 * s, 7, 6),
        Math.random() < 0.5 ? this.mats.leafA : this.mats.leafB
      );
      blob.scale.set(1, 0.85, 1);
      blob.position.y = trunkH + 1.2 * s;
      blob.castShadow = true;
      group.add(blob);
    }
    group.position.set(x, hgt, z);
    group.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(group);
    this.colliders.addCircle(x, z, 0.5 * s);
    return group;
  }

  _rock(x, z, s = 1) {
    const hgt = terrainHeight(x, z);
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0 * s, 0), this.mats.rock);
    rock.position.set(x, hgt + 0.35 * s, z);
    rock.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    rock.scale.set(s, s * 0.65, s);
    rock.castShadow = true; rock.receiveShadow = true;
    this.scene.add(rock);
    if (s > 0.85) this.colliders.addCircle(x, z, 0.9 * s);
  }

  _grassTuft(x, z, s = 1) {
    const hgt = terrainHeight(x, z);
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.16 * s, 0.85 * s, 5), this.mats.grass);
    blade.position.set(x, hgt + 0.4 * s, z);
    blade.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * Math.PI, (Math.random() - 0.5) * 0.5);
    this.scene.add(blade);
  }

  _building(x, z, w, d, h, opts = {}) {
    const hgt = terrainHeight(x, z);
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      opts.mat || this.mats.buildingA
    );
    base.position.set(x, hgt + h / 2, z);
    base.castShadow = true; base.receiveShadow = true;
    this.scene.add(base);
    // roof
    const roofH = 0.5;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, roofH, d + 0.5), this.mats.roof);
    roof.position.set(x, hgt + h + roofH / 2, z);
    roof.castShadow = true;
    this.scene.add(roof);
    // windows (lit or dark)
    const winCount = opts.windows ?? 6;
    const lit = opts.lit ?? true;
    const winMat = lit ? this.mats.windowLit : this.mats.windowDark;
    const winGeo = new THREE.PlaneGeometry(0.7, 0.9);
    for (let i = 0; i < winCount; i++) {
      const side = i % 2 === 0 ? 'front' : 'back';
      const off = (i % 3 - 1) * (w * 0.25);
      const win = new THREE.Mesh(winGeo, winMat);
      if (side === 'front') { win.position.set(x + off, hgt + h * 0.55 + (i % 4) * 0.8, z + d / 2 + 0.01); }
      else { win.position.set(x + off, hgt + h * 0.55 + (i % 4) * 0.8, z - d / 2 - 0.01); win.rotation.y = Math.PI; }
      this.scene.add(win);
    }
    // door
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.2), this.mats.woodDark);
    door.position.set(x, hgt + 1.1, z + d / 2 + 0.02);
    this.scene.add(door);
    this.colliders.addBox(x, z, w / 2, d / 2);
    this.buildings.push({ x, z, w, d, h, mesh: base });
    return base;
  }

  // ---------- loot stash pickup ----------
  _loot(id, x, z, items, label = null) {
    const hgt = terrainHeight(x, z);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.6, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x3b4a36, roughness: 0.8, metalness: 0.2 })
    );
    mesh.position.set(x, hgt + 0.3, z);
    mesh.castShadow = true;
    mesh.userData.interactable = true;
    this.scene.add(mesh);
    this.interactables.push({ id, type: 'loot', name: label || 'Loot Stash', x, z, mesh, data: { items } });
    this.pickups.push(this.interactables[this.interactables.length - 1]);
    return mesh;
  }

  _chest(id, x, z, items, label = 'Chest') {
    const hgt = terrainHeight(x, z);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 0.55, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x5a4326, roughness: 0.8, metalness: 0.3 })
    );
    mesh.position.set(x, hgt + 0.28, z);
    mesh.castShadow = true;
    mesh.userData.interactable = true;
    this.scene.add(mesh);
    this.interactables.push({ id, type: 'loot', name: label, x, z, mesh, data: { items } });
    this.pickups.push(this.interactables[this.interactables.length - 1]);
    return mesh;
  }

  // ---------- zone builders ----------
  _shelter() {
    const z = ZONES[0];
    // Mansion (main)
    this.shelterMain = this._building(0, 12, 17, 12, 4.2, { mat: this.mats.buildingB, windows: 8, lit: false });
    // Garage (left of mansion)
    this.garage = this._building(-13, 2, 7, 10, 3.6, { mat: this.mats.buildingA, windows: 2, lit: false });
    // Workshop (right of mansion)
    this.workshop = this._building(11, 2, 6, 6, 3.2, { mat: this.mats.metal, windows: 4, lit: false });
    // loot near mansion
    this._loot('loot_shelter', 0, 6, [
      { item: 'wood', n: 6 }, { item: 'metal', n: 5 }, { item: 'cloth', n: 4 },
      { item: 'water', n: 3 }, { item: 'food', n: 3 }, { item: 'medicine', n: 2 },
      { item: 'flashlight', n: 1 }, { item: 'knife', n: 1 },
    ], 'Wardrobe');
    this._loot('loot_garage_tools', -12.5, 4.5, [
      { item: 'metal', n: 8 }, { item: 'plastic', n: 5 }, { item: 'wire', n: 4 },
      { item: 'circuit', n: 1 }, { item: 'battery', n: 3 }, { item: 'tools', n: 1 },
    ], 'Garage Stash');
    this._loot('loot_workshop', 10.5, 5, [
      { item: 'wood', n: 8 }, { item: 'metal', n: 8 }, { item: 'cloth', n: 6 },
      { item: 'wire', n: 5 }, { item: 'circuit', n: 2 }, { item: 'battery', n: 2 },
    ], 'Workshop');
    // bed (companion rest zone) — inside yard
    this.bed = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 1.2), this.mats.woodDark);
    this.bed.position.set(2, terrainHeight(2, 5) + 0.25, 5);
    this.scene.add(this.bed);
  }

  _city() {
    const z = ZONES[1];
    // main road center street
    this._building(z.cx - 10, z.cz - 6, 7, 6, 4.4, { mat: this.mats.buildingA, windows: 5, lit: false }); // supermarket-ish
    this._building(z.cx + 4, z.cz - 10, 6, 5, 4.2, { mat: this.mats.buildingC, windows: 6, lit: true }); // school
    this._building(z.cx + 12, z.cz + 3, 6, 5, 3.8, { mat: this.mats.buildingB, windows: 3, lit: false }); // house
    this._building(z.cx - 8, z.cz + 9, 7, 6, 4.0, { mat: this.mats.buildingA, windows: 4, lit: false }); // house
    this._building(z.cx + 1, z.cz + 12, 6, 6, 3.6, { mat: this.mats.buildingB, windows: 3, lit: false }); // house
    // pharmacy — taller beacon
    this._building(z.cx + 18, z.cz - 4, 5, 5, 6.4, { mat: this.mats.whiteMetal, windows: 5, lit: true });
    // pharmacy loot (medicine)
    this._chest('loot_pharmacy', z.cx + 18, z.cz - 2, [
      { item: 'medicine', n: 6 }, { item: 'bandage', n: 4 }, { item: 'food', n: 3 },
      { item: 'water', n: 4 }, { item: 'medkit', n: 2 },
    ], 'Pharmacy Cabinet');
    // supermarket loot
    this._chest('loot_market', z.cx - 10, z.cz - 4, [
      { item: 'food', n: 10 }, { item: 'water', n: 8 }, { item: 'canned', n: 0 },
      { item: 'cloth', n: 4 }, { item: 'plastic', n: 4 },
    ], 'Market Shelf');
    // school
    this._chest('loot_school', z.cx + 4, z.cz - 8, [
      { item: 'cloth', n: 8 }, { item: 'wood', n: 8 }, { item: 'medicine', n: 2 },
      { item: 'food', n: 4 }, { item: 'water', n: 4 },
    ], 'School Supplies');
    // houses
    this._chest('loot_house1', z.cx + 12, z.cz + 5, [
      { item: 'food', n: 6 }, { item: 'water', n: 5 }, { item: 'cloth', n: 5 },
      { item: 'battery', n: 2 }, { item: 'medicine', n: 1 },
    ], 'House Stash');
    this._chest('loot_house2', z.cx - 8, z.cz + 11, [
      { item: 'food', n: 6 }, { item: 'water', n: 4 }, { item: 'cloth', n: 4 },
      { item: 'metal', n: 3 }, { item: 'plastic', n: 3 },
    ], 'House Stash');
  }

  _forest() {
    const z = ZONES[2];
    const rng = makeRng(42);
    for (let i = 0; i < 55; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = 6 + rng() * (z.r - 4);
      const x = z.cx + Math.cos(ang) * rad;
      const zz = z.cz + Math.sin(ang) * rad;
      if (Math.abs(x - z.cx) < 4 && Math.abs(zz - z.cz) < 4) continue;
      this._tree(x, zz, 0.8 + rng() * 0.7, rng() < 0.35 ? 'pine' : 'leaf');
    }
    for (let i = 0; i < 22; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = 2 + rng() * (z.r - 4);
      this._grassTuft(z.cx + Math.cos(ang) * rad, z.cz + Math.sin(ang) * rad, 0.9 + rng() * 0.6);
    }
    for (let i = 0; i < 6; i++) this._rock(z.cx + (rng() - 0.5) * (z.r * 1.6), z.cz + (rng() - 0.5) * (z.r * 1.6), 0.7 + rng() * 0.8);
    // forest cabin
    this._building(z.cx + 12, z.cz - 6, 5, 4, 3.0, { mat: this.mats.woodDark, windows: 3, lit: false });
    this._chest('loot_cabin', z.cx + 12, z.cz - 2, [
      { item: 'wood', n: 10 }, { item: 'food', n: 6 }, { item: 'water', n: 5 },
      { item: 'cloth', n: 6 }, { item: 'medicine', n: 2 }, { item: 'battery', n: 1 },
    ], 'Cabin');
  }

  _industrial() {
    const z = ZONES[3];
    // main warehouse (big)
    this.warehouse = this._building(z.cx + 2, z.cz - 4, 18, 12, 5.2, { mat: this.mats.buildingC, windows: 8, lit: false });
    // smaller building
    this._building(z.cx - 12, z.cz + 8, 7, 6, 3.6, { mat: this.mats.metal, windows: 4, lit: false });
    // machine junk piles
    for (let i = 0; i < 8; i++) {
      const x = z.cx + (Math.random() - 0.5) * 30;
      const zz = z.cz + (Math.random() - 0.5) * 22;
      this._rock(x, zz, 0.6 + Math.random() * 0.9);
    }
    // research notes (side quest)
    this._chest('loot_notes', z.cx + 0, z.cz - 4, [
      { item: 'metal', n: 6 }, { item: 'circuit', n: 2 }, { item: 'wire', n: 6 },
      { item: 'battery', n: 2 },
    ], 'Research Notes');
    this._chest('loot_industrial', z.cx + 6, z.cz + 2, [
      { item: 'metal', n: 14 }, { item: 'plastic', n: 8 }, { item: 'wire', n: 8 },
      { item: 'circuit', n: 2 }, { item: 'fuel', n: 4 }, { item: 'battery', n: 3 },
    ], 'Warehouse');
  }

  _barracks() {
    const z = ZONES[4];
    // fortified building
    this._building(z.cx - 6, z.cz - 2, 10, 7, 4.0, { mat: this.mats.metal, windows: 6, lit: false });
    // barracks dormitory
    this._building(z.cx + 10, z.cz + 6, 8, 6, 3.6, { mat: this.mats.buildingB, windows: 5, lit: false });
    // tank (visual proxy)
    const tankMesh = new THREE.Group();
    const tankBody = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 5.6), this.mats.rust);
    tankBody.position.y = 1.4; tankBody.castShadow = true;
    tankMesh.add(tankBody);
    const turret = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 2.0), this.mats.rust);
    turret.position.y = 2.5; turret.position.z = -0.4; turret.castShadow = true;
    tankMesh.add(turret);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 3.4, 8), this.mats.metal);
    barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 2.6, 2.4); barrel.castShadow = true;
    tankMesh.add(barrel);
    const tankH = terrainHeight(z.cx + 2, z.cz + 8);
    tankMesh.position.set(z.cx + 2, tankH, z.cz + 8);
    this.scene.add(tankMesh);
    this.colliders.addBox(z.cx + 2, z.cz + 8, 2.4, 3.4);
    this.tank = tankMesh;
    this._chest('loot_barracks1', z.cx - 6, z.cz - 3, [
      { item: 'ammo', n: 30 }, { item: 'metal', n: 12 }, { item: 'circuit', n: 1 },
      { item: 'plastic', n: 6 }, { item: 'medicine', n: 2 }, { item: 'food', n: 4 },
    ], 'Barracks');
    this._chest('loot_barracks2', z.cx + 10, z.cz + 8, [
      { item: 'ammo', n: 20 }, { item: 'metal', n: 10 }, { item: 'wire', n: 6 },
      { item: 'battery', n: 3 }, { item: 'medicine', n: 3 }, { item: 'food', n: 4 },
    ], 'Dorm Storage');
  }

  _beach() {
    const z = ZONES[5];
    // sand patch overlay
    const sand = new THREE.Mesh(new THREE.CircleGeometry(z.r * 0.8, 36), this.mats.sand);
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(z.cx, waterLevel() + 0.05, z.cz);
    this.scene.add(sand);
    // small building / dock house
    this._building(z.cx - 6, z.cz - 6, 6, 5, 3.4, { mat: this.mats.buildingA, windows: 3, lit: false });
    // pier (simple plank)
    const pier = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.3, 10), this.mats.wood);
    pier.position.set(z.cx + 8, waterLevel() + 0.4, z.cz + 4);
    pier.castShadow = true;
    this.scene.add(pier);
    // loot
    this._chest('loot_beach', z.cx - 6, z.cz - 4, [
      { item: 'fuel', n: 6 }, { item: 'wood', n: 8 }, { item: 'cloth', n: 6 },
      { item: 'food', n: 6 }, { item: 'water', n: 5 }, { item: 'medicine', n: 1 },
    ], 'Beach Store');
    this._chest('loot_port', z.cx + 8, z.cz + 4, [
      { item: 'fuel', n: 10 }, { item: 'plastic', n: 10 }, { item: 'metal', n: 8 },
      { item: 'wire', n: 6 }, { item: 'circuit', n: 1 },
    ], 'Port Cargo');
  }

  _airport() {
    const z = ZONES[6];
    // runway (long plane slightly raised)
    const rw = new THREE.Mesh(new THREE.BoxGeometry(6, 0.35, z.r * 2 - 6), new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.95 }));
    rw.position.set(z.cx + 8, terrainHeight(z.cx + 8, z.cz) + 0.3, z.cz);
    rw.castShadow = true; rw.receiveShadow = true;
    this.scene.add(rw);
    // control tower
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.6, 6, 10), this.mats.whiteMetal);
    tower.position.set(z.cx - 2, terrainHeight(z.cx - 2, z.cz - 6) + 3, z.cz - 6);
    tower.castShadow = true;
    this.scene.add(tower);
    this.colliders.addCircle(z.cx - 2, z.cz - 6, 1.8);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.3, 1.8, 10), this.mats.windowDark);
    cab.position.set(z.cx - 2, tower.position.y + 3.8, z.cz - 6);
    this.scene.add(cab);
    // hangar building
    this._building(z.cx - 10, z.cz + 8, 9, 7, 4.4, { mat: this.mats.metal, windows: 2, lit: true });
    this._chest('loot_hangar', z.cx - 10, z.cz + 8, [
      { item: 'metal', n: 16 }, { item: 'wood', n: 10 }, { item: 'fuel', n: 6 },
      { item: 'circuit', n: 2 }, { item: 'battery', n: 2 }, { item: 'plastic', n: 8 },
    ], 'Hangar');
    // small plane placeholder (simple low-poly)
    const plane = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.45, 4.6, 10), this.mats.whiteMetal);
    body.rotation.z = Math.PI / 2; body.rotation.x = Math.PI / 2;
    body.castShadow = true;
    plane.add(body);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.12, 1.4), this.mats.whiteMetal);
    wing.position.y = 0.1; wing.castShadow = true;
    plane.add(wing);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.3, 0.9), this.mats.whiteMetal);
    tail.position.set(-2.2, 0.5, 0);
    plane.add(tail);
    const planeH = terrainHeight(z.cx + 14, z.cz - 2);
    plane.position.set(z.cx + 14, planeH + 0.8, z.cz - 2);
    plane.rotation.y = Math.PI / 2;
    this.scene.add(plane);
    this.plane = plane;
  }

  _outerScatter() {
    // scattered trees/rocks around the island edges
    const rng = makeRng(13);
    for (let i = 0; i < 60; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = ISLAND_RADIUS * (0.72 + rng() * 0.18);
      const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
      if (this._nearZoneCenter(x, z)) continue;
      this._tree(x, z, 0.7 + rng() * 0.9, rng() < 0.4 ? 'pine' : 'leaf');
    }
    for (let i = 0; i < 30; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = ISLAND_RADIUS * (0.8 + rng() * 0.12);
      this._rock(Math.cos(ang) * rad, Math.sin(ang) * rad, 0.6 + rng() * 0.9);
    }
  }

  _nearZoneCenter(x, z) {
    for (const zone of ZONES) {
      if (Math.sqrt((x - zone.cx) ** 2 + (z - zone.cz) ** 2) < zone.r * 0.7) return true;
    }
    return false;
  }
}

function lerpColor(a, b, t) {
  const c = new THREE.Color();
  c.copy(a).lerp(b, t);
  return c;
}

// expose lerpColor
export { lerpColor };
