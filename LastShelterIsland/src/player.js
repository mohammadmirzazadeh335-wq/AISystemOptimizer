// ============================================================
//  LAST SHELTER — player: movement, stats, camera, combat hooks
//  Uses the procedural humanoid rig + rig animator.
// ============================================================
import * as THREE from 'three';
import { clamp, lerp } from './util.js';
import { terrainHeight } from './world.js';
import { CONFIG } from './config.js';
import { WEAPON_MESH as WEAPON_MESH_CONFIG } from './combat.js';
import { buildHumanoidRig } from './rig.js';
import { RigAnimator } from './anim.js';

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
    this.moving = false;
    this._speedNorm = 0;

    this.flashlightOn = false;
    this._flashlight = null;
    this.viewMode = 'third'; // 'third' | 'first'
    this._firstPerson = false;
    this._cameraAttachedWeapon = null;
    this._weaponName = null;

    // procedural humanoid rig
    const rig = buildHumanoidRig({
      skin: 0xc9a184, jacket: 0x3a4a3a, pants: 0x2e3c2e, boots: 0x241a12,
      accent: 0x2c3626, cap: true, hair: 0x2a1e14, face: true,
    });
    this.rig = rig;
    this.animator = new RigAnimator();
    this.mesh = rig.root;

    // backpack (visible in first-person follow cam)
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.5, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x4a3a24, roughness: 0.9 })
    );
    pack.position.set(0, 1.28, 0.34);
    pack.castShadow = true;
    this.mesh.add(pack);

    // held weapon (attached to right hand)
    this._weaponMesh = null;
    this.setWeapon('knife');

    this.mesh.position.copy(this.pos);
    this.mesh.position.y = this.pos.y - CONFIG.player.eyeHeight;
    this.scene.add(this.mesh);

    // camera rig
    this.camDistance = 5.2;
    this.camHeight = 2.4;
    this.camTargetY = CONFIG.player.eyeHeight;
    this.camPos = new THREE.Vector3();
  }

  setWeapon(name) {
    this._weaponName = name;
    // dispose old mesh
    if (this._weaponMesh && this._weaponMesh.parent) this._weaponMesh.parent.remove(this._weaponMesh);
    this._weaponMesh = null;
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
    mesh.position.set(0, -0.12, 0.1);
    mesh.rotation.x = -0.5;
    mesh.rotation.y = 0.35;
    mesh.scale.setScalar(cfg.scale);
    if (cfg.geo === 'axe') { // add head
      const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.05), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.7, roughness: 0.35 }));
      headMesh.position.set(0, 0.42, 0);
      mesh.add(headMesh);
    }
    if (cfg.geo === 'rifle') { // scope + stock
      const scope = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.42), new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.4 }));
      scope.position.set(0, 0.12, -0.06);
      mesh.add(scope);
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.34), new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.9 }));
      stock.position.set(0, -0.2, 0.24);
      mesh.add(stock);
    }
    if (cfg.geo === 'pistol') { // add grip
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.08), new THREE.MeshStandardMaterial({ color: 0x3a2818, roughness: 0.9 }));
      grip.position.set(0, -0.3, 0.1);
      mesh.add(grip);
    }
    if (cfg.geo === 'club') {
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshStandardMaterial({ color: 0x9a6a3a, roughness: 0.85 }));
      knob.position.set(0, 0.36, 0);
      mesh.add(knob);
    }
    // attach — third person: right hand of the rig; first person: camera view
    if (this._firstPerson) {
      const cam = this.game?.camera;
      if (cam) {
        // clean up any stray holder
        this._cameraAttachedWeapon = mesh;
        cam.add(mesh);
        mesh.position.set(0.26, -0.2, -0.5);
        mesh.rotation.set(-Math.PI / 2 + 0.14, 0.15, 0.06);
        mesh.scale.setScalar(cfg.scale * 0.85);
      } else {
        this.rig.joints.weaponHolder.add(mesh);
        mesh.position.set(0, -0.12, 0.1);
        mesh.rotation.x = -0.5;
        mesh.rotation.y = 0.35;
        mesh.scale.setScalar(cfg.scale);
      }
    } else {
      this.rig.joints.weaponHolder.add(mesh);
      mesh.position.set(0, -0.12, 0.1);
      mesh.rotation.x = -0.5;
      mesh.rotation.y = 0.35;
      mesh.scale.setScalar(cfg.scale);
    }
    this._weaponMesh = mesh;
  }

  // trigger attack animation (called from combat)
  attackAnim() { this.animator.triggerAttack(); }
  hitAnim() { this.animator.triggerHit(); }
  interactAnim() { this.animator.triggerInteract(); }
  deathAnim() { this.animator.triggerDeath(); }

  isMoving() { return this.moving; }

  // called each frame
  update(dt, input, world, game) {
    const moveInput = input.move; // { x: -1..1, z: -1..1 } (x strafe, z forward)
    const sprinting = input.sprint && this.stamina > 1 && (moveInput.x !== 0 || moveInput.z !== 0);
    this.sprinting = sprinting && this.stamina > 0;

    const speed = CONFIG.player.speed * (this.sprinting ? CONFIG.player.sprintMult : 1);
    const dx = moveInput.x, dz = moveInput.z;
    let moveVec = new THREE.Vector3(dx, 0, dz);
    const len = moveVec.length();
    if (len > 0.001) moveVec.normalize();
    // convert local to world yaw.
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
    const ground = terrainHeight(newX, newZ) + CONFIG.player.eyeHeight; // eye height above ground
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
    if (this.hunger <= 0) this.health -= dt * 1.6;
    if (this.thirst <= 0) this.health -= dt * 2.0;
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

    // sync mesh (feet at ground)
    this.mesh.position.set(this.pos.x, this.pos.y - CONFIG.player.eyeHeight, this.pos.z);
    this.mesh.rotation.y = this.yaw;

    // animation
    const speedNorm = len > 0.001 ? clamp(speed / CONFIG.player.speed, 0, 1.7) : 0;
    this._speedNorm = speedNorm;
    this.moving = len > 0.001;

    if (this.sprinting && speedNorm > 1.3) this.animator.setState('sprint');
    else if (speedNorm > 1.05) this.animator.setState('run');
    else if (this.moving) this.animator.setState('walk');
    else this.animator.setState('idle');

    this.animator.update(dt, this.rig, {
      moving: this.moving,
      jumping: !this.onGround,
      sprinting: this.sprinting,
      speedNorm,
    });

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
    const offY = Math.sin(pitch) * dist + height - CONFIG.player.eyeHeight;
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

  // setter: first/third person view mode (syncs mesh visibility + weapon)
  setViewMode(mode) {
    const m = mode === 'first' ? 'first' : 'third';
    const changed = m !== this.viewMode;
    this.viewMode = m;
    // weapon currently parented to rig; re-parent to camera in first person
    this._firstPerson = m === 'first';
    this._syncWeaponView();
    this.mesh.visible = m !== 'first';
    return m;
  }

  get isFirstPerson() { return this.viewMode === 'first'; }

  // re-parent the held weapon mesh to match the active view mode
  _syncWeaponView() {
    if (!this._weaponMesh) return;
    const mesh = this._weaponMesh;
    // detach from wherever it currently lives
    if (mesh.parent) mesh.parent.remove(mesh);
    const cfg = WEAPON_MESH_CONFIG[this._weaponName || 'knife'] || WEAPON_MESH_CONFIG.knife;
    if (this._firstPerson) {
      const cam = this.game?.camera;
      if (cam) {
        this._cameraAttachedWeapon = mesh;
        cam.add(mesh);
        mesh.position.set(0.26, -0.2, -0.5);
        mesh.rotation.set(-Math.PI / 2 + 0.14, 0.15, 0.06);
        mesh.scale.setScalar(cfg.scale * 0.85);
        return;
      }
    }
    // third person: rig right hand
    this._cameraAttachedWeapon = null;
    this.rig.joints.weaponHolder.add(mesh);
    mesh.position.set(0, -0.12, 0.1);
    mesh.rotation.x = -0.5;
    mesh.rotation.y = 0.35;
    mesh.scale.setScalar(cfg.scale);
  }

  // first-person camera — eye-level, look along yaw/pitch
  updateCameraFirstPerson(dt, camera, world) {
    // pos.y = eye height above ground (already set by update())
    const px = this.pos.x, pz = this.pos.z, py = this.pos.y;
    camera.position.set(px, py + 0.04, pz);
    const pitch = this.pitch; // positive = looking down
    const cp = Math.cos(pitch);
    const dir = new THREE.Vector3(
      Math.sin(this.yaw) * cp,
      -Math.sin(pitch),
      Math.cos(this.yaw) * cp
    );
    camera.lookAt(camera.position.x + dir.x, camera.position.y + dir.y, camera.position.z + dir.z);
  }

  // damage
  takeDamage(amount) {
    this.health = Math.max(0, this.health - amount);
    this.game.onPlayerDamaged?.(amount);
    if (this.health <= 0) this.game.triggerDeath?.();
    this.hitAnim();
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
