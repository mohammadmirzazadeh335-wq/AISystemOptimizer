// ============================================================
//  LAST SHELTER: ISLAND — main bootstrap & game loop
// ============================================================
import * as THREE from 'three';
import { CONFIG, ZONES, RESEARCH_LEVELS } from './config.js';
import { ITEMS } from './items.js';
import { Inventory } from './items.js';
import { QuestSystem, currentChapter } from './quests.js';
import { Story } from './story.js';
import { Weather } from './weather.js';
import { Effects } from './effects.js';
import { FootprintTrail } from './trails.js';
import { readSave, writeSave, hasSave as hasSaveFile, appSavePath } from './persist.js';
import { Visibility } from './visibility.js';
import { World, terrainHeight } from './world.js';
import { Player } from './player.js';
import { ZombieManager, Zombie } from './zombies.js';
import { CompanionManager } from './companions.js';
import { Shelter } from './shelter.js';
import { Van } from './vehicle.js';
import { Tank } from './tank.js';
import { Combat } from './combat.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { audio } from './audio.js';
import { clamp, dist2, lerp, smoothstep } from './util.js';

function exitPointerLock() { try { if (typeof document !== 'undefined' && document.exitPointerLock) document.exitPointerLock(); } catch (e) {} }

export class Game {
  constructor(container, uiRoot, overrides = {}) {
    this.container = container;
    this.ui = uiRoot;
    this._rendererOverride = overrides.renderer;
    this.input = new Input();
    this.audio = audio;
    this.audio.init();
    this.audio.ambient(0.05);

    // renderer
    this.renderer = this._rendererOverride || new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.container.appendChild(this.renderer.domElement);

    // scene & camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9aaab2);
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 500);
    this.camera.position.set(0, 40, 60);
    this.camera.lookAt(0, 0, 0);
    this.scene.add(this.camera); // camera-attached objects (first-person weapon) render
    // --- persisted view/mouse/flashlight settings (safe-load) ---
    this.sensitivity = 0.9;
    this.invertY = false;
    this.viewMode = 'third';
    this.flashlightRange = 30;
    this.flashlightIntensity = 55;
    try { this.sensitivity = clamp(parseFloat(localStorage.getItem('ls_sensitivity')) || 0.9, 0.2, 2.0); } catch (e) {}
    try { this.invertY = localStorage.getItem('ls_invert_y') === '1'; } catch (e) {}
    try { this.viewMode = localStorage.getItem('ls_view_mode') === 'first' ? 'first' : 'third'; } catch (e) {}
    try { this.flashlightRange = clamp(parseFloat(localStorage.getItem('ls_flash_range')) || 30, 8, 55); } catch (e) {}
    try { this.flashlightIntensity = clamp(parseFloat(localStorage.getItem('ls_flash_intensity')) || 55, 5, 160); } catch (e) {}
    try { this.quality = ['low', 'medium', 'high'].includes(localStorage.getItem('ls_quality')) ? localStorage.getItem('ls_quality') : 'high'; } catch (e) { this.quality = 'high'; }
    this._chasePitch = 0;

    // systems
    this.world = new World(this.scene, this.renderer);
    this.visibility = new Visibility(this);
    this.inventory = new Inventory(CONFIG.inventory.size);
    this.quests = new QuestSystem(this);
    this.research = { level: 0, notes: 0 };
    this.shelter = new Shelter(this);
    this.shelterZonePos = { x: ZONES[0].cx, z: ZONES[0].cz };
    this.siegeState = { active: false };
    // player at shelter
    this.player = new Player(this.scene, this);
    this.player.pos.set(0, terrainHeight(0, 0) + CONFIG.player.eyeHeight, 0);
    // apply the persisted view mode immediately (before any frame)
    if (this.viewMode === 'first') this.player.setViewMode('first');
    this.player.mesh.visible = this.viewMode !== 'first';
    this.companions = new CompanionManager(this.scene, this);
    this.zombies = new ZombieManager(this.scene, this, ZombieManager.generateSpawns(ZONES));
    // van in garage + pickup truck at the industrial yard
    this.van = new Van(this.scene, -13, -7, { kind: 'van', color: 0x6a7076, accel: 18, topSpeed: 20 });
    this.pickup = new Van(this.scene, 44, -14, { kind: 'pickup', color: 0x8a6a4a, accel: 26, topSpeed: 26, wheelRadius: 0.5, bodyW: 2.1, bodyD: 4.6 });
    this.tank = new Tank(this.scene, 32, 46, { color: 0x3a4038, accel: 10, topSpeed: 11, yaw: Math.PI });
    this.weaponMesh = null;
    this.combat = new Combat(this);
    this.weather = new Weather(this);
    this.effects = new Effects(this);
    this.playerTrail = new FootprintTrail(this.scene, 150);
    this._trailDist = 0;
    this._aiming = false;
    this._expectingUnlock = false;
    this._trailSide = 1;
    this._zombieMoanT = 0;
    this._engineMoanT = 0;
    this._genHumT = 0;
    this.story = new Story(this);

    // apply persisted quality preset after systems exist
    this.setQuality?.(this.quality || 'high');

    // UI
    this.ui = new UI(this, document.getElementById('ui-root'));

    // intro cinematic state
    this.intro = true;
    this.introT = 0;
    this.introPhase = 'camera'; // camera -> dialogue -> menu
    this.introDialogue = [
      { text: 'Raven Island. The last place that feels like home.', duration: 2.6 },
      { text: 'Something got into the water.', duration: 2.2 },
      { text: 'Dane and Mara are with us. Survival depends on us.', duration: 3.0 },
      { text: 'We have to fix this place. Together.', duration: 2.8 },
    ];
    this.introDialogueIdx = 0;
    this.introDialogueT = 0;

    // game state
    this.state = 'menu'; // menu | playing | paused | ended
    this.paused = false;
    this.died = false;
    this.won = false;
    this.cinemaActive = false;
    this._debugPanel = null;
    this._debugVisible = false;
    this._fpsAvg = 60;
    this._fpsInstant = 60;
    this._fpsCounter = 0;
    this._fpsTime = 0;
    this._visibleCount = 0;
    this._visibleT = 0;
    this._lastSaveAt = null;
    this.cinema = null;
    this._fadeEl = null;
    this.time = 0;
    this.pendingLoot = null;
    this.saveSlot = 0;
    this.toastQueue = [];
    this.audio.init();

