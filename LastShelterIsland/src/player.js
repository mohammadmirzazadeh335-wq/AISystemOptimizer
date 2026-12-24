// ============================================================
//  LAST SHELTER — player: movement, stats, camera, combat hooks
// ============================================================
import * as THREE from 'three';
import { clamp, lerp } from './util.js';
import { terrainHeight } from './world.js';
import { CONFIG } from './config.js';
import { WEAPON_MESH as WEAPON_MESH_CONFIG } from './combat.js';

export class Player {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    this.pos = new THREE.Vector3(0, 1.65, 6);
    this.yaw = Math.PI; // facing toward -z (city)
    this.pitch = 0.35;   // camera elevation

    this.health = CONFIG.player.maxHealth;
    this.hunger = CONFIG.player.maxHunger;
    this.thirst = CONFIG.player.maxThirst;
    this.stamina = CONFIG.player.maxStamina;
    this.maxStamina = CONFIG.player.maxStamina;

    this.onGround = true;
    this.verticalVel = 0;
    this.sprinting = false;

    this.flashlightOn = false;
    this._flashlight = null;

    // simple humanoid proxy mesh (capsule + head)
    this.mesh = new THREE.Group();
    this.body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.45, 1.05, 4, 10),
      new THREE.MeshStandardMaterial({ color: 0x3a4a3a, roughness: 0.85 })
    );
    this.body.position.y = 0.95;
    this.body.castShadow = true;
    this.mesh.add(this.body);
    this.head = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xc9a184, roughness: 0.7 })
    );
    this.head.position.y = 1.68;
    this.head.castShadow = true;
    this.mesh.add(this.head);
    // simple arms
    const armMat = new THREE.MeshStandardMaterial({ color: 0x2e3c2e, roughness: 0.9 });
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.7, 3, 8), armMat);
      arm.position.set(s * 0.55, 1.1, 0);
      arm.castShadow = true;
      arm.rotation.z = s * 0.15;
      this.mesh.add(arm);
    }
    // legs
    this.legs = [];
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.6, 3, 8), armMat);
      leg.position.set(s * 0.22, 0.35, 0);
      leg.castShadow = true;
      this.mesh.add(leg);
      this.legs.push({ mesh: leg, dir: s });
    }
    // held weapon (visible in right hand)
    this._weaponMesh = null;
    this.setWeapon('knife');

    this.mesh.position.copy(this.pos);
    this.scene.add(this.mesh);

    // inventory weapon/equipment state is in game.inventory
    // camera rig
    this.camDistance = 5.2;
    this.camHeight = 2.4;
    this.camTargetY = 1.55;
    this.camPos = new THREE.Vector3();
  }

  setWeapon(name) {
    // dispose old mesh
    if (this._weaponMesh) { this.mesh.remove(this._weaponMesh); this._weaponMesh = null; }
    const cfg = WEAPON_MESH_CONFIG[name] || WEAPON_MESH_CONFIG.knife;
    const mat = new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.5, metalness: 0.6 });
    let geo;
    if (cfg.geo === 'blade') geo = new THREE.BoxGeometry(0.06, 0.85, 0.18);
    else if (cfg.geo === 'pistol') geo = new THREE.BoxGeometry(0.12, 0.5, 0.18);
    else if (cfg.geo === 'club') geo = new THREE.CylinderGeometry(0.11, 0.13, 0.75, 8);
    else if (cfg.geo === 'axe') geo = new THREE.BoxGeometry(0.08, 0.95, 0.09);
    else geo = new THREE.BoxGeometry(0.11, 0.95, 0.11); // rifle barrel
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.position.set(0.55, 1.15, 0.25);
    mesh.rotation.z = -0.4;
    mesh.rotation.y = 0.18;
    mesh.scale.setScalar(cfg.scale);
    if (cfg.geo === 'axe') { // add head
      const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.05), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.7, roughness: 0.35 }));
      headMesh.position.set(0, 0.42, 0);
      mesh.add(headMesh);
    }
    if (cfg.geo === 'rifle') { // add scope + bolt
      const scope = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.4), new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.4 }));
      scope.position.set(0, 0.12, -0.1);
      mesh.add(scope);
    }
    if (cfg.geo === 'pistol') { // add grip
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.08), new THREE.MeshStandardMaterial({ color: 0x3a2818, roughness: 0.9 }));
      grip.position.set(0, -0.32, 0);
      mesh.add(grip);
    }
    this.mesh.add(mesh);
    this._weaponMesh = mesh;
  }

  // called each frame
  update(dt, input, world, game) {
    // movement
    const p = this.game.player;
    const moveInput = input.move; // { x: -1..1, z: -1..1 } (x strafe, z forward)
    const sprinting = input.sprint && this.stamina > 1 && moveInput.x !== 0 || input.sprint && this.stamina > 1 && moveInput.z !== 0;
    this.sprinting = sprinting && this.stamina > 0;

    const speed = CONFIG.player.speed * (this.sprinting ? CONFIG.player.sprintMult : 1);
    const dx = moveInput.x, dz = moveInput.z;
    let moveVec = new THREE.Vector3(dx, 0, dz);
    const len = moveVec.length();
    if (len > 0.001) moveVec.normalize();
    // convert local (x strafe, z forward) to world yaw.
    // facing = (sin(yaw), 0, cos(yaw)); screen right = (-cos(yaw), 0, sin(yaw))
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const worldX = moveVec.z * sin + moveVec.x * -cos;
    const worldZ = moveVec.z * cos + moveVec.x * sin;

    let newX = this.pos.x + worldX * speed * dt;
    let newZ = this.pos.z + worldZ * speed * dt;

    // jump
    if (input.jump && this.onGround) {
      this.verticalVel = CONFIG.player.jumpSpeed;
      this.onGround = false;
      this.game.audio?.play('jump');
    }
    this.verticalVel -= CONFIG.gravity * dt;
    this.pos.y += this.verticalVel * dt;
    const ground = terrainHeight(newX, newZ) + 1.55; // eye height above ground
    if (this.pos.y <= ground) { this.pos.y = ground; this.onGround = true; this.verticalVel = 0; }
    else this.onGround = false;

    // sprint stamina drain
    if (this.sprinting && (moveVec.lengthSq() > 0)) {
      this.stamina = Math.max(0, this.stamina - 16 * dt);
      if (this.stamina === 0) this.sprinting = false;
    } else {
      this.stamina = Math.min(this.maxStamina, this.stamina + 9 * dt);
    }

    // hunger/thirst drains
    this.hunger = Math.max(0, this.hunger - dt * 1.05);
    this.thirst = Math.max(0, this.thirst - dt * 1.35);
    // hunger/thirst -> health
    if (this.hunger <= 0) this.health -= dt * 1.6;
    if (this.thirst <= 0) this.health -= dt * 2.0;
    // regen small
    if (this.hunger > 70 && this.thirst > 70 && this.health < CONFIG.player.maxHealth) {
      this.health = Math.min(CONFIG.player.maxHealth, this.health + dt * 1.1);
    }
    this.health = clamp(this.health, 0, CONFIG.player.maxHealth);

    // world bounds
    const edge = Math.sqrt(newX * newX + newZ * newZ);
    if (edge > 104) {
      const s = 104 / edge;
      newX *= s; newZ *= s;
    }
    // collisions
    const res = world.colliders.collide(newX, newZ);
    newX = res.x; newZ = res.z;

    this.pos.x = newX; this.pos.z = newZ;

    // mesh always faces the camera/mouse yaw (movement is screen-relative)
    // sync mesh
    this.mesh.position.set(this.pos.x, this.pos.y - 1.55, this.pos.z);
    this.mesh.rotation.y = this.yaw;

    // legs animation (procedural bob)
    const speedNorm = clamp(speed / CONFIG.player.speed, 0, 1.6);
    const t = performance.now() * 0.011 * speedNorm;
    const walking = moveVec.lengthSq() > 0.001;
    for (const { mesh, dir } of this.legs) {
      mesh.rotation.x = walking ? Math.sin(t + (dir > 0 ? 0 : Math.PI)) * 0.55 : 0;
    }
    this.body.position.y = 0.95 + (walking ? Math.abs(Math.sin(t)) * 0.07 : 0);

    // stamina/decor
    this.mesh.visible = true;
  }

  // Camera update — third person orbit
  updateCamera(dt, camera, world) {
    const target = new THREE.Vector3(this.pos.x, this.pos.y - 0.15, this.pos.z);
    const dist = this.camDistance;
    const height = this.camHeight;
    const yaw = this.yaw;
    const pitch = this.pitch;
    const offX = Math.sin(yaw) * Math.cos(pitch) * -dist;
    const offY = Math.sin(pitch) * dist + height - 1.55;
    const offZ = Math.cos(yaw) * Math.cos(pitch) * -dist;
    let desired = new THREE.Vector3(target.x + offX, target.y + offY, target.z + offZ);
    // clamp above terrain
    const terrainY = terrainHeight(desired.x, desired.z) + 0.35;
    if (desired.y < terrainY) desired.y = terrainY;
    // smooth follow
    this.camPos.lerp(desired, Math.min(1, dt * 9));
    camera.position.copy(this.camPos);
    camera.lookAt(target.x, target.y + 0.4, target.z);
  }

  // damage
  takeDamage(amount) {
    this.health = Math.max(0, this.health - amount);
    this.game.onPlayerDamaged?.(amount);
    if (this.health <= 0) this.game.triggerDeath?.();
  }

  heal(amount) { this.health = Math.min(CONFIG.player.maxHealth, this.health + amount); }

  serialize() {
    return {
      x: this.pos.x, y: this.pos.y, z: this.pos.z,
      yaw: this.yaw,
      health: this.health, hunger: this.hunger, thirst: this.thirst, stamina: this.stamina,
      flashlight: this.flashlightOn,
    };
  }

  load(data) {
    if (!data) return;
    this.pos.set(data.x, data.y, data.z);
    this.yaw = data.yaw ?? this.yaw;
    this.health = clamp(data.health ?? this.health, 0, CONFIG.player.maxHealth);
    this.hunger = clamp(data.hunger ?? this.hunger, 0, CONFIG.player.maxHunger);
    this.thirst = clamp(data.thirst ?? this.thirst, 0, CONFIG.player.maxThirst);
    this.stamina = clamp(data.stamina ?? this.stamina, 0, this.maxStamina);
    this.flashlightOn = !!data.flashlight;
  }
}
