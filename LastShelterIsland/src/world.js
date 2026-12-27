// ============================================================
//  LAST SHELTER — world: terrain, water, zones, buildings, props
// ============================================================
import * as THREE from 'three';
import { fbm, makeRng, clamp, lerp } from './util.js';
import { CONFIG, ZONES, ISLAND_RADIUS, NEW_BUILDINGS } from './config.js';
import { Interior } from './interior.js';
import { Props } from './props.js';
const __NEW_BUILDINGS__ = NEW_BUILDINGS;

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
  constructor() { this.boxes = []; this.circles = []; this._disabled = new Set(); }
  addBox(cx, cz, hw, hd, id = null) { this.boxes.push({ cx, cz, hw, hd, id }); }
  addCircle(cx, cz, r) { this.circles.push({ cx, cz, r }); }
  setEnabled(id, on) {
    if (on) this._disabled.delete(id); else this._disabled.add(id);
  }
  collide(px, pz) {
    // returns corrected x,z
    for (const b of this.boxes) {
      if (b.id && this._disabled.has(b.id)) continue;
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
    this.interiors = [];
    this._swayTrees = [];
    this._props = null;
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
    this.props = new Props(this.scene, this.mats, this.colliders);
    this._terrain();
    this._sky();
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
    this._newBuildings();
    this._zoneDressing();
    this._outerScatter();
    this._buildInteriors();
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
    const geo = new THREE.PlaneGeometry(TERRAIN_RADIUS * 2.2, TERRAIN_RADIUS * 2.2, 48, 48);
    geo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(geo, this.mats.water);
    water.position.y = waterLevel();
    this.scene.add(water);
    this.water = water;
    this._waterBase = geo.attributes.position.array.slice();
  }

  _sky() {
    // Simple gradient sky dome
    const geo = new THREE.SphereGeometry(320, 16, 12);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { offset: { value: 33 }, exponent: { value: 0.7 }, colorTop: { value: new THREE.Color(0x4a6a80) }, colorBottom: { value: new THREE.Color(0xd8c8a8) } },
      vertexShader: `varying vec3 vWorldPosition; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPosition = wp.xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 colorTop; uniform vec3 colorBottom; uniform float offset; uniform float exponent; varying vec3 vWorldPosition; void main() { float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y; vec3 col = mix(colorBottom, colorTop, pow(max(h, 0.0), exponent)); gl_FragColor = vec4(col, 1.0); }`,
    });
    const sky = new THREE.Mesh(geo, mat);
    sky.name = 'sky';
    this.scene.add(sky);
    this.sky = sky;
  }

  _label(text, x, z, y = 0, color = '#ffd98a') {
    // floating canvas-texture label
    const cnv = document.createElement('canvas');
    cnv.width = 256; cnv.height = 64;
    const ctx = cnv.getContext && cnv.getContext('2d');
    if (!ctx) return null; // headless: no canvas support
    ctx.fillStyle = 'rgba(10, 14, 16, 0.72)';
    ctx.beginPath();
    ctx.roundRect?.(8, 8, 240, 48, 10) || ctx.rect(8, 8, 240, 48);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 212, 138, 0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 33);
    const tex = new THREE.CanvasTexture(cnv);
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    const hgt = terrainHeight(x, z);
    sprite.scale.set(5.5, 1.4, 1);
    sprite.position.set(x, hgt + (y || 5.5), z);
    this.scene.add(sprite);
    return sprite;
  }

  update(dt) {
    // wind sway on tree canopies
    const t = performance.now() * 0.001;
    // antenna beacon blink
    if (this._antennaTip && this._antennaTip.material) {
      this._antennaTip.material.emissiveIntensity = (Math.sin(t * 2.4) > 0.3) ? 2.6 : 0.4;
    }
    for (const e of this._swayTrees) {
      const sway = Math.sin(t * 1.35 + e.phase) * 0.045 * e.s;
      e.group.rotation.z = sway;
    }
    // animate water
    if (this.water && this._waterBase) {
      const geo = this.water.geometry;
      const pos = geo.attributes.position;
      const base = this._waterBase;
      const t = performance.now() * 0.0016;
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3], bz = base[i * 3 + 2];
        const h = Math.sin(t + bx * 0.16) * 0.18 + Math.cos(t * 0.7 + bz * 0.13) * 0.14;
        pos.setY(i, h);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    }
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
      // floating zone label
      this._label(z.name.toUpperCase(), z.cx, z.cz - z.r * 0.55, 9.5, '#e8eef2');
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
      new THREE.CylinderGeometry(0.26 * s, 0.44 * s, trunkH, 8),
      this.mats.trunk
    );
    trunk.position.y = trunkH / 2;
    trunk.castShadow = true;
    group.add(trunk);
    if (type === 'pine') {
      // 3 stacked cones for layered canopy
      for (let i = 0; i < 3; i++) {
        const r = (1.55 - i * 0.38) * s;
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(r, 2.4 * s, 8),
          i % 2 === 0 ? this.mats.leafA : this.mats.leafB
        );
        cone.position.y = trunkH + 0.6 * s + i * 1.15 * s;
        cone.castShadow = true;
        group.add(cone);
      }
    } else {
      // 2-3 overlapping blobs for canopy
      const blobCount = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < blobCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const r = (1.35 - i * 0.25) * s;
        const blob = new THREE.Mesh(
          new THREE.SphereGeometry(r, 8, 7),
          Math.random() < 0.5 ? this.mats.leafA : this.mats.leafB
        );
        blob.scale.set(1, 0.78, 1);
        blob.position.set(Math.cos(ang) * 0.5 * s, trunkH + 1.15 * s + i * 0.45 * s, Math.sin(ang) * 0.5 * s);
        blob.castShadow = true;
        group.add(blob);
      }
    }
    group.position.set(x, hgt, z);
    group.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(group);
    this.colliders.addCircle(x, z, 0.5 * s);
    this._swayTrees.push({ group, foliage: group.children.slice(1), phase: Math.random() * Math.PI * 2, s });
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
    // roof slab + ridge
    const roofH = 0.45;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, roofH, d + 0.6), this.mats.roof);
    roof.position.set(x, hgt + h + roofH / 2, z);
    roof.castShadow = true;
    this.scene.add(roof);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.35, d * 0.6), this.mats.roof);
    ridge.position.set(x, hgt + h + roofH + 0.18, z);
    ridge.castShadow = true;
    this.scene.add(ridge);
    // trim ledge
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.3, d + 0.3), this.mats.wood);
    trim.position.set(x, hgt + h - 0.15, z);
    this.scene.add(trim);
    // windows with frames (lit or dark)
    const winCount = opts.windows ?? 6;
    const lit = opts.lit ?? true;
    const winMat = lit ? this.mats.windowLit : this.mats.windowDark;
    const frameMat = this.mats.woodDark;
    for (let i = 0; i < winCount; i++) {
      const side = i % 2 === 0 ? 'front' : 'back';
      const off = (i % 3 - 1) * (w * 0.26);
      const wy = hgt + h * 0.45 + (Math.floor(i / 2) % 3) * 0.9;
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1), frameMat);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.92), winMat);
      if (side === 'front') {
        frame.position.set(x + off, wy, z + d / 2 + 0.03);
        pane.position.set(x + off, wy, z + d / 2 + 0.05);
      } else {
        frame.position.set(x + off, wy, z - d / 2 - 0.03); frame.rotation.y = Math.PI;
        pane.position.set(x + off, wy, z - d / 2 - 0.05); pane.rotation.y = Math.PI;
      }
      this.scene.add(frame, pane);
    }
    // door with frame (skip for enterable buildings — interiors have animated doors)
    if (!opts.interiorId) {
      const door = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.3), this.mats.woodDark);
      door.position.set(x, hgt + 1.15, z + d / 2 + 0.05);
      this.scene.add(door);
      const doorFrame = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.5), this.mats.wood);
      doorFrame.position.set(x, hgt + 1.25, z + d / 2 + 0.02);
      this.scene.add(doorFrame);
      door.position.z = z + d / 2 + 0.08;
    }
    if (!opts.interiorId) this.colliders.addBox(x, z, w / 2, d / 2);
    this.buildings.push({ x, z, w, d, h, mesh: base, id: opts.interiorId || null });
    return base;
  }

  // ---------- interiors (built once) ----------
  _buildInteriors() {
    const defs = [
      { id: 'shelter_mansion', name: 'Raven Mansion', cx: 0, cz: 12, w: 15, d: 10, h: 3.5, furniture: [
        { type: 'bed', x: -4, z: 13, rot: 0.12, name: 'Old Queen Bed' },
        { type: 'table', x: 1.5, z: 10.2, rot: 0.1, name: 'Oak Desk' },
        { type: 'chair', x: 1.5, z: 11.5, rot: 0.2 },
        { type: 'shelf', x: -6.2, z: 13.5, rot: 0.15, name: 'Bookshelf' },
        { type: 'lamp', x: 3.4, z: 13.8, name: 'Table Lamp' },
        { type: 'rug', x: 0.5, z: 11.5, name: 'Worn Rug' },
        { type: 'cabinet', x: -5.8, z: 9.0, rot: 0.1, name: 'Storage Cabinet' },
      ], loot: [] },
      { id: 'supermarket', name: 'Kestrel Supermarket', cx: -56, cz: -12, w: 7, d: 6, h: 3.4, furniture: [
        { type: 'counter', x: -56, z: -12.5, rot: 0, name: 'Checkout Counter' },
        { type: 'shelf', x: -58.6, z: -10.5, rot: 0.3, name: 'Snack Shelf' },
        { type: 'fridge', x: -53.5, z: -10.6, rot: -0.2, name: 'Coolers' },
        { type: 'rug', x: -56, z: -12.8, name: 'Worn Rug' },
      ], loot: [] },
      { id: 'school', name: 'Kestrel School', cx: -42, cz: -16, w: 6, d: 5, h: 3.3, furniture: [
        { type: 'desk', x: -43.5, z: -15.2, rot: 0.06, name: 'Desk' },
        { type: 'desk', x: -41.0, z: -15.2, rot: -0.05, name: 'Desk' },
        { type: 'desk', x: -42.2, z: -17.8, rot: 0.1, name: 'Teacher Desk' },
        { type: 'chair', x: -43.5, z: -16.0, rot: 0.1 },
        { type: 'chair', x: -41.0, z: -16.2, rot: -0.08 },
        { type: 'shelf', x: -39.6, z: -16.5, rot: 0.12, name: 'Supply Shelf' },
        { type: 'lamp', x: -44.2, z: -18.5, name: 'Lamp' },
      ], loot: [] },
      { id: 'hospital', name: 'Kestrel Hospital', cx: -34, cz: -4, w: 7, d: 5.5, h: 3.5, furniture: [
        { type: 'bed', x: -36.0, z: -4.6, rot: 0.1, name: 'Patient Bed' },
        { type: 'bed', x: -32.2, z: -4.6, rot: -0.08, name: 'Patient Bed' },
        { type: 'counter', x: -34, z: -8.0, rot: 0, name: 'Medicine Cabinet' },
        { type: 'fridge', x: -37.0, z: -1.9, rot: 0.35, name: 'Stock Cooler' },
        { type: 'lamp', x: -31.2, z: -7.6, name: 'Lamp' },
        { type: 'rug', x: -34, z: -3.6, name: 'Worn Rug' },
      ], loot: [{ item: 'medicine', n: 3 }, { item: 'bandage', n: 2 }] },
      { id: 'barracks_dorm', name: 'Raven Barracks', cx: 40, cz: 44, w: 7, d: 5, h: 3.3, furniture: [
        { type: 'bed', x: 38.2, z: 43.0, rot: 0.05, name: 'Cot' },
        { type: 'bed', x: 41.8, z: 43.0, rot: -0.05, name: 'Cot' },
        { type: 'table', x: 40, z: 46.6, rot: 0, name: 'Map Table' },
        { type: 'shelf', x: 43.0, z: 45.4, rot: 0.1, name: 'Supply Shelf' },
        { type: 'cabinet', x: 36.6, z: 46.3, rot: 0.28, name: 'Locker' },
      ], loot: [] },
      { id: 'hotel', name: 'Coral Hotel', cx: -32, cz: 40, w: 11, d: 7, h: 4.0, furniture: [
        { type: 'counter', x: -32.5, z: 36.6, rot: 0, name: 'Front Desk' },
        { type: 'lamp', x: -36.6, z: 41.2, name: 'Lamp' },
        { type: 'lamp', x: -28.2, z: 41.2, name: 'Lamp' },
        { type: 'cabinet', x: -36.6, z: 38.2, rot: 0.2, name: 'Lobby Cabinet' },
        { type: 'table', x: -29.2, z: 42.6, rot: 0.15, name: 'Coffee Table' },
        { type: 'chair', x: -29.2, z: 41.7, rot: -0.1 },
        { type: 'bed', x: -36.4, z: 43.0, rot: 0.5, name: 'Guest Bed' },
      ], loot: [{ item: 'cloth', n: 4 }, { item: 'food', n: 3 }] },
      { id: 'research', name: 'Research Center', cx: 62, cz: -14, w: 9, d: 8, h: 3.8, furniture: [
        { type: 'computer', x: 61.0, z: -17.2, rot: 0.1, name: 'Workstation' },
        { type: 'computer', x: 64.5, z: -16.4, rot: -0.3, name: 'Workstation' },
        { type: 'desk', x: 60.5, z: -11.0, rot: 0.04, name: 'Scientist Desk' },
        { type: 'shelf', x: 65.5, z: -12.2, rot: -0.1, name: 'Research Shelf' },
        { type: 'cabinet', x: 57.7, z: -16.4, rot: 0.2, name: 'Specimen Cabinet' },
        { type: 'counter', x: 63.5, z: -18.4, rot: 0, name: 'Prep Counter' },
      ], loot: [{ item: 'circuit', n: 2 }, { item: 'note', n: 1 }] },
    ];
    for (const def of defs) {
      const interior = new Interior({ ...def, doorSide: 'front' });
      this.scene.add(interior.group);
      const hw = def.w / 2, hd = def.d / 2;
      const gapHalf = 1.0;
      const segW = (def.w - gapHalf * 2) / 2;
      const wallT = 0.16;
      this.colliders.addBox(def.cx - (gapHalf + segW / 2), def.cz + hd, segW / 2, wallT, `front_${interior.id}_L`);
      this.colliders.addBox(def.cx + (gapHalf + segW / 2), def.cz + hd, segW / 2, wallT, `front_${interior.id}_R`);
      this.colliders.addBox(def.cx, def.cz - hd, hw, wallT, `back_${interior.id}`);
      this.colliders.addBox(def.cx - hw, def.cz, wallT, hd, `left_${interior.id}`);
      this.colliders.addBox(def.cx + hw, def.cz, wallT, hd, `right_${interior.id}`);
      this.colliders.addBox(def.cx, def.cz + hd, gapHalf + 0.1, 0.18, `door_${interior.id}`);
      for (const c of interior.colliders) this.colliders.addBox(c.cx, c.cz, c.hw, c.hd, c.id);
      for (const it of interior.interactables) {
        this.interactables.push({ id: `furn_${interior.id}_${it.name}`, type: 'furniture', name: it.name, x: it.x, z: it.z, mesh: it.mesh, data: { def: it.def }, interior: interior.id });
      }
      // interior loot: single chest per interior placed away from furniture center
      if (def.loot.length) {
        const lootX = def.cx + def.w * 0.22;
        const lootZ = def.cz - def.d * 0.18;
        const hgt = terrainHeight(lootX, lootZ);
        const items = def.loot.map(i => ({ item: i.item, n: i.n }));
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.85, 0.55, 0.85),
          new THREE.MeshStandardMaterial({ color: 0x3b4a36, roughness: 0.8, metalness: 0.2 })
        );
        mesh.position.set(lootX, hgt + 0.28, lootZ);
        mesh.castShadow = true;
        mesh.userData.interactable = true;
        this.scene.add(mesh);
        this.interactables.push({ id: `loot_${interior.id}`, type: 'chest', name: `${interior.name} Chest`, x: lootX, z: lootZ, mesh, data: { items }, interior: interior.id });
      }
      this.interiors.push(interior);
    }
  }

  // ---------- Phase 2: new buildings ----------
  _newBuildings() {
    const def = __NEW_BUILDINGS__;
    for (const b of def) {
      const mat = this.mats[b.mat] || this.mats.buildingA;
      this._building(b.cx, b.cz, b.w, b.d, b.h, { mat, windows: b.windows, lit: b.lit, interiorId: b.interiorId });
      // label
      this._label(b.name, b.cx, b.cz, b.h + 2.2, '#cfe4e0');
      // loot chest in front of building
      this._chest('loot_' + b.id, b.cx, b.cz + b.d / 2 + 2.2, b.loot, b.name + ' Chest');
      if (b.locked) {
        const it = this.interactables.find(i => i.id === 'loot_' + b.id);
        if (it) { it.locked = true; it.name = b.name + ' (Locked)'; }
      }
    }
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
    this.shelterMain = this._building(0, 12, 17, 12, 4.2, { mat: this.mats.buildingB, windows: 8, lit: false, interiorId: 'shelter_mansion' });
    // Garage (left of mansion)
    this.garage = this._building(-13, 2, 7, 10, 3.6, { mat: this.mats.buildingA, windows: 2, lit: false });
    // Workshop (right of mansion)
    this.workshop = this._building(11, 2, 6, 6, 3.2, { mat: this.mats.metal, windows: 4, lit: false });
    // loot near mansion
    this._loot('loot_shelter', 0, 4.4, [
      { item: 'wood', n: 6 }, { item: 'metal', n: 5 }, { item: 'cloth', n: 4 }, { item: 'nails', n: 4 },
      { item: 'water', n: 3 }, { item: 'food', n: 3 }, { item: 'medicine', n: 2 },
      { item: 'flashlight', n: 1 }, { item: 'knife', n: 1 },
    ], 'Wardrobe');
    this._loot('loot_garage_tools', -12.5, 4.5, [
      { item: 'metal', n: 8 }, { item: 'plastic', n: 5 }, { item: 'wire', n: 4 }, { item: 'nails', n: 5 },
      { item: 'circuit', n: 1 }, { item: 'battery', n: 3 }, { item: 'tools', n: 1 },
    ], 'Garage Stash');
    this._loot('loot_workshop', 10.5, 5, [
      { item: 'wood', n: 8 }, { item: 'metal', n: 8 }, { item: 'cloth', n: 6 }, { item: 'nails', n: 5 },
      { item: 'wire', n: 5 }, { item: 'circuit', n: 2 }, { item: 'battery', n: 2 },
    ], 'Workshop');
    // bed (companion rest zone) — inside yard
    this.bed = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 1.2), this.mats.woodDark);
    this.bed.position.set(2.5, terrainHeight(2.5, 4.3) + 0.25, 4.3);
    this.scene.add(this.bed);
    // --- Phase 2 shelter parts: pool, storage shed, kitchen hut, labels ---
    // Pool (decorative, in front of mansion)
    this._pool(6, 22.5);
    // Storage shed
    this._building(-11, 12, 5, 5, 3.0, { mat: this.mats.woodDark, windows: 2, lit: false });
    this._label('STORAGE', -11, 12, 4.6, '#d8c8a8');
    this._chest('loot_storage', -11, 15, [
      { item: 'wood', n: 6 }, { item: 'metal', n: 5 }, { item: 'food', n: 4 }, { item: 'water', n: 3 }, { item: 'nails', n: 4 },
    ], 'Storage Shed');
    // Kitchen annex (small building to the left)
    this._building(11, 12, 6, 6, 3.0, { mat: this.mats.buildingC, windows: 5, lit: false });
    this._label('KITCHEN', 11, 12, 4.6, '#d8c8a8');
    // Main mansion label
    this._label('RAVEN SHELTER', 0, 12, 6.5, '#ffd98a');
    this._label('GARAGE', -13, 2, 5.0, '#cfe4e0');
    this._label('WORKSHOP', 11, 2, 4.6, '#cfe4e0');
    // garden zone marker
    this._label('GARDEN', -5, 22.5, 4.4, '#a8e0a8');
  }

  _pool(cx, cz) {
    const hgt = terrainHeight(cx, cz);
    const pool = new THREE.Group();
    // basin
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.7, 18), new THREE.MeshStandardMaterial({ color: 0x9aa4a8, roughness: 0.5, metalness: 0.2 }));
    basin.castShadow = true;
    pool.add(basin);
    // water surface
    const water = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, 0.2, 18), new THREE.MeshStandardMaterial({ color: 0x4a8a9a, transparent: true, opacity: 0.8, roughness: 0.15, metalness: 0.3 }));
    water.position.y = 0.25;
    pool.add(water);
    pool.position.set(cx, hgt + 0.35, cz);
    this.scene.add(pool);
    this.pool = pool;
  }

  _city() {
    const z = ZONES[1];
    // main road center street
    this._building(z.cx - 10, z.cz - 6, 7, 6, 4.4, { mat: this.mats.buildingA, windows: 5, lit: false, interiorId: 'supermarket' }); // supermarket
    this._building(z.cx + 4, z.cz - 10, 6, 5, 4.2, { mat: this.mats.buildingC, windows: 6, lit: true, interiorId: 'school' }); // school
    this._building(z.cx + 12, z.cz + 3, 6, 5, 3.8, { mat: this.mats.buildingB, windows: 3, lit: false }); // house
    this._building(z.cx - 8, z.cz + 9, 7, 6, 4.0, { mat: this.mats.buildingA, windows: 4, lit: false }); // house
    this._building(z.cx + 1, z.cz + 12, 6, 6, 3.6, { mat: this.mats.buildingB, windows: 3, lit: false }); // house
    // pharmacy — taller beacon
    this._building(z.cx + 18, z.cz - 4, 5, 5, 6.4, { mat: this.mats.whiteMetal, windows: 5, lit: true }); // pharmacy (non-enterable)
    // hospital (enterable)
    this._building(z.cx + 12, z.cz + 2, 8, 6, 4.2, { mat: this.mats.whiteMetal, windows: 8, lit: true, interiorId: 'hospital' });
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
      { item: 'note', n: 1 },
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
      { item: 'note', n: 1 },
    ], 'Warehouse');
  }

  _barracks() {
    const z = ZONES[4];
    // fortified building
    this._building(z.cx - 6, z.cz - 2, 10, 7, 4.0, { mat: this.mats.metal, windows: 6, lit: false });
    // barracks dormitory
    this._building(z.cx + 10, z.cz + 6, 8, 6, 3.6, { mat: this.mats.buildingB, windows: 5, lit: false, interiorId: 'barracks_dorm' });
    // tank: now a real driveable vehicle placed by the game (no static mesh here)
    this.tank = null;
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
    // propeller at the nose (front, +x)
    this._planeProp = new THREE.Group();
    const propMat = new THREE.MeshStandardMaterial({ color: 0x1c1a1a, roughness: 0.6, metalness: 0.5 });
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 0.08), propMat);
      blade.rotation.x = (Math.PI * 2 / 3) * i;
      this._planeProp.add(blade);
    }
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), propMat);
    this._planeProp.add(hub);
    this._planeProp.position.set(2.5, 0.1, 0);
    plane.add(this._planeProp);
    // blinking beacon light on the tail
    this._planeBeacon = new THREE.PointLight(0xff4444, 0, 9, 2);
    this._planeBeacon.position.set(-2.2, 1.6, 0);
    plane.add(this._planeBeacon);
    const beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff4444 }));
    beaconMesh.position.set(-2.2, 1.35, 0);
    plane.add(beaconMesh);
    // plane-part loot chest (plane parts: engine, propeller, tires)
    const partsX = z.cx + 14, partsZ = z.cz - 6;
    this._chest('loot_plane_parts', partsX, partsZ, [
      { item: 'metal', n: 5 }, { item: 'circuit', n: 2 }, { item: 'battery', n: 1 }, { item: 'plastic', n: 4 },
    ], 'Plane Parts');
    // plane activation interactable — always present, gated by story
    const planeY = terrainHeight(z.cx + 14, z.cz - 2);
    plane.position.set(z.cx + 14, planeY + 0.8, z.cz - 2);
    plane.rotation.y = Math.PI / 2;
    this.scene.add(plane);
    this.plane = plane;
    this.interactables.push({ id: 'plane_activate', type: 'plane', name: 'Plane', x: z.cx + 14, z: z.cz - 2, mesh: plane, data: null });
  }

  // ---------- per-zone dressing ----------
  _zoneDressing() {
    const p = this.props;
    const z = ZONES;
    // --- Kestrel Crossing: broken cars, street lamps, signposts, debris
    const city = z[1];
    p.abandonedCar(city.cx - 6, city.cz - 2, 0.4, 0x4a5a6a);
    p.abandonedCar(city.cx + 8, city.cz - 6, -0.7, 0x6a3a3a);
    p.abandonedCar(city.cx - 2, city.cz + 5, 1.3, 0x3a4a3a);
    p.brokenSign(city.cx - 4, city.cz - 8, 0.3);
    p.streetLight(city.cx - 2, city.cz - 6, 0.2, true);
    p.streetLight(city.cx + 4, city.cz + 2, 0.2, false);
    p.barrel(city.cx + 8, city.cz + 3, 0x4a4034);
    p.barrel(city.cx - 7, city.cz + 2, 0x3a4438);
    p.rubble(city.cx - 1, city.cz - 12, 1.2);
    p.crateStack(city.cx - 9, city.cz - 10, 3, 0.2);

    // --- Whisperwood: stumps, broken fence, glow mushrooms (proxy props), debris
    const forest = z[2];
    p.fence(forest.cx + 8, forest.cz + 3, 5, 0.4);
    p.crateStack(forest.cx - 9, forest.cz + 4, 2, 0.5);
    p.rubble(forest.cx + 4, forest.cz - 4, 0.8);
    p.barrel(forest.cx - 4, forest.cz + 8, 0x3a4438);

    // --- Ashford Yards: pipes, crates, barrels, rubble
    const ind = z[3];
    p.pipeStack(ind.cx - 8, ind.cz + 2, 3, 0);
    p.crateStack(ind.cx + 10, ind.cz + 6, 4, 0.2);
    p.crateStack(ind.cx - 5, ind.cz - 6, 3, -0.4);
    p.barrel(ind.cx - 11, ind.cz - 3, 0x4a4034);
    p.barrel(ind.cx + 4, ind.cz + 4, 0x3a4438);
    p.rubble(ind.cx + 2, ind.cz - 8, 1.6);
    p.lightPost(ind.cx + 12, ind.cz - 3, true);
    p.brokenSign(ind.cx + 7, ind.cz + 9, -0.5);

    // --- Raven Barracks: tank wreck, tyre stack, fence, soldier barrels
    const bar = z[4];
    p.tankWreck(bar.cx - 10, bar.cz + 4, 0.7);
    p.tyreStack(bar.cx - 3, bar.cz - 5, 3);
    p.tyreStack(bar.cx + 6, bar.cz - 3, 2);
    p.fence(bar.cx + 4, bar.cz + 8, 7, -0.3);
    p.barrel(bar.cx + 1, bar.cz - 2, 0x3a4438);

    // --- Driftline Docks: pier, lamps, crates, dockyard
    const beach = z[5];
    p.dockPier(beach.cx + 10, beach.cz + 2, 0.1, 13);
    p.dockLamp(beach.cx + 8, beach.cz - 6, 0);
    p.dockLamp(beach.cx + 14, beach.cz + 8, 0);
    p.crateStack(beach.cx - 8, beach.cz + 5, 3, 0.3);
    p.tyreStack(beach.cx - 11, beach.cz + 2, 2);
    p.billboard(beach.cx - 4, beach.cz + 9, 0.35, 0x3a4a5a, 4.4, 1.7);

    // --- Coral Hotel: palm trees, sign, fence
    const hotel = z[7];
    p.palmTree(hotel.cx - 8, hotel.cz + 5, 1.1);
    p.palmTree(hotel.cx + 9, hotel.cz + 4, 0.9);
    p.palmTree(hotel.cx - 9, hotel.cz - 4, 0.85);
    p.hotelSign(hotel.cx + 5, hotel.cz + 4, -0.4);
    p.fence(hotel.cx - 3, hotel.cz + 7, 5, 0.1);

    // --- Research Center: antenna, crates, barrels, pipe
    const res = z[8];
    const tower = p.antennaTower(res.cx + 2, res.cz - 5, 10);
    this._antennaTip = tower.tip;
    p.crateStack(res.cx - 4, res.cz + 4, 2, 0.1);
    p.barrel(res.cx + 4, res.cz + 5, 0x4a5058);
    p.pipeStack(res.cx - 7, res.cz - 2, 2, 0.6);

    // --- Raven Field Airport: runway lights, billboard, hangar light
    const ap = z[6];
    for (let i = 0; i < 4; i++) {
      p.runwayLight(ap.cx + 9.5, ap.cz - 14 + i * 9, 0, i % 2 === 0 ? 0xffd0a0 : 0xaaffcc);
    }
    p.lightPost(ap.cx - 16, ap.cz - 2, true);
    p.billboard(ap.cx + 14, ap.cz - 12, 0.6, 0x3a4a5a, 3.6, 1.2);
    p.rubble(ap.cx - 12, ap.cz + 4, 1.1);
    p.barrel(ap.cx + 20, ap.cz + 4, 0x4a5058);

    // --- Raven Mansion extras: guard rail near pool, street lamp
    const shelter = z[0];
    p.guardRail(shelter.cx + 6, shelter.cz + 17, 6, 0.1);
    p.streetLight(shelter.cx - 18, shelter.cz - 8, 1.2, true);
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