    this._initUI();
    this._resizeHandler();
    window.addEventListener('resize', this._resizeHandler);
    this._startLoop();
    this._introStart();
  }

  // ---------- boot ----------
  _resizeHandler = () => {
    if (!this.renderer) return;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.ui?.resizeMinimap?.();
  };

  _introStart() {
    this.intro = true;
    this.introPhase = 'camera';
    this.introT = 0;
    this.introDialogueIdx = 0;
    this.introDialogueT = 0;
    this.state = 'intro';
    // camera flies from high above to player
    this.camera.position.set(0, 55, 90);
    this.camera.lookAt(0, 0, 0);
    this.ui?.showIntroOverlay?.('LAST SHELTER: ISLAND');
    this.audio.ambient(0.05);
  }

  _startLoop() {
    this._lastT = performance.now();
    const tick = (now) => {
      try {
        const dt = Math.min(0.05, (now - this._lastT) / 1000);
        this._lastT = now;
        this.update(dt);
        this.render();
      } catch (err) {
        this._lastT = now;
        _showRuntimeError(err);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  _initUI() {
    const canvas = this.renderer.domElement;
    document.addEventListener('click', () => { this.audio.resume?.(); });
    canvas.addEventListener('click', () => {
      if (this.state === 'intro') { this._skipIntro(); return; }
      if (this.state !== 'playing' || this.paused || this._driveTarget?.driving || this.ui?.currentPanel) return;
      canvas.requestPointerLock?.();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // --- V3.4 rendering diagnostics ---
    // WebGL context loss / restore
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this._webglContextLost = true; }, { passive: false });
    canvas.addEventListener('webglcontextrestored', () => { this._webglContextLost = false; });
    // capture JS errors (last N) for the F3 panel
    window.addEventListener('error', (e) => {
      this._lastJsError = (e.error?.message || e.message || String(e.error || e)).slice(0, 200);
    });
    window.addEventListener('unhandledrejection', (e) => {
      this._lastJsError = (e.reason?.message || String(e.reason)).slice(0, 200);
    });
    // T toggles the isolated render test (works in any state)
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'KeyT') { this._toggleRenderTest(); return; }
      // while in diagnostic mode: R toggles the main game scene in the fixed view
      if (this._renderTest && e.code === 'KeyR') {
        this._diagnosticGameScene = !this._diagnosticGameScene;
        this.showToast?.('Render Test — game scene: ' + (this._diagnosticGameScene ? 'ON (full game, fixed camera)' : 'OFF (isolated test scene)'), 'warn');
      }
    });
    // Esc / browser exit → release mouse and pause (user spec: Esc = pause/release)
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      this.input.pointerLocked = locked;
      if (!locked && !this._expectingUnlock &&
          this.state === 'playing' && !this.paused &&
          !(this._driveTarget?.driving) && !this.ui?.currentPanel && !this.cinemaActive) {
        this.togglePause();
      }
    });
    // any key during intro skips it (→ straight to main menu)
    window.addEventListener('keydown', () => {
      if (this.state === 'intro') this._skipIntro();
    });
    // Menu/pause toggles run directly in the gesture — pointer lock re-acquire is
    // only allowed inside a user-activation handler, not inside a rAF tick.
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (this.state !== 'playing' || this.cinemaActive) return;
      const c = e.code;
      const ui = this.ui;
      if (c === 'KeyI') { ui.togglePanel('inventory'); e.preventDefault?.(); }
      else if (c === 'KeyM') { ui.togglePanel('map'); e.preventDefault?.(); }
      else if (c === 'KeyQ') { ui.togglePanel('quests'); e.preventDefault?.(); }
      else if (c === 'KeyC') { ui.togglePanel('crafting'); e.preventDefault?.(); }
      else if (c === 'KeyP') { this.togglePause(); e.preventDefault?.(); }
      else if (c === 'Escape' && !document.pointerLockElement) {
        if (ui?.currentPanel) ui.closePanel(ui.currentPanel);
        else this.togglePause();
        e.preventDefault?.();
      }
    }, true);
  }

  _skipIntro() {
    if (this.state !== 'intro') return;
    this.introPhase = 'done';
    this.ui?.hideIntro?.();
    this._showMainMenu();
  }

  // pointer lock sync — re-lock after panels / pauses close
  _maybeRelock() {
    if (this.state !== 'playing' || this.paused || this._driveTarget?.driving || this.ui?.currentPanel || this.cinemaActive) return;
    if (this._expectingUnlock || this._noRelock) return;
    const canvas = this.renderer.domElement;
    if (document.pointerLockElement !== canvas) {
      try { canvas.requestPointerLock?.(); } catch (e) {}
    }
  }

  // programmatic lock-release (panels/pause) must not trigger the Esc handler
  _releaseLock() {
    this._expectingUnlock = true;
    exitPointerLock();
    setTimeout(() => { this._expectingUnlock = false; }, 120);
  }

  plantGarden() {
    // consume 2 seeds
    if (this.shelter.garden) return { ok: false, reason: 'Already planted' };
    if (this.inventory.count('seed') < 2) return { ok: false, reason: 'Need 2 seeds' };
    this.inventory.remove('seed', 2);
    this.shelter.plantGarden();
    this.quests.track('garden', 'garden', 1);
    return { ok: true };
  }

  setQuality(q) {
    const preset = CONFIG.quality[q] || CONFIG.quality.medium;
    this.quality = q;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatio));
    this.renderer.shadowMap.enabled = preset.shadows;
    this.renderer.shadowMap.type = preset.shadows ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
    if (this.weather && this.weather.sun) {
      this.weather.sun.castShadow = preset.shadows;
      if (preset.shadowMapSize) {
        this.weather.sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
        this.weather.sun.shadow.needsUpdate = true;
      }
    }
    if (this.effects) this.effects.setQuality(preset.effects);
    this.camera.updateProjectionMatrix();
  }

  friend() { /* helper */ }

  // ---------- core update ----------
  update(dt) {
    this.time += dt;
    // diagnostic / isolated render test — freeze gameplay, keep the panel live
    if (this._renderTest) {
      this._updateDiagnosticCamera();
      if (this.input.toggleDebug) this._toggleDebug();
      this._updateDebug(dt);
      this.ui?.updateHUD?.(this);
      this.input.endFrame();
      return;
    }
    // escape cinematic — frozen world behind overlay
    if (this.cinemaActive) {
      this._updateCinema(dt);
      this.input.endFrame();
      return;
    }
    // input-based movement
    if (this.state === 'playing' && !this.paused) {
      this.input.sprint = this.input.key('ShiftLeft') || this.input.key('ShiftRight');
      this.input.move = { x: this.input.horizontalInput(), z: this.input.verticalInput() };
      this.input.vertical = this.input.verticalInput();
      this.input.horizontal = this.input.horizontalInput();
      this.input.jump = this.input.key('Space') && !this.input._spaceHeld;
      this.input._spaceHeld = this.input.key('Space');
      this.input.interact = this.input.interact; // edge trigger already set
      // aim state (held right mouse button)
      this._aiming = !!this.input.aim && !(this._driveTarget?.driving);

      // mouse look — correct Y axis: mouse up → camera looks up, mouse down → looks down
      if (document.pointerLockElement) {
        const sens = (this.sensitivity ?? 0.9) * (this._aiming ? 0.45 : 1);
        const invertMul = this.invertY ? -1 : 1; // Settings: Invert Y
        if (this._driveTarget?.driving) {
          // driving: mouse dy raises/lowers the chase camera (same semantics)
          this._chasePitch = clamp(this._chasePitch + this.input.mouse.dy * 0.0022 * sens * invertMul, -0.75, 0.9);
        } else {
          this.player.yaw -= this.input.mouse.dx * 0.0022 * sens;
          this.player.pitch = clamp(this.player.pitch + this.input.mouse.dy * 0.0016 * sens * invertMul, -0.9, 0.95);
        }
      }

      // aim: narrow the FOV while holding RMB
      if (!(this._driveTarget?.driving)) {
        this.ui?.el_crosshair?.classList.toggle('aim', this._aiming);
        const targetFov = this._aiming ? 46 : 68;
        if (Math.abs(this.camera.fov - targetFov) > 0.1) {
          this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 10);
          this.camera.updateProjectionMatrix();
        }
      }

      // handle interactions
      if (this.input.toggleVehicle) this.ui.togglePanel('vehicle');
      if (this.input.toggleView) this._toggleViewMode();
      if (this.input.toggleFlashlight) {
        if (this.activeVehicle.driving) this.activeVehicle.toggleLights?.();
        else this.toggleFlashlight();
      }
      if (this.input.reload) this._reload();
      if (this.input.interact) this._interact();
      if (this.input.toggleDrive) this.toggleDrive();
      if (!(this._driveTarget?.driving)) {
        if (this.mouseTriggerAttack()) this.combat.attack();
      }
      // world updates
      const driveTarget = this._driveTarget || this.van;
      if (driveTarget.driving) {
        this.player.mesh.visible = false;
        for (const c of this.companions.companions) { if (c.mesh) c.mesh.visible = false; }
        driveTarget.update(dt, this);
        // chase camera: behind + above vehicle, smoothed
        const behind = new THREE.Vector3(0, 0, 1);
        const yaw = driveTarget.yaw;
        const camDist = this._chaseDist ?? 8.5;
        const camH = (this._chaseH ?? 4.6) + Math.sin(this._chasePitch ?? 0) * 5.5;
        const desired = new THREE.Vector3(
          driveTarget.x - Math.sin(yaw) * camDist,
          terrainHeight(driveTarget.x, driveTarget.z) + camH,
          driveTarget.z - Math.cos(yaw) * camDist
        );
        // clamp above terrain
        const minY = terrainHeight(desired.x, desired.z) + 1.6;
        if (desired.y < minY) desired.y = minY;
        if (!this._chasePos) this._chasePos = desired.clone();
        this._chasePos.lerp(desired, Math.min(1, dt * 5.5));
        this.camera.position.copy(this._chasePos);
        this.camera.lookAt(driveTarget.x, terrainHeight(driveTarget.x, driveTarget.z) + 1.6, driveTarget.z);
      } else {
        this.player.mesh.visible = this.viewMode !== 'first';
        for (const c of this.companions.companions) { if (c.mesh) c.mesh.visible = true; }
        this.player.update(dt, this.input, this.world, this);
        if (this.viewMode === 'first') {
          this.player.mesh.visible = false;
          this.player.updateCameraFirstPerson(dt, this.camera, this.world);
        } else {
          this.player.updateCamera(dt, this.camera, this.world);
        }
        this.companions.update(dt);
      }
      this.zombies.update(dt);
      this.combat.update(dt, this);
      this.weather.apply(dt, this.activeVehicle.driving ? this.activeVehicle : this.player);

      // flashlight follows camera
      this._updateFlashlight();

      // plane propeller + beacon (visual life at Raven Field)
      if (this.world._planeProp) {
        const prepared = this.story?.plane?.prepared;
        this.world._planeProp.rotation.x += dt * (prepared ? 30 : 9);
      }
      if (this.world._planeBeacon) {
        this.world._planeBeacon.intensity = Math.sin(performance.now() * 0.006) > 0.2 ? 5 : 0;
      }

      // world animation (water, etc.)
      this.world.update(dt);

      // environment effects (rain streaks, dust, clouds, stars)
      this.effects?.update(dt, this.isNight(), !this.isNight());

      // audio listener follows player / vehicle
      const listenerTarget = this._driveTarget?.driving ? this.activeVehicle : this.player.pos;
      const listenerYaw = this._driveTarget?.driving ? this.activeVehicle.yaw : this.player.yaw;
      this.audio.setListener(listenerTarget.x, listenerTarget.z, listenerYaw);

      // footsteps + footprints (walking only) — cadence ~0.55m of travel
      if (!this._driveTarget?.driving && this.player.moving && this.player.onGround && !this.paused) {
        const stepDist = this.player.sprinting ? 0.78 : 0.55;
        this._trailDist += this.player._speedNorm * CONFIG.player.speed * (this.player.sprinting ? 1.35 : 1) * dt;
        if (this._trailDist >= stepDist) {
          this._trailDist = 0;
    this._aiming = false;
    this._expectingUnlock = false;
          const sprint = this.player.sprinting;
          if (this.audio.footstepReady()) {
            this.audio.footstep(0, sprint ? 0.34 : 0.24);
          }
          this._trailSide *= -1;
          const yaw = this.player.yaw;
          const off = 0.24;
          const px = this.player.pos.x + Math.cos(yaw) * off * this._trailSide;
          const pz = this.player.pos.z - Math.sin(yaw) * off * this._trailSide;
          this.playerTrail.add(px, pz, yaw + (this._trailSide < 0 ? 0.12 : -0.12), { opacity: 0.36, scale: sprint ? 1.15 : 0.95 });
        }
      }

      // zombie moan — nearest living zombie within range
      this._zombieMoanT -= dt;
      if (this._zombieMoanT <= 0) {
        this._zombieMoanT = 2.2 + Math.random() * 2.6;
        const znear = this.zombies.zombies.filter(z => !z.dead)
          .map(z => ({ z, d: Math.hypot(z.x - listenerTarget.x, z.z - listenerTarget.z) }))
          .filter(e => e.d < 22)
          .sort((a, b) => a.d - b.d)[0];
        if (znear) {
          const pan = this.audio.panFor(znear.z.x, znear.z.z);
          const vol = 0.14 * (1 - znear.d / 22) + 0.04;
          this.audio.zombieMoan(pan, vol);
        }
      }

      // ambient layers — wind/rain/port/generator/engine
      const rainNow = this.weather.isRaining ? 1 : 0;
      const beach = ZONES.find(z => z.id === 'beach');
      const nearBeach = beach ? Math.hypot(listenerTarget.x - beach.cx, listenerTarget.z - beach.cz) < beach.r + 26 : false;
      const nearShelter = Math.hypot(listenerTarget.x - 0, listenerTarget.z - 12) < 26;
      this.audio.setAmbience({
        wind: 0.35 + rainNow * 0.45 + (this.isNight() ? 0.1 : 0),
        rain: rainNow,
        port: nearBeach ? 0.85 : 0,
        generator: (this.shelter && this.shelter.stage('generator') >= 2 && nearShelter) ? 0.55 : 0,
        engine: this._driveTarget?.driving ? 0.8 : 0,
      });

      // tire marks while driving
      if (this._driveTarget?.driving) {
        this._trailDist += dt;
        const v = this._driveTarget;
        if (this._trailDist > 0.26 && Math.abs(v.speed) > 0.7) {
          this._trailDist = 0;
    this._aiming = false;
    this._expectingUnlock = false;
          this.playerTrail.add(v.x, v.z, v.yaw, { color: 0x0a0a08, opacity: 0.3, scale: v === this.tank ? 2.0 : 1.35 });
        }
      }

      // footprint fade
      this.playerTrail.update(dt);
      this.audio.updateAmbient(dt);

      // interiors: door animation + collider management
      this._updateInteriors(dt);

      // shelter repairs: water fill, generator blink, lights
      this.shelter?.update(dt);
      this.shelter?.setNightLights(this.isNight());

      // quest auto-sync
      this.quests.syncFromGame();

      // night siege lifecycle
      const wasSieged = this.siegeState.active;
      this.siegeState.active = this.isNight();
      if (this.siegeState.active && !wasSieged) {
        this.showToast('⚠ NIGHT SIEGE — the dead are coming for the shelter!', 'warn');
        this.audio?.play('roar');
        this.story?.onNightSiege(true);
      } else if (!this.siegeState.active && wasSieged) {
        this.showToast('Dawn breaks — the siege lifts', 'success');
        this.story?.onDawn(false);
      }

      // story: zone discovery, plane steps, chapter progression
      this.story?.update(dt);
      this.story?.updatePlane(dt);
      this.ui?.update?.(dt);
      this.ui?.updateBanner?.(dt);
      this._syncStoryChapter();

      // airport arrival → plane reach step (NOT a win — the plane decides)
      if (driveTarget && driveTarget.driving && this.story?.plane && !this.story.plane.activated && !this.story.plane.reached) {
        const ap = ZONES.find(z => z.id === 'airport');
        if (ap && dist2(driveTarget.x, driveTarget.z, ap.cx, ap.cz) < ap.r * 0.6 && this.story.plane.prepared) {
          this.story.setPlaneReached();
          this.quests.setProgress('airport', 'reach', 1);
        }
      }

      // autosave every 20s
      this._saveT = (this._saveT || 0) + dt;
      if (this._saveT > 20) { this._saveT = 0; this.save('slot0'); }
    } else if (this.state === 'intro') {
      this._introUpdate(dt);
    }

    // clear aim visuals when not actively aiming
    if (!this._aiming && this.ui?.el_crosshair?.classList.contains('aim')) this.ui.el_crosshair.classList.remove('aim');

    // HUD refresh
    this.ui?.updateHUD?.(this);
    // interaction prompt (only when playing and no panel/pause)
    if (this.ui?.setInteractPrompt) {
      const show = this.state === 'playing' && !this.paused && !(this._driveTarget?.driving) && !this.ui?.currentPanel && !this.cinemaActive;
      this.ui.setInteractPrompt(show ? this._nearestInteract() : null);
    }

    // debug panel toggle + refresh (works in any state)
    if (this.input.toggleDebug) this._toggleDebug();
    this._updateDebug(dt);

    // clear edge triggers
    this.input.endFrame();
  }

  mouseTriggerAttack() {
    // left mouse held triggers attack (edge)
    if (this.input.mouse.down) {
      this.input.mouse.down = false; // consume
      return true;
    }
    return false;
  }

  _introUpdate(dt) {
    this.introT += dt;
    if (this.introPhase === 'camera') {
      // fly camera down to player
      const t = clamp(this.introT / 6.0, 0, 1);
      const eased = smoothstep(0, 1, t);
      // fly camera down to just above the player (keep well above terrain)
      const target = new THREE.Vector3(
        lerp(0, this.player.pos.x, eased),
        lerp(55, this.player.pos.y + 3.4, eased),
        lerp(90, this.player.pos.z + 15, eased)
      );
      this.camera.position.copy(target);
      this.camera.lookAt(this.player.pos.x, this.player.pos.y + 0.4, this.player.pos.z);
      if (t >= 1) {
        this.introPhase = 'dialogue';
        this.introT = 0;
        this.ui?.showIntroDialogue?.(0, this.introDialogue[0].text);
      }
    } else if (this.introPhase === 'dialogue') {
      this.introDialogueT += dt;
      const idx = this.introDialogueIdx;
      if (this.introDialogueT > this.introDialogue[idx].duration) {
        if (idx < this.introDialogue.length - 1) {
          this.introDialogueIdx++;
          this.introDialogueT = 0;
          this.ui?.showIntroDialogue?.(this.introDialogueIdx, this.introDialogue[this.introDialogueIdx].text);
        } else {
          this.introPhase = 'done';
          this.ui?.hideIntro?.();
          this._showMainMenu();
        }
      }
      // allow skip with any key
      if (this.input.attack || this.input.interact || this.input.togglePause) {
        this.ui?.hideIntro?.();
        this._showMainMenu();
      }
      this.input.endFrame();
    }
  }

  render() {
    if (this._renderTest) {
      this._ensureRenderTest();
      this._updateDiagnosticCamera();
      if (this._diagnosticGameScene) {
        // stage: re-enable the real game scene inside this same fixed view
        this.renderer.render(this.scene, this.camera);
      } else {
        // stage: isolated test scene — known camera, known objects
        this._renderTestCube.rotation.y += 0.02;
        this._renderTestCube.rotation.x += 0.01;
        this.renderer.render(this._renderTestScene, this.camera);
      }
      this._webglErrorT = (this._webglErrorT || 0) + 1;
      if (this._webglErrorT % 30 === 0) this._captureWebglError();
      return;
    }
    this.renderer.render(this.scene, this.camera);
    // occasional WebGL error capture (cheap; used by the F3 panel)
    this._webglErrorT = (this._webglErrorT || 0) + 1;
    if (this._webglErrorT % 60 === 0) this._captureWebglError();
  }

  _captureWebglError() {
    try {
      const gl = this.renderer?.getContext?.();
      if (!gl) { this._lastWebglError = 'no GL context'; return; }
      const err = gl.getError();
      if (err === 0) { this._lastWebglError = null; return; }
      const names = ['INVALID_ENUM','INVALID_VALUE','INVALID_OPERATION','STACK_OVERFLOW','STACK_UNDERFLOW','OUT_OF_MEMORY'];
      this._lastWebglError = names[err - 1280] || ('error ' + err);
    } catch (e) {
      this._lastWebglError = 'getError threw: ' + (e?.message || e);
    }
  }

  _ensureRenderTest() {
    if (this._renderTestScene) return this._renderTestScene;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x8fd0e8); // unmistakable light sky blue
    // green ground plane
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ color: 0x3a7a3a })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    // large colored cube directly in front of the fixed diagnostic camera
    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 3.4, 3.4),
      new THREE.MeshStandardMaterial({ color: 0xd84a2f, emissive: 0x2a0a04 })
    );
    cube.position.set(0, 1.8, 0);
    cube.castShadow = true;
    // white directional light
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(6, 10, 7);
    sun.castShadow = true;
    // ambient so even unlit sides are visible
    const amb = new THREE.AmbientLight(0xffffff, 0.55);
    scene.add(ground, cube, sun, amb);
    this._renderTestScene = scene;
    this._renderTestCube = cube;
    return scene;
  }

  _toggleRenderTest() {
    this._renderTest = !this._renderTest;
    if (this._renderTest) {
      // save the game camera so we can restore it exactly on exit
      this._savedCameraState = {
        position: this.camera.position.clone(),
        quaternion: this.camera.quaternion.clone(),
        fov: this.camera.fov,
        near: this.camera.near,
        far: this.camera.far,
        aspect: this.camera.aspect,
      };
      this._diagnosticGameScene = false; // start from the isolated test scene
      this._ensureRenderTest();
      this._updateDiagnosticCamera();
    } else {
      this._restoreDiagnosticCamera();
      this._diagnosticGameScene = false;
    }
    this.showToast?.('Render Test: ' + (this._renderTest ? 'ON — known test scene (R = game scene)' : 'OFF — game'), this._renderTest ? 'warn' : 'success');
  }

  _updateDiagnosticCamera() {
    // fixed, fully-known diagnostic view.
    // T (isolated test scene): close-up known cube in an empty sky-blue scene.
    // R (full game scene): a high over-island pose — always above all terrain,
    // buildings, city and props, so it cannot be under ground or behind geometry.
    if (this._diagnosticGameScene) {
      this.camera.position.set(0, 100, 105);
      this.camera.lookAt(0, 0, -4);
    } else {
      this.camera.position.set(0, 8.5, 16);
      this.camera.lookAt(0, 2.0, 0);
    }
  }

  _restoreDiagnosticCamera() {
    const saved = this._savedCameraState;
    if (!saved) return;
    this.camera.position.copy(saved.position);
    this.camera.quaternion.copy(saved.quaternion);
    this.camera.fov = saved.fov;
    this.camera.near = saved.near;
    this.camera.far = saved.far;
    this.camera.aspect = saved.aspect;
    this.camera.updateProjectionMatrix();
    this._savedCameraState = null;
  }

  // ---------- debug panel (F3) ----------
  _ensureDebugPanel() {
    if (this._debugPanel) return this._debugPanel;
    const el = document.createElement('div');
    el.id = 'debug-panel';
    el.className = 'hidden';
    el.innerHTML = `
      <div class="dbg-title"><span>⚙ DEBUG</span><small>F3 hide · T = Render Test</small></div>
      <div class="dbg-grid">
        <div class="dbg-row"><span>WebGL</span><b id="dbg-webgl">—</b></div>
        <div class="dbg-row"><span>Renderer</span><b id="dbg-renderer">—</b></div>
        <div class="dbg-row"><span>Canvas</span><b id="dbg-canvas">—</b></div>
        <div class="dbg-row"><span>Scene / Visible</span><b id="dbg-objects">—</b></div>
        <div class="dbg-row"><span>Camera pos</span><b id="dbg-campos">—</b></div>
        <div class="dbg-row"><span>Camera rot</span><b id="dbg-camrot">—</b></div>
        <div class="dbg-row"><span>FPS (now)</span><b id="dbg-fps">—</b></div>
        <div class="dbg-row"><span>FPS (avg)</span><b id="dbg-avg">—</b></div>
        <div class="dbg-row"><span>Draw calls</span><b id="dbg-calls">—</b></div>
        <div class="dbg-row"><span>Triangles</span><b id="dbg-tris">—</b></div>
        <div class="dbg-row"><span>Zombies</span><b id="dbg-zomb">—</b></div>
        <div class="dbg-row"><span>Quality</span><b id="dbg-quality">—</b></div>
        <div class="dbg-row"><span>Time of day</span><b id="dbg-time">—</b></div>
        <div class="dbg-row"><span>Weather</span><b id="dbg-weather">—</b></div>
        <div class="dbg-row"><span>Player</span><b id="dbg-pos">—</b></div>
        <div class="dbg-row"><span>State</span><b id="dbg-state">—</b></div>
        <div class="dbg-row dbg-warn"><span>Last JS error</span><b id="dbg-jserr">—</b></div>
        <div class="dbg-row dbg-warn"><span>Last WebGL error</span><b id="dbg-webglerr">—</b></div>
      </div>
      <div class="dbg-foot" id="dbg-rt">Render Test: OFF · Last save: <span id="dbg-last-save">—</span></div>
    `;
    document.body.appendChild(el);
    this._debugPanel = el;
    return el;
  }

  _toggleDebug() {
    const el = this._ensureDebugPanel();
    this._debugVisible = !this._debugVisible;
    el.classList.toggle('hidden', !this._debugVisible);
  }

  _updateDebug(dt) {
    if (!this._debugVisible || !this._debugPanel) return;
    const el = this._debugPanel;
    const set = (id, v) => { const e = el.querySelector(id); if (e && e.textContent !== String(v)) e.textContent = v; };

    // FPS — instant + rolling average (EMA)
    const now = performance.now();
    // rolling average via EMA
    const raw = 1 / Math.max(dt, 0.001);
    this._fpsInstant = raw;
    this._fpsAvg += (raw - this._fpsAvg) * 0.06;
    set('#dbg-fps', this._fpsInstant.toFixed(0));
    set('#dbg-avg', this._fpsAvg.toFixed(0));

    // draw calls / triangles (only if the renderer reports them)
    const info = this.renderer?.info?.render;
    set('#dbg-calls', info ? info.calls : '—');
    set('#dbg-tris', info ? (info.triangles >= 1000000 ? (info.triangles / 1000000).toFixed(1) + 'M' : info.triangles.toLocaleString()) : '—');

    // zombies
    const alive = this.zombies?.zombies?.filter(z => !z.dead)?.length ?? 0;
    const total = this.zombies?.zombies?.length ?? 0;
    set('#dbg-zomb', `${alive} / ${total}`);

    // visible objects — throttled (every 30 frames) to avoid traverse cost
    if (!this._visibleT) this._visibleT = performance.now();
    if (now - this._visibleT > 500) {
      this._visibleT = now;
      let count = 0;
      const scene = this.scene;
      if (scene) {
        scene.traverse((obj) => {
          if (obj.visible && (obj.isMesh || obj.isPoints || obj.isLine || obj.isSprite)) count++;
        });
      }
      this._visibleCount = count;
    }
    set('#dbg-visible', this._visibleCount);

    // quality
    set('#dbg-quality', (this.quality || 'high').toUpperCase());

    // time of day — 0..1 → 24h clock
    const t = this.weather?.time ?? 0;
    const hh = Math.floor(t * 24);
    const mm = Math.floor((t * 24 - hh) * 60);
    set('#dbg-time', `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);

    // weather
    const w = this.weather;
    const human = w ? (w.weather === 'rain' ? 'Rain' : w.weather.charAt(0).toUpperCase() + w.weather.slice(1)) : '—';
    set('#dbg-weather', human + (w?.isNight?.() ? ' · Night' : ''));

    // player pos
    const p = this._driveTarget?.driving ? this.activeVehicle : this.player;
    const px = p?.x ?? p?.pos?.x ?? 0;
    const pz = p?.z ?? p?.pos?.z ?? 0;
    set('#dbg-pos', `${px.toFixed(1)}, ${pz.toFixed(1)}`);

    // save status
    const savePath = appSavePath();
    const lastSave = this._lastSaveAt ? Math.round((performance.now() - this._lastSaveAt) / 1000) : null;
    set('#dbg-save', lastSave == null ? '—' : `${lastSave}s ago`);
    set('#dbg-last-save', lastSave == null ? '—' : `${lastSave}s ago`);

    // state
    set('#dbg-state', this.state || '—');
    set('#dbg-last-save', savePath ? `${savePath} · ${lastSave == null ? '—' : lastSave + 's ago'}` : (lastSave == null ? '—' : `${lastSave}s ago`));
    const rtEl = el.querySelector('#dbg-rt');
    if (rtEl) rtEl.firstChild.textContent = 'Render Test: ' + (this._renderTest ? (this._diagnosticGameScene ? 'ON — game scene' : 'ON — test scene') : 'OFF') + ' · Last save: ';

    // --- rendering diagnostics (the critical black-screen evidence) ---
    const canvas = this.renderer?.domElement;
    set('#dbg-webgl', this._webglContextLost ? 'LOST' : (this.renderer ? 'context live' : 'NO renderer'));
    set('#dbg-renderer', this.renderer ? (this.renderer.constructor?.name || 'WebGLRenderer') : '—');
    set('#dbg-canvas', canvas ? `${canvas.width}×${canvas.height} (css ${canvas.style?.width || '?'}×${canvas.style?.height || '?'})` : 'no canvas');

    // scene objects
    const scene = this.scene;
    let children = 0;
    if (scene) {
      scene.traverse(() => children++);
    }
    const visibleNow = this._visibleCount ?? 0;
    set('#dbg-objects', `${children} nodes · ${visibleNow} visible`);

    // camera
    const c = this.camera;
    if (c) {
      set('#dbg-campos', `${c.position.x.toFixed(1)}, ${c.position.y.toFixed(1)}, ${c.position.z.toFixed(1)}`);
      const parts = ['x', 'y', 'z'].map((k) => c.rotation[k].toFixed(2) + ' rad');
      set('#dbg-camrot', `pitch ${parts[0]} · yaw ${parts[1]} · roll ${parts[2]}`);
    }

    // last errors
    set('#dbg-jserr', this._lastJsError ? this._lastJsError.slice(0, 90) : 'none');
    set('#dbg-webglerr', this._lastWebglError ? this._lastWebglError.slice(0, 90) : 'none');
  }

  // ---------- input helpers ----------
  isNight() { return this.weather.isNight(); }

  // Nearest thing the player can interact with (item, vehicle, workshop, bed)
  _nearestInteract() {
    const inVehicle = !!(this._driveTarget?.driving);
    const p = inVehicle ? this.activeVehicle : this.player.pos;
    const posX = p.x;
    const posZ = p.z;
    let best = null, bestD = Infinity;
    for (const it of this.world.interactables) {
      if (it._consumed) continue;
      // interior furniture only prompts when the player is in that room
      if (it.interior) {
        const interior = this.world.interiors.find(i => i.id === it.interior);
        if (!interior) continue;
        if (!interior.inside(posX, posZ)) continue;
      }
      const d = dist2(posX, posZ, it.x, it.z);
      if (d < (it.interior ? 2.0 : 2.6) && d < bestD) { bestD = d; best = it; }
    }
    if (best) {
      const label = best.label || best.name || best.id || "interact";
      return { kind: 'item', data: best, label };
    }
    // van / pickup / tank
    const dv = dist2(posX, posZ, this.van.x, this.van.z);
    const dp = dist2(posX, posZ, this.pickup.x, this.pickup.z);
    if (dv < 4.5 && dv <= dp && !this.van.driving) {
      return { kind: 'drive', data: this.van, label: 'Board Van' };
    }
    if (dp < 4.5 && !this.van.driving) {
      return { kind: 'drive', data: this.pickup, label: 'Board Truck' };
    }
    if (this.tank) {
      const dt2 = dist2(posX, posZ, this.tank.x, this.tank.z);
      if (dt2 < 5.5 && !(this.tank.driving || this.van.driving || this.pickup.driving)) {
        return { kind: 'drive', data: this.tank, label: 'Board Tank' };
      }
    }
    // workshop: open shelter panel
    const dw = dist2(posX, posZ, 11, 2);
    if (dw < 5) return { kind: 'workshop', data: null, label: 'Open Workshop' };
    // bed: rest
    const db = dist2(posX, posZ, 2, 5);
    if (db < 3) return { kind: 'bed', data: null, label: 'Rest at Bed' };
    return null;
  }

  _interact() {
    const it = this._nearestInteract();
    if (!it) return;
    if (it.kind === 'item') { this._doInteract(it.data); return; }
    if (it.kind === 'drive') {
      this._driveTarget = it.data;
      this._openVehiclePanel();
      return;
    }
    if (it.kind === 'workshop') { this.ui?.togglePanel('shelter'); return; }
    if (it.kind === 'bed') { this._restAtBed(); return; }
  }

  _doInteract(it) {
    if (it.locked && !this.inventory.has('key', 1)) {
      this.showToast(`Locked — need a Door Key (${it.name})`, 'warn');
      this.audio.play('ui');
      return;
    }
    if (it.type === 'plane') { this._planeInteract(it); return; }
    if (it.type === 'water_tap') {
      const r = this.shelter?.drink();
      if (r?.ok) {
        this.audio?.play('pickup');
        this.showToast(`Drank rainwater — thirst +45 (tank: ${Math.floor(r.water)}/${this.shelter.waterMax})`, 'success');
      } else {
        this.showToast(r?.reason || 'Water tap unavailable', 'warn');
        this.audio?.play('ui');
      }
      this.player.interactAnim?.();
      return;
    }
    if (it.type === 'loot') {
      it._consumed = true;
      it.mesh.visible = false;
      // add items
      for (const slot of it.data.items) {
        this.inventory.add(slot.item, slot.n);
      }
      this.audio.play('pickup');
      this.showToast(`Picked up loot from ${it.name}`, 'success');
      if (it.locked) this.inventory.remove('key', 1);
      this.trackResearch();
      // quest hook: shelter loot / pharmacy / notes
      if (it.id === 'loot_shelter') this.quests.track('intro', 'loot_shelter', 1);
      if (it.id === 'loot_pharmacy') this.quests.track('pharmacy', 'medicine', 1);
      if (it.id === 'loot_notes') {
        this.quests.track('doctor', 'notes', 1);
        this.showToast('Research notes: the sickness is from a lost biolab.', 'info');
        this.story?.fireDialogue?.('discovery:notes', 'Mara', 'These notes — the outbreak started in a biolab that sunk with the lab ship. The water carried it.', { repeat: false });
      }
      if (it.id === 'loot_plane_parts') {
        this.story?.setPlanePartsLooted();
        this.quests.track('airport', 'parts', 1);
        this.showToast('Plane parts secured — prepare and reach the runway.', 'success');
      }
      this.quests.syncFromGame();
    } else if (it.type === 'chest') {
      it._consumed = true;
      it.mesh.visible = false;
      for (const slot of it.data.items) this.inventory.add(slot.item, slot.n);
      this.audio.play('pickup');
      this.showToast(`Picked up ${it.name}`, 'success');
      if (it.locked) this.inventory.remove('key', 1);
      this.trackResearch();
      if (it.id === 'loot_notes') this.quests.track('doctor', 'notes', 1);
      if (it.id === 'loot_research') {
        this.story?.fireDialogue?.('discovery:research_chest', 'Mara', 'The lab is intact. The samples are frozen — the outbreak is older than the dead on the island.', { repeat: false });
      }
      if (it.id === 'loot_hotel') {
        this.story?.fireDialogue?.('discovery:hotel_chest', 'Dane', 'Coral Hotel. Locked doors — and someone is still on the second floor.', { repeat: false });
      }
    } else if (it.type === 'furniture') {
      const flavor = it.data?.def?.type === 'bed' ? 'A worn mattress. Good enough to rest on.'
        : it.data?.def?.type === 'computer' ? 'A blinking workstation. Screens show corrupted data.'
        : it.data?.def?.type === 'fridge' ? 'Empty shelves and a sour smell. Nothing inside.'
        : it.data?.def?.type === 'cabinet' ? 'Dusty drawers. They feel empty.'
        : it.data?.def?.type === 'shelf' ? 'Old books and papers. Some pages flutter in the wind.'
        : it.data?.def?.type === 'counter' ? 'A battered counter. Stained and scratched.'
        : it.data?.def?.type === 'table' ? 'A sturdy old table. Looks lived-in.'
        : it.data?.def?.type === 'desk' ? 'A worn work desk. Drawers stick.'
        : 'An aged piece of furniture. It once served a purpose.';
      this.showToast(`${it.name} — ${flavor}`, 'info');
      this.audio.play('ui');
      this.player.interactAnim?.();
    }
  }

  _restAtBed() {
    // rest at the shelter bed: recover hunger/thirst, companions rest
    this.player.hunger = Math.min(CONFIG.player.maxHunger, this.player.hunger + 18);
    this.player.thirst = Math.min(CONFIG.player.maxThirst, this.player.thirst + 25);
    this.player.health = Math.min(CONFIG.player.maxHealth, this.player.health + 6);
    this.companions.rest();
    this.showToast('Resting at the bed...', 'info');
    this.audio.play('refill');
  }

  shelterBedPos() { return { x: 2, z: 5 }; }

  _openVehiclePanel() {
    this.ui?.togglePanel('vehicle');
  }

  _syncStoryChapter() {
    if (!this.story) return;
    const ch = currentChapter(this);
    if (!ch) return;
    if (this.story.chapter === ch.id) return;
    if (this.story.chapterIndex(ch.id) > this.story.chapterIndex(this.story.chapter)) {
      this.story.advanceChapter(ch.id);
    }
  }

  _spawnAmbush() {
    const ap = ZONES.find(z => z.id === 'airport');
    if (!ap) return;
    const n = this.story.plane.spawnedFor || 6;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 8 + Math.random() * 12;
      const x = ap.cx + 14 + Math.cos(ang) * rad;
      const z = ap.cz - 2 + Math.sin(ang) * rad;
      this.zombies.spawn(i % 3 === 0 ? 'night' : 'normal', x, z);
    }
    this.showToast('⚠ Ambush at Raven Field — hold the runway!', 'warn');
  }

  _planeInteract(it) {
    const s = this.story;
    const p = s.plane;
    if (p.activated) { this.showToast('The plane has taken off', 'info'); return; }
    if (!p.parts) { this.showToast('The hangar is empty — find the plane parts first', 'warn'); return; }
    if (!p.fuel) { this.showToast('Need 3 fuel for the plane — find fuel in the world', 'warn'); return; }
    if (!p.prepared) {
      s.setPlanePrepared();
      this.quests.track('airport', 'prepare', 1);
      this.showToast('Plane prepped — drive to Raven Field', 'success');
      return;
    }
    if (!p.reached) { this.showToast('Drive to Raven Field first', 'warn'); return; }
    if (!p.challengeDone) {
      if (s.onChallenge()) this._spawnAmbush();
      return;
    }
    // final step — activate the plane
    s.activated();
    this.quests.track('airport', 'escape', 1);
    this._escapeSequence();
  }

  // ---------- 3D cinematic ending ----------
  // A real 3D sequence: companions + player run to the plane → engine starts →
  // taxis → lifts off → camera pulls away → end screen.
  _escapeSequence() {
    if (this.won) return;
    this.won = true;
    // leave vehicle mode (if any) before the cinematic begins
    if (this._driveTarget?.driving || this.van?.driving || this.pickup?.driving || this.tank?.driving) {
      const v = this._driveTarget || this.van;
      if (v) this.toggleDrive();
    }
    this.ui?.showHUD?.(false);
    this.ui?.showDriveHUD?.(false);
    exitPointerLock?.();

    const plane = this.world.plane;
    const P = plane ? plane.position.clone() : new THREE.Vector3(20, 2, -58);
    // staging: in front of the nose (nose points world -z)
    const stagePlayer = { x: P.x + 0.2, z: P.z - 5.4 };
    const stageC = [
      { x: P.x + 2.4, z: P.z - 6.2 },
      { x: P.x - 2.2, z: P.z - 5.2 },
    ];
    const movers = [
      { mesh: this.player?.mesh, x: this.player?.pos?.x ?? 0, z: this.player?.pos?.z ?? 0, yaw: this.player?.yaw ?? 0, stage: stagePlayer, name: 'player' },
    ];
    for (let i = 0; i < this.companions.companions.length; i++) {
      const c = this.companions.companions[i];
      movers.push({ mesh: c.mesh, x: c.x, z: c.z, yaw: c.yaw, stage: stageC[i % stageC.length], name: c.def.name, c });
    }
    // fade overlay div for the final dissolve
    if (!this._fadeEl) {
      this._fadeEl = document.createElement('div');
      this._fadeEl.id = 'cinema-fade';
      this._fadeEl.style.cssText = 'position:fixed;inset:0;background:#04060c;opacity:0;pointer-events:none;z-index:60;transition:opacity 0.35s linear;';
      document.body.appendChild(this._fadeEl);
    }
    this._fadeEl.style.opacity = '0';

    this.cinemaActive = true;
    this._escapeActive = true; // kept for smoke + UI compatibility
    this.cinema = {
      t: 0,
      movers,
      stagePlayer,
      stageC,
      camStart: this.camera.position.clone(),
      camTargetStart: new THREE.Vector3(this.player.pos.x, this.player.pos.y + 0.4, this.player.pos.z),
      planeStart: { x: P.x, y: P.y, z: P.z },
      planeYaw: plane ? plane.rotation.y : Math.PI / 2,
      spin: 9,
      engineStarted: false,
      liftoff: false,
      hideDone: false,
      cameraPos: this.camera.position.clone(),
    };
    const lines = [
      'Dane starts the engine — the gauges light up.',
      'Mara hands her seatbelt. The propeller catches.',
      'Runway lights race past. You shove the throttle forward —',
      'Raven Island rumbles beneath you. Home.',
    ];
    this.ui?.startEscape?.(lines);
  }

  _updateCinema(dt) {
    const c = this.cinema;
    if (!c) return;
    const plane = this.world.plane;
    const world = this.world;
    c.t += dt;
    const t = c.t;

    // propeller spin + beacon (cheap render for a while)
    const spinTarget = t < 3.2 ? 9 : t < 4.7 ? lerp(9, 36, (t - 3.2) / 1.5) : 36;
    c.spin = lerp(c.spin, spinTarget, Math.min(1, dt * 2.4));
    if (world._planeProp) world._planeProp.rotation.x += dt * c.spin;
    const beacon = world._planeBeacon;
    if (beacon) beacon.intensity = Math.sin(performance.now() * 0.011) > -0.15 ? 6.5 : 0;

    // fade — ramps in right before the UI lines finish (~9.6s)
    const fade = clamp((t - 8.6) / 1.0, 0, 1);
    if (this._fadeEl) this._fadeEl.style.opacity = String(fade);

    // engine start jolt — once
    if (!c.engineStarted && t >= 3.2) {
      c.engineStarted = true;
      this.audio?.engineStart?.();
      this.audio?.roar?.();
    }

    // mover animation — run toward plane during phase 0
    if (t < 3.2 && !c.hideDone) {
      const p = smoothstep(0, 1, t / 3.2);
      for (const m of c.movers) {
        if (!m.mesh) continue;
        const x = lerp(m.x, m.stage.x, p);
        const z = lerp(m.z, m.stage.z, p);
        const y = terrainHeight(x, z);
        m.mesh.position.set(x, y, z);
        const dx = m.stage.x - m.x, dz = m.stage.z - m.z;
        if (Math.abs(dx) > 0.05 || Math.abs(dz) > 0.05) m.mesh.rotation.y = Math.atan2(dx, dz);
        m.mesh.visible = true;
      }
      // hide flashlight — the game lighting should belong to the cinema
      if (t > 2.6 && this.player._flashlight) {
        try { this.scene.remove(this.player._flashlight); this.scene.remove(this.player._flashlightTarget); } catch (e) {}
        this.player._flashlight = null;
        this.player._flashlightTarget = null;
        this.player.flashlightOn = false;
      }
    }

    // hide movers (they "enter" the plane)
    if (t >= 3.2 && !c.hideDone) {
      c.hideDone = true;
      for (const m of c.movers) { if (m.mesh) m.mesh.visible = false; }
    }

    // camera path
    const planePos = plane ? plane.position : new THREE.Vector3(this.cinema.planeStart.x, this.cinema.planeStart.y, this.cinema.planeStart.z);
    if (t < 3.2) {
      // opening wide shot: capture → side-rear with slight dolly-in
      const open = smoothstep(0, 1, t / 3.2);
      const dest = new THREE.Vector3(
        this.cinema.planeStart.x + 7.2 - open * 1.6,
        terrainHeight(this.cinema.planeStart.x + 6, this.cinema.planeStart.z + 7) + 3.4,
        this.cinema.planeStart.z + 8.5 - open * 2.0
      );
      this.camera.position.lerp(dest, Math.min(1, dt * 2.6));
      this.camera.lookAt(lerp(c.camTargetStart.x, this.cinema.planeStart.x, open), this.cinema.planeStart.y + 0.6, lerp(c.camTargetStart.z, this.cinema.planeStart.z, open));
    } else if (t < 4.7) {
      // engine-start low shot near the nose
      const dest = new THREE.Vector3(
        this.cinema.planeStart.x - 4.6,
        this.cinema.planeStart.y + 2.0,
        this.cinema.planeStart.z - 6.8
      );
      this.camera.position.lerp(dest, Math.min(1, dt * 2.2));
      this.camera.lookAt(this.cinema.planeStart.x, this.cinema.planeStart.y + 0.4, this.cinema.planeStart.z);
    } else {
      // takeoff — track the plane with a low pullback-shot (nose points -z)
      const liftT = t - 4.7;
      const speedF = Math.min(1, liftT / 2.6);                // 0→1 accel
      if (!c.liftoff && speedF >= 0.88) c.liftoff = true;     // liftoff point
      const accel = speedF;
      const climbT = t - 6.9;                                  // current climb seconds
      c.planePos ??= { x: this.cinema.planeStart.x, y: this.cinema.planeStart.y, z: this.cinema.planeStart.z };
      if (!c.liftoff) {
        // rolling along the runway
        c.planePos.z = this.cinema.planeStart.z - accel * 10.5;
        c.planePos.y = this.cinema.planeStart.y;
      } else {
        c.planePos.z -= (11 + accel * 34) * dt;
        c.planePos.y = this.cinema.planeStart.y + 0.5 + Math.max(0, climbT) * (2.2 + Math.max(0, climbT) * 1.6);
        c.planePos.y = Math.min(c.planePos.y, 42);
      }
      planePos.set(c.planePos.x, c.planePos.y, c.planePos.z);
      plane.position.copy(planePos);
      // nose-up as the plane lifts (positive pitch = nose up for our orientation)
      const targetPitch = c.liftoff ? 0.34 : 0.05 * Math.sin(liftT * 2.0);
      plane.rotation.x = lerp(plane.rotation.x, targetPitch, Math.min(1, dt * 1.5));
      // low rear-right camera that pulls back and rises
      const camDist = 9 + accel * 6;
      const camHeight = 3.2 + accel * 5.0 + Math.max(0, t - 7.2) * 3.4;
      const dest = new THREE.Vector3(planePos.x + 7.4, planePos.y + camHeight - 0.8, planePos.z + camDist);
      this.camera.position.lerp(dest, Math.min(1, dt * 3.4));
      this.camera.lookAt(planePos.x, planePos.y + 0.6, planePos.z);
    }

    // keep ambient sound + water alive behind the overlay
    this.audio?.setListener?.(planePos.x, planePos.z, 0);
    this.audio?.setAmbience?.({ wind: 0.5, rain: 0, port: 0, generator: 0, engine: t >= 3.2 ? 0.85 : 0.3 });
    world.update(dt);
    this.effects?.update?.(dt, this.isNight(), !this.isNight());

    // advance UI lines — returns true when all lines are done
    const done = this.ui?.updateEscape?.(dt);
    if (done || fade >= 0.99) this._finishEscape();
  }

  _finishEscape() {
    if (this.state === 'ended') return;
    this.state = 'ended';
    this._escapeActive = false;
    this.cinemaActive = false;
    this.cinema = null;
    this.audio?.setAmbience?.({ wind: 0.2, rain: 0, port: 0, generator: 0, engine: 0 });
    if (this._fadeEl) { try { this._fadeEl.remove(); } catch (e) {} this._fadeEl = null; }
    this.ui?.updateEscape?.(0);
    this.ui?.hideEscape?.();
    this.ui?.showEndScreen?.('You escaped Raven Island.', true);
    exitPointerLock?.();
    this.save?.('slot0');
  }

  showToast(text, kind = 'info') {
    this.toastQueue.push({ text, kind, t: 2.6 });
    this.ui?.showToast?.(text, kind);
  }

  showHitMarker() { this.ui?.showHitMarker?.(); }

  // Recompute research level/progress from the inventory research notes we hold
  trackResearch() {
    const n = this.inventory.count('note');
    this.research.notes = n;
    const before = this.research.level;
    let level = 0;
    for (const lvl of RESEARCH_LEVELS) { if (n >= lvl.need) level = lvl.level; }
    this.research.level = level;
    if (level > before) {
      const lvl = RESEARCH_LEVELS.find(l => l.level === level);
      this.showToast(`Research advanced — ${lvl.title}: ${lvl.desc}`, 'success');
      this.audio?.play('quest');
    }
  }

  setWeapon(name) { this.combat.setWeaponByItem(name); this.player.setWeapon(this.combat.activeWeapon); }

  _reload() {
    const r = this.combat?.reload?.();
  }

  get activeVehicle() { return this._driveTarget || this.van; }

  // ---------- view mode (First-person / Third-person) ----------
  _toggleViewMode() {
    const next = this.viewMode === 'first' ? 'third' : 'first';
    this.setViewMode(next);
  }

  setViewMode(mode) {
    const m = mode === 'first' ? 'first' : 'third';
    this.viewMode = m;
    try { this.player.setViewMode(m); } catch (e) {}
    this.player.mesh.visible = m !== 'first' && !((this._driveTarget || this.van)?.driving);
    this.showToast?.(m === 'first' ? 'First-person view (H)' : 'Third-person view (H)', 'info');
    try { localStorage.setItem('ls_view_mode', m); } catch (e) {}
  }

  // ---------- flashlight (real SpotLight, camera-attached) ----------
  toggleFlashlight() {
    this.player.flashlightOn = !this.player.flashlightOn;
    if (this.player.flashlightOn && !this.player._flashlight) {
      const range = this.flashlightRange ?? 30;
      const intensity = this.flashlightIntensity ?? 55;
      const light = new THREE.SpotLight(0xffe6a0, intensity, range, 0.52, 0.45, 1.35);
      light.castShadow = false;
      const target = new THREE.Object3D();
      this.scene.add(target);
      light.target = target;
      this.scene.add(light); // positions updated per-frame (follows the camera)
      this.player._flashlight = light;
      this.player._flashlightTarget = target;
      this.showToast('Flashlight on', 'info');
    } else if (!this.player.flashlightOn && this.player._flashlight) {
      try { this.scene.remove(this.player._flashlight); } catch (e) {}
      try { this.scene.remove(this.player._flashlightTarget); } catch (e) {}
      this.player._flashlight = null;
      this.player._flashlightTarget = null;
      this.showToast('Flashlight off', 'info');
    }
  }

  setFlashlightRange(v) {
    this.flashlightRange = clamp(parseFloat(v) || 30, 8, 55);
    try { localStorage.setItem('ls_flash_range', String(this.flashlightRange)); } catch (e) {}
    if (this.player?._flashlight) this.player._flashlight.distance = this.flashlightRange;
  }

  setFlashlightIntensity(v) {
    this.flashlightIntensity = clamp(parseFloat(v) || 55, 5, 160);
    try { localStorage.setItem('ls_flash_intensity', String(this.flashlightIntensity)); } catch (e) {}
    if (this.player?._flashlight) this.player._flashlight.intensity = this.flashlightIntensity;
  }

  _updateInteriors(dt) {
    const p = this.player.pos;
    if (!this.world.interiors || this.world.interiors.length === 0) return;
    for (const interior of this.world.interiors) {
      interior.update(dt, p.x, p.z);
      const passable = interior.doorPassable();
      this.world.colliders.setEnabled(`door_${interior.id}`, !passable);
      // keep interior colliders toggling off when player is far outside (perf not required, keep always-on)
      const inside = interior.inside(p.x, p.z);
      if (inside) this._activeInterior = interior;
      else if (this._activeInterior === interior) this._activeInterior = null;
    }
  }

  _updateFlashlight() {
    const light = this.player._flashlight;
    const target = this.player._flashlightTarget;
    if (!light || !target) return;
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    light.position.copy(this.camera.position);
    target.position.copy(this.camera.position).addScaledVector(dir, 12);
  }

  setSensitivity(v) { this.sensitivity = clamp(parseFloat(v) || 0.9, 0.2, 2.0); try { localStorage.setItem('ls_sensitivity', String(this.sensitivity)); } catch (e) {} }

  setInvertY(on) { this.invertY = !!on; try { localStorage.setItem('ls_invert_y', this.invertY ? '1' : '0'); } catch (e) {} }

  toggleDrive() {
    const dt = this._driveTarget || this.van;
    const wasDriving = dt.driving;
    dt.toggleDrive(this);
    if (dt.driving) {
      this.ui?.showDriveHUD?.(true);
      this._releaseLock();
    } else {
      this._maybeRelock();
      this.ui?.showDriveHUD?.(false);
      if (wasDriving) {
        // exit: place the player next to the vehicle
        this.player.pos.set(dt.x, terrainHeight(dt.x, dt.z) + CONFIG.player.eyeHeight, dt.z);
        this._driveTarget = null;
      }
    }
  }

  // ---------- save / load ----------
  save(slot = 'slot0') {
    try {
      const data = {
        version: 1,
        time: this.time,
        player: this.player.serialize(),
        inventory: this.inventory.serialize(),
        quests: this.quests.serialize(),
        shelter: this.shelter.serialize(),
        van: this.van.serialize(),
        pickup: this.pickup.serialize(),
        tank: this.tank ? this.tank.serialize() : null,
        companions: this.companions.serialize(),
        zombies: this.zombies.zombies.map(z => z.serialize()),
        weather: this.weather.serialize(),
        research: { ...this.research },
        story: this.story?.serialize?.() || null,
        completed: this.quests.complete.slice(),
        won: this.won,
        consumedLoot: this.world.interactables.filter(i => i._consumed).map(i => i.id),
      };
      writeSave(slot, JSON.stringify(data));
      this._lastSaveAt = performance.now();
    } catch (e) { /* ignore */ }
  }

  load(slot = 'slot0') {
    try {
      const raw = readSave(slot);
      if (!raw) return false;
      const data = JSON.parse(raw);
      this.time = data.time ?? 0;
      this.player.load(data.player);
      this.inventory.load(data.inventory);
      this.quests.load(data.quests);
      this.shelter.load(data.shelter);
      this.van.load(data.van);
      this.pickup.load(data.pickup);
      if (this.tank && data.tank) this.tank.load(data.tank);
      this.companions.load(data.companions);
      this.weather.load(data.weather);
      if (data.research) this.research = { level: data.research.level ?? 0, notes: data.research.notes ?? 0 };
      if (Array.isArray(data.zombies)) {
        for (let i = 0; i < this.zombies.zombies.length; i++) {
          if (data.zombies[i]) this.zombies.zombies[i].load(data.zombies[i]);
        }
      }
      this.won = !!data.won;
      if (data.story && this.story) this.story.load(data.story);
      this.companions.companions.forEach(c => { if (c.down) c.revive(); });
      // restore consumed loot
      if (Array.isArray(data.consumedLoot)) {
        for (const id of data.consumedLoot) {
          const it = this.world.interactables.find(i => i.id === id);
          if (it) { it._consumed = true; if (it.mesh) it.mesh.visible = false; }
        }
      }
      this.showToast('Game loaded', 'success');
      return true;
    } catch (e) { return false; }
  }

  hasSave(slot = 'slot0') { return hasSaveFile(slot); }

  // ---------- main flow ----------
  togglePause() {
    if (this.state === 'menu' || this.state === 'ended') return;
    this.paused = !this.paused;
    this.ui?.togglePauseMenu?.(this.paused);
    if (this.paused) this._releaseLock();
    else this._maybeRelock();
  }

  _showMainMenu() {
    this.state = 'menu';
    this.paused = false;
    this.van.driving = false;
    if (this.pickup) this.pickup.driving = false;
    if (this.tank) this.tank.driving = false;
    this.ui?.closeAllPanels?.();
    this.ui?.showHUD?.(false);
    this.ui?.showDriveHUD?.(false);
    this.ui?.showMainMenu?.(this, this.hasSave('slot0'));
    this._releaseLock();
  }

  startNewGame() {
    // dispose old shelter visuals & van mesh
    try { this.shelter?.dispose?.(); } catch (e) {}
    try { this.van?.dispose?.(); } catch (e) {}
    try { this.pickup?.dispose?.(); } catch (e) {}
    try { this.tank?.dispose?.(); } catch (e) {}
    // reset
    this.quests = new QuestSystem(this);
    this.research = { level: 0, notes: 0 };
    this.story = new Story(this);
    this.siegeState = { active: false };
    this._escapeActive = false;
    this.cinemaActive = false;
    this.cinema = null;
    if (this._fadeEl) { try { this._fadeEl.remove(); } catch (e) {} this._fadeEl = null; }
    // reset world loot consumption (fresh island)
    if (this.world?.interactables) {
      for (const it of this.world.interactables) {
        if (it._consumed) { it._consumed = false; if (it.mesh) it.mesh.visible = true; }
      }
    }
    this.inventory = new Inventory(CONFIG.inventory.size);
    this.inventory.add('food', 4);
    this.inventory.add('water', 4);
    this.inventory.add('wood', 6);
    this.inventory.add('cloth', 3);
    this.inventory.add('pistol', 1);
    this.inventory.add('ammo', 12);
    this.inventory.add('knife', 1);
    this.shelter = new Shelter(this);
    // rebuild player
    this.player.pos.set(0, terrainHeight(0, 0) + CONFIG.player.eyeHeight, 0);
    this.player.yaw = Math.PI;
    this.player.health = CONFIG.player.maxHealth; this.player.hunger = 75; this.player.thirst = 80; this.player.stamina = 100;
    this.player.flashlightOn = false;
    this.van = new Van(this.scene, -13, -7, { kind: 'van', color: 0x6a7076, accel: 18, topSpeed: 20 });
    this.pickup = new Van(this.scene, 44, -14, { kind: 'pickup', color: 0x8a6a4a, accel: 26, topSpeed: 26, wheelRadius: 0.5, bodyW: 2.1, bodyD: 4.6 });
    this.tank = new Tank(this.scene, 32, 46, { color: 0x3a4038, accel: 10, topSpeed: 11, yaw: Math.PI });
    this.combat = new Combat(this);
    this.quests.start('intro');
    // no previously-completed quests -> supplies stays gated on intro
    this.quests.syncUnlocks();
    this.story.advanceChapter('ch1');
    this.state = 'playing';
    this.ui?.showHUD?.(true);
    this.ui?.showMainMenu?.(null);
    this.ui?.showToast?.('Survive. Rebuild. Escape.', 'info');
    this.audio.play('quest');
    this._maybeRelock();
  }

  continueGame() {
    if (this.load('slot0')) {
      this.state = 'playing';
      this.ui?.showHUD?.(true);
      this.ui?.showMainMenu?.(null);
      this._maybeRelock();
    } else {
      this.showToast('No save found', 'warn');
      this.startNewGame();
    }
  }

  // player damage hook
  playerTakeDamageFromZombie(dmg) {
    if ((this._driveTarget || this.van).driving) return; // not in vehicle mode? still take damage
    this.player.takeDamage(dmg);
    this.audio.play('hurt');
    this.ui?.flashDamage?.();
  }

  onZombieKilled(zombie) {
    this.story?.registerKill?.();
    // drop loot
    const count = Math.max(1, Math.floor(1 + zombie.def.reward / 8));
    const roll = Math.random();
    const picks = ['food', 'water', 'medicine', 'ammo', 'metal', 'cloth'];
    const item = picks[Math.floor(Math.random() * picks.length)];
    this.inventory.add(item, count);
    this.trackResearch();
    this.showToast(`Zombie dropped ${count} ${item}`, 'info');
    // maybe drop blood-ish effect
  }

  triggerDeath() {
    if (this.died) return;
    this.died = true;
    this.state = 'ended';
    this.ui?.showHUD?.(false);
    this.ui?.showDriveHUD?.(false);
    this.ui?.showEndScreen?.('You died.', false);
    this._releaseLock();
    this.audio.play('roar');
  }

  winGame() {
    if (this.won) return;
    this.won = true;
    this.state = 'ended';
    this.ui?.showHUD?.(false);
    this.ui?.showDriveHUD?.(false);
    this.ui?.showEndScreen?.('You escaped Raven Island.', true);
    this._releaseLock();
  }
}

// ============================================================
//  Bootstrap
// ============================================================
function _showBootError(err) {
  try {
    let el = document.getElementById('boot-error');
    if (!el) {
      el = document.createElement('div');
      el.id = 'boot-error';
      el.setAttribute('role', 'alert');
      document.body.appendChild(el);
    }
    el.innerHTML = `<strong>⚠ Game failed to start</strong><br><span>${String(err?.message || err || 'Unknown error')}</span><br><small>Try reloading. If it persists, check the browser console (F12) for the exact stack.</small>`;
    el.style.display = 'block';
    console.error('boot failed', err);
  } catch (e) { console.error('boot error display failed', e); }
}

// small non-blocking runtime error strip (game loop keeps running)
function _showRuntimeError(err) {
  try {
    let el = document.getElementById('runtime-error');
    if (!el) {
      el = document.createElement('div');
      el.id = 'runtime-error';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = '⚠ ' + String(err?.message || err || 'Runtime error — see console').slice(0, 140);
    el.style.display = 'block';
    console.error('runtime error', err);
  } catch (e) { console.error('runtime error display failed', e); }
}

function boot() {
  const root = document.getElementById('game-root');
  const uiRoot = document.getElementById('ui-root');
  if (!root || !uiRoot) { _showBootError(new Error('#game-root / #ui-root elements not found in index.html')); return; }
  try {
    const game = new Game(root, uiRoot);
    window.game = game;
  } catch (err) {
    _showBootError(err);
  }
}

// visible error surface — never leave the user on a silent black screen
if (typeof window !== 'undefined') {
  window.addEventListener('error', (e) => { try { _showRuntimeError(e.error || e.message); } catch (err) {} });
  window.addEventListener('unhandledrejection', (e) => { try { _showRuntimeError(e.reason || e.message); } catch (err) {} });
}

if (typeof window !== 'undefined' && !window.__NO_AUTO_BOOT__) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}
