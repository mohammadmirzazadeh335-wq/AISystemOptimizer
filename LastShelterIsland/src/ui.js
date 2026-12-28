// ============================================================
//  LAST SHELTER — UI: HUD, panels, menus, minimap (DOM-based)
// ============================================================
import { ITEMS, RECIPES, REPAIRS, RESEARCH_LEVELS } from './config.js';

const fmt = (v) => Math.round(v);

export class UI {
  constructor(game, root) {
    this.game = game;
    this.root = root;
    this.panels = {};   // name -> element (visible)
    this.currentPanel = null;
    this.minimap = null;
    this._build();
  }

  // ===================== DOM build =====================
  _build() {
    const root = this.root;
    root.innerHTML = '';

    // crosshair
    this.el_crosshair = document.createElement('div');
    this.el_crosshair.id = 'crosshair';
    this.el_crosshair.innerHTML = '<div class="dot"></div>';
    root.appendChild(this.el_crosshair);

    // hitmarker
    this.el_hitmarker = document.createElement('div');
    this.el_hitmarker.id = 'hitmarker';
    this.el_hitmarker.textContent = '✕';
    root.appendChild(this.el_hitmarker);

    // interaction indicator (shown only when something is in range)
    this.el_interact = document.createElement('div');
    this.el_interact.id = 'interact-indicator';
    this.el_interact.innerHTML = '<b>E</b><span class="i-label"></span>';
    root.appendChild(this.el_interact);

    // damage flash
    this.el_flash = document.createElement('div');
    this.el_flash.id = 'damage-flash';
    root.appendChild(this.el_flash);

    // vignette
    this.el_vignette = document.createElement('div');
    this.el_vignette.id = 'vignette';
    root.appendChild(this.el_vignette);

    // HUD
    this.el_hud = document.createElement('div');
    this.el_hud.id = 'hud';
    this.el_hud.innerHTML = `
      <div id="hud-left">
        <div class="quest-card" id="quest-card">
          <div class="q-title">CURRENT MISSION</div>
          <div class="q-current" id="quest-current">—</div>
          <div class="q-progress" id="quest-progress"></div>
        </div>
        <div class="companion-card" id="companion-card"></div>
      </div>
      <div id="hud-bottom-right">
        <div class="weapon-chip" id="weapon-chip"><span class="icon">🔪</span><span class="name">Knife</span><span class="ammo" id="weapon-ammo">—</span></div>
        <div class="gear-chip" id="gear-chip">F · <span id="gear-flashlight">Flashlight OFF</span></div>
      </div>
      <div id="hud-right">
        <canvas id="minimap" width="176" height="176"></canvas>
        <div class="day-night" id="day-night">☀ Morning</div>
        <div id="hud-research" class="research-badge" title="Research level — collect Field Notes to advance">🔬 R0</div>
        <div id="hud-siege" class="siege-badge" style="display:none">⚠ SIEGE</div>
      </div>
      <div id="hud-bottom-left">
        <div class="stat"><span class="stat-ico">❤</span><div class="bar health"><div id="bar-health" class="fill"></div></div><span class="stat-val" id="val-health">100</span></div>
        <div class="stat"><span class="stat-ico">🍖</span><div class="bar hunger"><div id="bar-hunger" class="fill"></div></div><span class="stat-val" id="val-hunger">75</span></div>
        <div class="stat"><span class="stat-ico">💧</span><div class="bar thirst"><div id="bar-thirst" class="fill"></div></div><span class="stat-val" id="val-thirst">80</span></div>
        <div class="stat"><span class="stat-ico">⚡</span><div class="bar stamina"><div id="bar-stamina" class="fill"></div></div><span class="stat-val" id="val-stamina">100</span></div>
      </div>
      <div id="hud-hint">WASD move · Shift sprint · Space jump · E interact · LMB shoot · RMB aim · R reload · F flashlight · H first/third person · I inventory · Q missions · M map · Esc pause</div>
    `;
    this.minimap = this.el_hud.querySelector('#minimap');
    root.appendChild(this.el_hud);

    // toasts
    this.el_toasts = document.createElement('div');
    this.el_toasts.id = 'toasts';
    root.appendChild(this.el_toasts);

    // ============ Main menu ============
    this.el_menu = document.createElement('div');
    this.el_menu.id = 'main-menu';
    this.el_menu.innerHTML = `
      <div class="menu-inner">
        <div class="logo">LAST SHELTER<span>: ISLAND</span></div>
        <div class="tagline">A survival story on Raven Island</div>
        <div class="menu-btns">
          <button id="btn-new" class="big-btn">New Game</button>
          <button id="btn-continue" class="big-btn">Continue</button>
          <button id="btn-settings" class="big-btn ghost">Settings</button>
          <button id="btn-exit" class="big-btn ghost">Exit</button>
        </div>
        <div class="menu-foot">Controls: WASD · Shift · Jump · E · LMB · RMB · R · F · G · H (view) · I · C · M · Q</div>
      </div>
    `;
    root.appendChild(this.el_menu);

    // settings panel (also used in pause)
    this.el_settings = document.createElement('div');
    this.el_settings.id = 'settings-panel';
    this.el_settings.innerHTML = `
      <div class="modal">
        <h2>Settings</h2>
        <label>Volume <input id="set-volume" type="range" min="0" max="100" value="45"></label>
        <label>Mouse sensitivity <input id="set-sensitivity" type="range" min="20" max="200" value="90"></label>
        <label><input id="set-invert-y" type="checkbox"> Invert Y (mouse up = look down)</label>
        <label>Flashlight range <input id="set-flash-range" type="range" min="8" max="55" value="30"> <b id="set-flash-range-val">30m</b></label>
        <label>Flashlight intensity <input id="set-flash-intensity" type="range" min="5" max="160" value="55"> <b id="set-flash-intensity-val">55</b></label>
        <label>Quality <select id="set-quality">
          <option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
        </select></label>
        <label><input id="set-hud" type="checkbox" checked> Show HUD hints</label>
        <button id="set-close" class="btn">Close</button>
      </div>
    `;
    root.appendChild(this.el_settings);

    // pause menu
    this.el_pause = document.createElement('div');
    this.el_pause.id = 'pause-menu';
    this.el_pause.innerHTML = `
      <div class="modal">
        <h2>PAUSED</h2>
        <div class="menu-btns small">
          <button id="btn-resume" class="big-btn">Resume</button>
          <button id="btn-save" class="big-btn ghost">Save</button>
          <button id="btn-pause-settings" class="big-btn ghost">Settings</button>
          <button id="btn-quit" class="big-btn ghost">Quit to Menu</button>
        </div>
      </div>
    `;
    root.appendChild(this.el_pause);

    // inventory panel
    this.el_inventory = document.createElement('div');
    this.el_inventory.id = 'inventory-panel';
    this.el_inventory.innerHTML = `
      <div class="modal wide">
        <h2>Inventory</h2>
        <div class="cat-row" id="inv-cats"></div>
        <div id="inv-grid"></div>
        <div id="inv-detail"></div>
        <button id="inv-close" class="btn">Close (I)</button>
      </div>
    `;
    root.appendChild(this.el_inventory);

    // crafting panel
    this.el_crafting = document.createElement('div');
    this.el_crafting.id = 'crafting-panel';
    this.el_crafting.innerHTML = `
      <div class="modal wide">
        <h2>Craft</h2>
        <div id="craft-list"></div>
        <button id="craft-close" class="btn">Close (C)</button>
      </div>
    `;
    root.appendChild(this.el_crafting);

    // shelter panel
    this.el_shelter = document.createElement('div');
    this.el_shelter.id = 'shelter-panel';
    this.el_shelter.innerHTML = `
      <div class="modal wide">
        <h2>Raven Mansion — Repairs</h2>
        <div id="shelter-progress" class="shelter-progress"><div class="shelter-progress-track"><div id="shelter-progress-fill" class="shelter-progress-fill"></div></div><span id="shelter-progress-text" class="shelter-progress-text"></span></div>
        <div id="shelter-list"></div>
        <div class="garden-row"><button id="btn-garden" class="btn">Plant Garden (2 seeds)</button></div>
        <button id="shelter-close" class="btn">Close (Esc)</button>
      </div>
    `;
    root.appendChild(this.el_shelter);

    // vehicle panel
    this.el_vehicle = document.createElement('div');
    this.el_vehicle.id = 'vehicle-panel';
    this.el_vehicle.innerHTML = `
      <div class="modal wide">
        <h2>Vehicle — <span id="van-kind">Van</span></h2>
        <div id="van-status"></div>
        <div id="van-repairs"></div>
        <div class="garden-row">
          <button id="btn-fill-fuel" class="btn">Fill Fuel (+15)</button>
          <button id="btn-drive" class="big-btn">Drive Van</button>
        </div>
        <button id="vehicle-close" class="btn">Close (V)</button>
      </div>
    `;
    root.appendChild(this.el_vehicle);

    // quest panel
    this.el_quests = document.createElement('div');
    this.el_quests.id = 'quest-panel';
    this.el_quests.innerHTML = `
      <div class="modal wide">
        <h2>Missions &amp; Map</h2>
        <div id="quest-story" class="story-strip"></div>
        <div id="quest-list"></div>
        <button id="quests-close" class="btn">Close (Q)</button>
      </div>
    `;
    root.appendChild(this.el_quests);

    // map panel
    this.el_map = document.createElement('div');
    this.el_map.id = 'map-panel';
    this.el_map.innerHTML = `
      <div class="modal wide">
        <h2>Raven Island <small id="map-subtitle">— live map · wheel to zoom · drag to pan</small></h2>
        <div class="map-layout">
          <canvas id="big-map" width="560" height="420"></canvas>
          <aside class="map-side">
            <div id="map-zone-info" class="map-zone-info">No zone selected — click a discovered zone.</div>
            <div class="map-missions-title">Missions</div>
            <div id="map-missions" class="map-missions"></div>
            <button id="map-reset" class="btn ghost">Reset view</button>
          </aside>
        </div>
        <div class="map-legend">
          <span><i class="lg lg-player"></i> you</span>
          <span><i class="lg lg-vehicle"></i> vehicles</span>
          <span><i class="lg lg-zone"></i> discovered zones</span>
          <span class="map-hint">Undiscovered zones stay hidden until you find them.</span>
        </div>
        <button id="map-close" class="btn">Close (M)</button>
      </div>
    `;
    root.appendChild(this.el_map);

    // intro overlay
    this.el_intro = document.createElement('div');
    this.el_intro.id = 'intro-overlay';
    this.el_intro.innerHTML = `<div class="intro-title" id="intro-title">LAST SHELTER: ISLAND</div><div class="intro-dialogue" id="intro-dialogue"></div>`;
    root.appendChild(this.el_intro);

    // dialogue box (story / companion speech)
    this.el_dialogue = document.createElement('div');
    this.el_dialogue.id = 'dialogue-box';
    this.el_dialogue.innerHTML = `<div class="speaker" id="dialogue-speaker">Mara</div><div class="line" id="dialogue-line"></div>`;
    root.appendChild(this.el_dialogue);

    // chapter banner (full-width chapter title)
    this.el_banner = document.createElement('div');
    this.el_banner.id = 'chapter-banner';
    this.el_banner.innerHTML = `<div class="banner-kicker" id="banner-kicker">CHAPTER</div><div class="banner-title" id="banner-title"></div><div class="banner-text" id="banner-text"></div>`;
    root.appendChild(this.el_banner);

    // escape overlay (final scene)
    this.el_escape = document.createElement('div');
    this.el_escape.id = 'escape-overlay';
    this.el_escape.innerHTML = `<div class="escape-inner"><div class="escape-kicker">RAVEN FIELD AERODROME</div><div class="escape-title">TAKE OFF</div><div class="escape-line" id="escape-line">The engine hums awake. Dane and Mara wait — you spin the propeller.</div></div>`;
    root.appendChild(this.el_escape);

    // end screen
    this.el_end = document.createElement('div');
    this.el_end.id = 'end-screen';
    this.el_end.innerHTML = `<div class="modal"><h1 id="end-title"></h1><p id="end-detail"></p><button id="btn-end-menu" class="big-btn">Main Menu</button></div>`;
    root.appendChild(this.el_end);

    // exit-confirm screen
    this.el_exit = document.createElement('div');
    this.el_exit.id = 'exit-screen';
    this.el_exit.innerHTML = `<div class="modal"><h1>Thanks for playing.</h1><p>The island will wait.</p><button id="btn-end-play" class="big-btn">Back to Menu</button></div>`;
    root.appendChild(this.el_exit);

    // drive HUD (speed)
    this.el_drive = document.createElement('div');
    this.el_drive.id = 'drive-hud';
    this.el_drive.innerHTML = `
      <div class="speed"><span id="drive-speed">0</span> km/h <span id="drive-gear" class="gear">N</span></div>
      <div class="drive-chips">
        <div class="fuel-chip">Fuel: <span id="drive-fuel">0</span>%</div>
        <div class="fuel-chip">Body: <span id="drive-body">0</span>%</div>
        <div class="fuel-chip">Engine: <span id="drive-engine">0</span>%</div>
        <div class="fuel-chip"><span id="drive-lights-lbl">Lights OFF</span></div>
      </div>
      <div class="drive-hint">W/S drive · A/D steer · SPACE brake · F lights · G exit</div>
      <button id="btn-exit-drive" class="btn">Exit Drive (G)</button>
      <button id="btn-toggle-lights" class="btn ghost">Lights (F)</button>
    `;
    root.appendChild(this.el_drive);

    this._bind();
    this._refreshAll();
  }

  // ===================== events =====================
  _bind() {
    const g = this.game;
    const el = this.el_menu;
    el.querySelector('#btn-new').addEventListener('click', () => { g.startNewGame(); });
    el.querySelector('#btn-continue').addEventListener('click', () => { g.continueGame(); });
    el.querySelector('#btn-settings').addEventListener('click', () => this.togglePanel('settings'));
    el.querySelector('#btn-exit').addEventListener('click', () => { this.el_exit.classList.add('visible'); this.el_exit.querySelector('.modal')?.classList.add('visible'); });
    this.el_exit.querySelector('#btn-end-play').addEventListener('click', () => { this.el_exit.classList.remove('visible'); this.el_exit.querySelector('.modal')?.classList.remove('visible'); });

    this.el_settings.querySelector('#set-close').addEventListener('click', () => this.closePanel('settings'));
    this.el_settings.querySelector('#set-volume').addEventListener('input', (e) => { const v = e.target.value / 100; g.audio.setEnabled(v > 0); if (g.audio.master) g.audio.master.gain.value = v * 0.45; });
    const sens = this.el_settings.querySelector('#set-sensitivity');
    if (sens) {
      sens.value = String(Math.round((g.sensitivity ?? 0.9) * 100));
      sens.addEventListener('input', (e) => { g.setSensitivity?.(e.target.value / 100); });
    }
    const invert = this.el_settings.querySelector('#set-invert-y');
    if (invert) {
      invert.checked = !!g.invertY;
      invert.addEventListener('change', (e) => { g.setInvertY?.(e.target.checked); });
    }
    const flashRange = this.el_settings.querySelector('#set-flash-range');
    if (flashRange) {
      flashRange.value = String(Math.round(g.flashlightRange ?? 30));
      this.el_settings.querySelector('#set-flash-range-val').textContent = flashRange.value + 'm';
      flashRange.addEventListener('input', (e) => {
        g.setFlashlightRange?.(e.target.value);
        this.el_settings.querySelector('#set-flash-range-val').textContent = e.target.value + 'm';
      });
    }
    const flashIntensity = this.el_settings.querySelector('#set-flash-intensity');
    if (flashIntensity) {
      flashIntensity.value = String(Math.round(g.flashlightIntensity ?? 55));
      this.el_settings.querySelector('#set-flash-intensity-val').textContent = flashIntensity.value;
      flashIntensity.addEventListener('input', (e) => {
        g.setFlashlightIntensity?.(e.target.value);
        this.el_settings.querySelector('#set-flash-intensity-val').textContent = e.target.value;
      });
    }
    this.el_settings.querySelector('#set-quality').addEventListener('change', (e) => { g.setQuality?.(e.target.value); try { localStorage.setItem('ls_quality', e.target.value); } catch (e2) {} });
    this.el_settings.querySelector('#set-quality').value = this.game.quality || 'high';
    this.el_settings.querySelector('#set-hud').addEventListener('change', (e) => { this.el_hud.querySelector('#hud-hint').style.display = e.target.checked ? 'block' : 'none'; });

    this.el_pause.querySelector('#btn-resume').addEventListener('click', () => g.togglePause());
    this.el_pause.querySelector('#btn-save').addEventListener('click', () => { g.save('slot0'); g.showToast('Game saved', 'success'); });
    this.el_pause.querySelector('#btn-pause-settings').addEventListener('click', () => { this.togglePauseMenu?.(false); this.togglePanel('settings'); });
    this.el_pause.querySelector('#btn-quit').addEventListener('click', () => { g.togglePause(); g._showMainMenu(); });

    // inventory close
    this.el_inventory.querySelector('#inv-close').addEventListener('click', () => this.closePanel('inventory'));
    this.el_crafting.querySelector('#craft-close').addEventListener('click', () => this.closePanel('crafting'));
    this.el_shelter.querySelector('#shelter-close').addEventListener('click', () => this.closePanel('shelter'));
    this.el_vehicle.querySelector('#vehicle-close').addEventListener('click', () => this.closePanel('vehicle'));
    this.el_quests.querySelector('#quests-close').addEventListener('click', () => this.closePanel('quests'));
    this.el_map.querySelector('#map-close').addEventListener('click', () => this.closePanel('map'));
    this.el_map.querySelector('#map-reset')?.addEventListener('click', () => this._resetMapView());
    this._bindMapCanvas?.();
    this.el_drive.querySelector('#btn-exit-drive').addEventListener('click', () => g.toggleDrive());
    this.el_drive.querySelector('#btn-toggle-lights').addEventListener('click', () => { g.activeVehicle.toggleLights?.(); });
    this.el_end.querySelector('#btn-end-menu').addEventListener('click', () => { this.el_end.classList.remove('visible'); this.el_end.querySelector('.modal')?.classList.remove('visible'); this.game?._showMainMenu?.(); });

    // shelter actions
    this.el_shelter.querySelector('#btn-garden').addEventListener('click', () => {
      const r = g.plantGarden?.();
      if (r?.ok) g.showToast?.('Garden planted', 'success');
      else g.showToast?.(r?.reason || 'Could not plant', 'warn');
      this._refreshPanels();
    });

    // vehicle actions
    this.el_vehicle.querySelector('#btn-drive').addEventListener('click', () => g.toggleDrive());
    this.el_vehicle.querySelector('#btn-fill-fuel').addEventListener('click', () => {
      if (g.activeVehicle.fillFuel(g, 3)) { g.showToast('Fuel added', 'success'); this._refreshPanels(); }
      else g.showToast('No fuel in inventory', 'warn');
    });
  }

  // ===================== panels =====================
  togglePanel(name) {
    if (this.currentPanel === name) { this.closePanel(name); return; }
    const game = this.game;
    if (game) game._noRelock = true; // don't relock mid-switch
    // close any
    if (this.currentPanel) this.closePanel(this.currentPanel);
    const map = {
      inventory: this.el_inventory,
      crafting: this.el_crafting,
      shelter: this.el_shelter,
      vehicle: this.el_vehicle,
      quests: this.el_quests,
      map: this.el_map,
      settings: this.el_settings,
    };
    if (!map[name]) { if (game) game._noRelock = false; return; }
    this.currentPanel = name;
    map[name].classList.add('visible');
    map[name].querySelector('.modal')?.classList.add('visible');
    this._refreshPanels();
    this.game.input._panelOpen = true;
    if (game) { game._noRelock = false; game._releaseLock?.(); }
  }

  closePanel(name) {
    const map = {
      inventory: this.el_inventory, crafting: this.el_crafting, shelter: this.el_shelter,
      vehicle: this.el_vehicle, quests: this.el_quests, map: this.el_map, settings: this.el_settings,
    };
    if (name && map[name]) {
      map[name].classList.remove('visible');
      map[name].querySelector('.modal')?.classList.remove('visible');
    }
    this.currentPanel = null;
    this.game.input._panelOpen = false;
    if (!this.game._noRelock) this.game._maybeRelock?.();
  }

  closeAllPanels() {
    ['inventory','crafting','shelter','vehicle','quests','map','settings'].forEach(n => this.closePanel(n));
  }

  _refreshPanels() {
    this._renderInventory();
    this._renderCrafting();
    this._renderShelter();
    this._renderVehicle();
    this._renderQuests();
    this._renderMap();
    this._renderHUDStatic();
  }

  _refreshAll() { this._refreshPanels(); }

  // ===================== renderers =====================
  _renderInventory() {
    const grid = this.el_inventory.querySelector('#inv-grid');
    const detail = this.el_inventory.querySelector('#inv-detail');
    if (!grid) return;
    const inv = this.game.inventory;
    const cats = ['all', 'consumable', 'weapon', 'ammo', 'research', 'resource'];
    const catRow = this.el_inventory.querySelector('#inv-cats');
    if (catRow) {
      catRow.innerHTML = '';
      for (const c of cats) {
        const chip = document.createElement('button');
        chip.className = 'cat-chip' + (this._invFilter === c ? ' active' : '');
        chip.textContent = c === 'all' ? 'All' : c.charAt(0).toUpperCase() + c.slice(1);
        chip.addEventListener('click', () => { this._invFilter = c; this._renderInventory(); });
        catRow.appendChild(chip);
      }
    }
    grid.innerHTML = '';
    for (let i = 0; i < inv.slots.length; i++) {
      const s = inv.slots[i];
      const cell = document.createElement('button');
      cell.className = 'inv-cell' + (s ? ' filled' : '');
      if (s) {
        const def = ITEMS[s.item];
        let shown = true;
        if (this._invFilter === 'consumable') shown = !!def.use;
        else if (this._invFilter === 'weapon') shown = def.type === 'weapon';
        else if (this._invFilter === 'ammo') shown = def.type === 'ammo';
        else if (this._invFilter === 'research') shown = s.item === 'note';
        else if (this._invFilter === 'resource') shown = def.type === 'resource';
        if (!shown) continue;
        cell.innerHTML = `<span class="ic">${def.icon}</span><span class="cnt">${s.n}</span>`;
        cell.title = `${def.name} — ${def.desc}`;
        cell.addEventListener('click', () => this._onInvClick(s));
      } else {
        cell.disabled = true;
      }
      grid.appendChild(cell);
    }
    detail.innerHTML = `<div class="hint">Click an item to use / equip. Click empty space to nothing.</div>`;
  }

  _onInvClick(slot) {
    const g = this.game;
    const def = ITEMS[slot.item];
    if (!def) return;
    if (def.use) {
      // use it
      if (def.use.heal) g.player.heal(def.use.heal);
      if (def.use.hunger) g.player.hunger = Math.min(100, g.player.hunger + def.use.hunger);
      if (def.use.thirst) g.player.thirst = Math.min(100, g.player.thirst + def.use.thirst);
      g.inventory.remove(slot.item, 1);
      g.audio.play('refill');
      g.showToast(`Used ${def.name}`, 'success');
      this._refreshPanels();
      return;
    }
    if (def.type === 'weapon') {
      g.setWeapon(slot.item);
      g.showToast(`Equipped ${def.name}`, 'info');
      g.audio.play('ui');
      this._refreshPanels();
      return;
    }
    if (def.type === 'ammo') {
      g.showToast(`${def.name}: ${slot.n} rounds. Press F to fire.`, 'info');
      return;
    }
    if (slot.item === 'flashlight') {
      g.toggleFlashlight();
      this._refreshPanels();
      return;
    }
    g.showToast(`${def.name} — ${def.desc}`, 'info');
  }

  _renderCrafting() {
    const wrap = this.el_crafting.querySelector('#craft-list');
    if (!wrap) return;
    const g = this.game;
    const research = g.research?.level || 0;
    wrap.innerHTML = '';
    for (const r of RECIPES) {
      const needs = Object.entries(r.needs).map(([k, n]) => `${ITEMS[k]?.icon || ''} ${n}`).join('  ');
      const researchLock = (r.research || 0) > research;
      const workshopLock = !!r.workshop && (g.shelter?.stage?.('workshop') ?? 0) < 1;
      const can = !researchLock && !workshopLock && Object.entries(r.needs).every(([k, n]) => g.inventory.count(k) >= n);
      const row = document.createElement('div');
      row.className = 'craft-row' + (can ? '' : ' disabled');
      let badge = '';
      if (researchLock) badge = `<span class="requires">🔒 Research L${r.research}</span>`;
      else if (workshopLock) badge = `<span class="requires">🔒 Workshop</span>`;
      row.innerHTML = `<div class="cr-left"><span class="ic">${r.icon}</span><span class="cr-name">${r.name}</span>${badge}</div><div class="cr-needs">${needs}</div><button class="btn" ${can ? '' : 'disabled'}>Craft ${r.out.n > 1 ? `(×${r.out.n})` : ''}</button>`;
      const btn = row.querySelector('button');
      if (can) btn.addEventListener('click', () => {
        for (const [k, n] of Object.entries(r.needs)) g.inventory.remove(k, n);
        g.inventory.add(r.out.item, r.out.n);
        g.audio.play('craft');
        g.showToast(`Crafted ${r.name}`, 'success');
        this._refreshPanels();
      });
      else btn.addEventListener('click', () => {
        const missing = Object.entries(r.needs).filter(([k, n]) => g.inventory.count(k) < n).map(([k, n]) => `${ITEMS[k]?.name || k} ×${n - g.inventory.count(k)}`).join(', ');
        g.showToast?.(`Not enough: ${missing}`, 'warn');
        g.story?.fireDialogue?.(`shortage:${r.id || r.name}`, 'Mara', `We're short on ${missing}. Find more — the island provides.`, { repeat: false });
        g.audio?.play('ui');
      });
      wrap.appendChild(row);
    }
  }

  _renderShelter() {
    const wrap = this.el_shelter.querySelector('#shelter-list');
    if (!wrap) return;
    const g = this.game;
    const shelter = g.shelter;
    const it = g.inventory;
    wrap.innerHTML = '';

    for (const part of REPAIRS) {
      const st = shelter.stage(part.id);
      const total = part.stages.length;
      const done = st >= total;
      const next = shelter.nextStage(part.id);
      const can = !done && shelter.canRepair(part.id);
      const needRows = done ? '<span class="done-label">✓ Complete</span>' :
        Object.entries(next.needs).map(([k, n]) => {
          const have = it.count(k);
          const ok = have >= n;
          return `<span class="need ${ok ? 'ok' : 'short'}">${ITEMS[k]?.icon || ''} ${have}/${n}</span>`;
        }).join(' ');
      const row = document.createElement('div');
      row.className = 'craft-row' + (done ? ' done' : (can ? '' : ' disabled'));
      const progress = '●'.repeat(st) + '○'.repeat(Math.max(0, total - st));
      row.innerHTML = `
        <div class="cr-left">
          <span class="ic">${done ? '✓' : part.icon}</span>
          <div class="cr-info">
            <span class="cr-name">${part.name}</span>
            <span class="cr-stage">${shelter.stageName(part.id)} <span class="dots">${progress}</span></span>
          </div>
        </div>
        <div class="cr-needs">${done ? '' : `<span class="next-stage">Next: ${next.name}</span><br>${needRows}`}</div>
        <button class="btn" ${done || !can ? 'disabled' : ''}>${done ? 'Done' : 'Repair'}</button>`;
      const btn = row.querySelector('button');
      if (!done && can) btn.addEventListener('click', () => {
        const r = shelter.repair(part.id);
        if (r.ok) {
          g.audio.play('upgrade');
          g.showToast(`Repaired: ${part.name} → ${r.next}`, 'success');
        } else {
          g.showToast(r.reason || 'Cannot repair', 'warn');
        }
        this._refreshPanels();
      });
      wrap.appendChild(row);
    }

    // progress bar
    const fill = this.el_shelter.querySelector('#shelter-progress-fill');
    const text = this.el_shelter.querySelector('#shelter-progress-text');
    if (fill && text) {
      const { done, total } = shelter.allgetherDone();
      const pct = total ? Math.round((done / total) * 100) : 0;
      fill.style.width = pct + '%';
      text.textContent = `${done}/${total} repairs (${pct}%)`;
    }

    const gardenBtn = this.el_shelter.querySelector('#btn-garden');
    if (gardenBtn) gardenBtn.disabled = g.shelter.garden;
  }

  _renderVehicle() {
    const wrap = this.el_vehicle.querySelector('#van-status');
    const kindEl = this.el_vehicle.querySelector('#van-kind');
    if (kindEl) {
      const k = this.game.activeVehicle.kind;
      kindEl.textContent = k === 'pickup' ? 'Pickup Truck' : (k === 'tank' ? 'Recon Tank' : 'Van');
    }
    const repairs = this.el_vehicle.querySelector('#van-repairs');
    if (!wrap || !repairs) return;
    const g = this.game;
    const v = g.activeVehicle;
    const isTank = v.kind === 'tank';
    const tracksLabel = isTank ? 'Tracks' : 'Tires';
    const tracksNeeds = isTank ? '4 plastic' : '2 plastic';
    const bodyNeeds = isTank ? '5 metal, 3 plastic' : '4 metal, 2 plastic';
    const engNeeds = isTank ? '5 metal, 2 circuit, 2 battery' : '4 metal, 1 circuit, 1 battery';
    const fuelNeeds = isTank ? '3 metal, 4 fuel' : '2 metal, 3 fuel';
    wrap.innerHTML = `
      <div class="van-row"><span>Engine</span><div class="bar health"><div class="fill" style="width:${v.engine}%"></div></div><span>${Math.round(v.engine)}</span></div>
      <div class="van-row"><span>Body</span><div class="bar hunger"><div class="fill" style="width:${v.body}%"></div></div><span>${Math.round(v.body)}</span></div>
      <div class="van-row"><span>${tracksLabel}</span><div class="bar thirst"><div class="fill" style="width:${v.tires}%"></div></div><span>${Math.round(v.tires)}</span></div>
      <div class="van-row"><span>Fuel</span><div class="bar stamina"><div class="fill" style="width:${v.fuel}%"></div></div><span>${Math.round(v.fuel)}</span></div>
    `;
    repairs.innerHTML = '';
    const repairItems = [
      { id: 'body',   label: `Body (${bodyNeeds})` },
      { id: 'engine', label: `Engine (${engNeeds})` },
      { id: 'tires',  label: `${tracksLabel} (${tracksNeeds})` },
      { id: 'fuel',   label: `Fuel Tank (${fuelNeeds})` },
    ];
    for (const r of repairItems) {
      const row = document.createElement('div');
      row.className = 'craft-row';
      const can = v[r.id === 'body' ? 'body' : r.id === 'engine' ? 'engine' : r.id === 'tires' ? 'tires' : 'fuel'] < 100;
      row.innerHTML = `<div class="cr-left"><span class="ic">🔧</span><span class="cr-name">${r.label}</span></div><button class="btn" ${can ? '' : 'disabled'}>Repair</button>`;
      row.querySelector('button').addEventListener('click', () => {
        if (g.activeVehicle.repair(g, r.id)) { g.showToast(`Repaired: ${r.id}`, 'success'); g.audio.play('upgrade'); }
        else g.showToast('Not enough parts', 'warn');
        this._refreshPanels();
      });
      repairs.appendChild(row);
    }
    if (!v.driving && v.isRepairable() && !v.repaired) {
      v.repaired = true;
      g.showToast(`${v.kind.charAt(0).toUpperCase() + v.kind.slice(1)} is repaired — press G to drive!`, 'success');
    }
  }

  _renderQuests() {
    const list = this.el_quests.querySelector('#quest-list');
    if (!list) return;
    const g = this.game;
    list.innerHTML = '';
    // story strip (chapter, discovery progress, key assets)
    const strip = this.el_quests.querySelector('#quest-story');
    const story = g.story;
    if (strip && story) {
      const ch = story.currentChapter();
      const total = story.ZONE_META?.length || 9;
      const disc = story.discovered?.size || 0;
      const shelterStages = g.shelter?.doneRepairs?.() || 0;
      strip.innerHTML = `
        <div class="story-row"><span>📖 Chapter ${ch?.n ?? '—'} — ${ch?.title ?? '—'}</span><span>${disc}/${total} zones discovered</span></div>
        <div class="story-row muted"><span>🏘 Shelter repairs: ${shelterStages}</span><span>✅ Quests complete: ${g.quests.complete.length}</span></div>`;
    }
    const byMain = g.quests.quests.filter(q => q.main);
    const bySide = g.quests.quests.filter(q => !q.main);
    const section = (title, quests) => {
      const h = document.createElement('h3'); h.textContent = title; list.appendChild(h);
      for (const q of quests) {
        const row = document.createElement('div');
        row.className = 'quest-row ' + q.state;
        const status = q.state === 'complete' ? '✅' : q.state === 'active' ? '▶' : '○';
        const objText = q.objectives.map((o, i) => `${o.text} (${q.progress[i]}/${o.target})`).join('<br>');
        row.innerHTML = `<span class="q-status">${status}</span><div><b>${q.title}</b><div class="q-obj">${objText || q.text}</div></div>`;
        list.appendChild(row);
      }
    };
    section('Main Story', byMain);
    section('Side Missions', bySide);
  }

  // ---------- map canvas interactions ----------
  _bindMapCanvas() {
    const canvas = this.el_map?.querySelector('#big-map');
    if (!canvas || canvas._mapBound) return;
    canvas._mapBound = true;
    canvas.style.touchAction = 'none';
    const rectOf = () => canvas.getBoundingClientRect();
    let dragging = false, dragMoved = 0, startX = 0, startY = 0, startOx = 0, startOy = 0;

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = rectOf();
      const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
      const my = (e.clientY - rect.top) * (canvas.height / rect.height);
      this._mapZoomAt(mx, my, e.deltaY < 0 ? 1 : -1);
    }, { passive: false });

    canvas.addEventListener('pointerdown', (e) => {
      dragging = true; dragMoved = 0;
      startX = e.clientX; startY = e.clientY;
      const view = this._mapView || (this._mapView = { zoom: 1, ox: 0, oy: 0 });
      startOx = view.ox; startOy = view.oy;
      try { canvas.setPointerCapture?.(e.pointerId); } catch (err) {}
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const rect = rectOf();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const dx = (e.clientX - startX) * scaleX;
      const dy = (e.clientY - startY) * scaleY;
      dragMoved = Math.max(dragMoved, Math.abs(e.clientX - startX) + Math.abs(e.clientY - startY));
      const view = this._mapView || (this._mapView = { zoom: 1, ox: 0, oy: 0 });
      view.ox = startOx + dx; view.oy = startOy + dy;
      this._renderMap();
    });

    canvas.addEventListener('pointerup', (e) => {
      if (!dragging) return;
      dragging = false;
      if (dragMoved > 6) return; // a drag, not a click
      const rect = rectOf();
      const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
      const my = (e.clientY - rect.top) * (canvas.height / rect.height);
      this._mapClickAt(mx, my);
    });

    canvas.addEventListener('pointerleave', () => { dragging = false; });
  }

  _renderMap() {
    const canvas = this.el_map?.querySelector('#big-map');
    if (!canvas) return;
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    const g = this.game;
    const view = this._mapView || (this._mapView = { zoom: 1, ox: 0, oy: 0 });
    const unit = (w * 0.4 / 100) * view.zoom; // px per world unit
    const cx = w / 2 + view.ox, cy = h / 2 + view.oy;
    const toX = (wx) => cx + wx * unit;
    const toY = (wz) => cy + wz * unit;
    const worldAt = (mx, my) => ({ x: (mx - cx) / unit, z: (my - cy) / unit });

    // ---- bg / ocean / island ----
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#10202f';
    ctx.fillRect(0, 0, w, h);
    // subtle grid
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= w; gx += unit * 25) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
    for (let gy = 0; gy <= h; gy += unit * 25) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }
    // ocean ring
    ctx.fillStyle = '#16303e';
    ctx.beginPath(); ctx.arc(cx, cy, 96 * unit * 1.18, 0, Math.PI * 2); ctx.fill();
    // island
    ctx.fillStyle = '#2e3b28';
    ctx.beginPath(); ctx.arc(cx, cy, 96 * unit, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5a6a4a';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 96 * unit, 0, Math.PI * 2); ctx.stroke();

    // ---- discovered zones (unexplored stay hidden) ----
    const meta = (g?.story?.ZONE_META) || [];
    const discovered = g?.story?.discovered || new Set();
    const selected = this._selectedZone;
    const selectedMeta = meta.find(z => z.id === selected);
    for (const z of meta) {
      if (!discovered.has(z.id)) continue; // unexplored zones are hidden
      const x = toX(z.cx), y = toY(z.cz), r = z.r * unit;
      const isSel = z.id === selected;
      const col = z.color ?? 0x6b7a8a;
      ctx.fillStyle = 'rgba(' + (col >> 16 & 0xff) + ',' + (col >> 8 & 0xff) + ',' + (col & 0xff) + ',' + (isSel ? '0.62' : '0.42') + ')';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = isSel ? '#ffe08a' : 'rgba(255,224,138,0.65)';
      ctx.lineWidth = isSel ? 3 : 1.5;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      // icon + name (name only when zoomed enough or selected)
      const showLabel = isSel || view.zoom >= 0.85 || (unit * z.r) > 34;
      ctx.textAlign = 'center';
      if (showLabel && z.icon) {
        ctx.font = Math.round(Math.min(18, Math.max(12, r * 0.4))) + 'px sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(z.icon, x, y - 2);
      }
      if (showLabel) {
        ctx.font = 'bold 10px sans-serif';
        ctx.fillStyle = '#fff';
        ctx.fillText(z.name, x, y + (z.icon ? 14 : 0));
      }
    }

    // shelter marker (home)
    const shelter = meta.find(z => z.id === 'shelter') || { cx: 0, cz: 6, name: 'Raven Mansion' };
    const sx = toX(shelter.cx), sy = toY(shelter.cz);
    ctx.textAlign = 'center';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('⌂ HOME', sx, sy + 14);

    // ---- vehicles ----
    const vehicles = [g?.van, g?.pickup, g?.tank].filter(Boolean);
    for (const v of vehicles) {
      const x = toX(v.x), y = toY(v.z);
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#241f10';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.stroke();
      // direction tick
      ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(v.yaw) * 9, y + Math.cos(v.yaw) * 9); ctx.stroke();
      ctx.font = '8px sans-serif'; ctx.fillStyle = '#ffe9b0';
      ctx.fillText(v.kind === 'tank' ? 'T' : v.kind === 'pickup' ? 'P' : 'V', x, y - 7);
    }

    // ---- player (or active vehicle when driving) ----
    const driving = !!(g?.activeVehicle?.driving);
    const p = driving ? g.activeVehicle : (g?.player ? { x: g.player.pos.x, z: g.player.pos.z, yaw: g.player.yaw } : null);
    if (p) {
      const x = toX(p.x), y = toY(p.z);
      // direction arrow
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI - p.yaw);
      ctx.fillStyle = '#ffcc44';
      ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 5); ctx.lineTo(0, 1.5); ctx.lineTo(-6, 5); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffcc44'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.stroke();
    }

    // ---- compass / labels ----
    ctx.textAlign = 'left';
    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#8aa0b8';
    ctx.fillText('↑ N', 8, 16);
    ctx.textAlign = 'right';
    ctx.fillText('Raven Island · 9 zones', w - 8, h - 8);

    // store the mapping for click handling
    this._mapScreen = { cx, cy, unit, toX, toY, worldAt, w, h };
    this._renderMapSide?.(g, discovered, meta);
  }

  _renderMapSide(g, discovered, meta) {
    // (info + missions stay in DOM; canvas purely shows the world)
    this._updateMapInfo(this._selectedZone, g, discovered, meta);
  }

  // ---------- map interaction: info card + mission list ----------
  _updateMapInfo(zoneId, g, discovered, meta) {
    const el = this.el_map?.querySelector('#map-zone-info');
    if (!el) return;
    g = g || this.game;
    discovered = discovered || g?.story?.discovered || new Set();
    meta = meta || (g?.story?.ZONE_META) || [];
    if (!zoneId) {
      const total = meta.length, found = [...discovered].filter(id => meta.some(z => z.id === id)).length;
      const active = (g?.quests?.quests || []).filter(q => q.state === 'active').length;
      el.innerHTML = `<b>Raven Island</b><br><span class="mz-dim">${found}/${total} zones discovered · ${active} active missions</span><br><span class="mz-dim">Click a discovered zone to see its details.</span>`;
    } else {
      const z = meta.find(zz => zz.id === zoneId);
      if (!z) { el.textContent = ''; }
      else {
        const status = discovered.has(z.id) ? 'Discovered ✓' : '?';
        el.innerHTML = `<div class="mz-icon">${z.icon || '📍'}</div><b>${z.name}</b><div class="mz-status">${status}</div><div class="mz-meta">x: ${Math.round(z.cx)} · z: ${Math.round(z.cz)} · r: ${z.r}u</div>`;
      }
    }

    // missions
    const missionsEl = this.el_map?.querySelector('#map-missions');
    if (!missionsEl) return;
    const quests = g?.quests?.quests || [];
    const active = quests.filter(q => q.state === 'active');
    const done = quests.filter(q => q.state === 'complete');
    const avail = quests.filter(q => q.state === 'available');
    const row = (q, cls, label) => `<div class="m-row ${cls}"><span>${label}</span><span>${q.title}</span></div>`;
    missionsEl.innerHTML =
      active.map(q => row(q, 'm-active', '●')).join('') +
      done.map(q => row(q, 'm-done', '✓')).join('') +
      avail.map(q => row(q, 'm-avail', '○')).join('') ||
      '<div class="mz-dim">No missions yet.</div>';
  }

  _setMapSelection(zoneId) {
    this._selectedZone = zoneId || null;
    this._renderMap();
  }

  // called by canvas events
  _mapClickAt(mx, my) {
    const g = this.game;
    const discovered = g?.story?.discovered || new Set();
    const meta = g?.story?.ZONE_META || [];
    const world = this._mapScreen?.worldAt?.(mx, my);
    if (!world) { this._setMapSelection(null); return; }
    for (const z of meta) {
      if (!discovered.has(z.id)) continue; // unexplored zones are not clickable
      const d = Math.hypot(world.x - z.cx, world.z - z.cz);
      if (d < z.r) { this._setMapSelection(z.id); return; }
    }
    this._setMapSelection(null);
  }

  _mapZoomAt(mx, my, direction) {
    // direction: +1 zoom in, -1 zoom out
    const view = this._mapView || (this._mapView = { zoom: 1, ox: 0, oy: 0 });
    const scale = direction > 0 ? 1.16 : 0.86;
    const newZoom = Math.min(3.2, Math.max(0.55, view.zoom * scale));
    if (newZoom === view.zoom) return;
    const screens = this._mapScreen;
    const w = screens?.w || 560, h = screens?.h || 420;
    const s = newZoom / view.zoom;
    // keep the world point under the cursor fixed
    view.ox = (mx - w / 2) * (1 - s) + view.ox * s;
    view.oy = (my - h / 2) * (1 - s) + view.oy * s;
    view.zoom = newZoom;
    this._renderMap();
  }

  _mapDragPan(dx, dy) {
    const view = this._mapView || (this._mapView = { zoom: 1, ox: 0, oy: 0 });
    view.ox += dx; view.oy += dy;
    this._renderMap();
  }

  _resetMapView() {
    this._mapView = { zoom: 1, ox: 0, oy: 0 };
    this._selectedZone = null;
    this._renderMap();
  }

  _zones() {
    const story = this.game?.story;
    if (story && story.ZONE_META) return story.ZONE_META;
    // fallback config-driven zones
    return this._zones || (this._zones = [
      { id:'shelter', name:'Raven Mansion', cx:0, cz:6, r:26, color:0x6b7a8a },
      { id:'city', name:'Kestrel Crossing', cx:-46, cz:-6, r:30, color:0x707a86 },
      { id:'forest', name:'Whisperwood', cx:-16, cz:-42, r:34, color:0x3f6a44 },
      { id:'industrial', name:'Ashford Yards', cx:44, cz:-14, r:30, color:0x6b655c },
      { id:'barracks', name:'Raven Barracks', cx:30, cz:38, r:28, color:0x5d6b52 },
      { id:'beach', name:'Driftline Docks', cx:-40, cz:46, r:30, color:0x8a6f52 },
      { id:'hotel', name:'Coral Hotel', cx:-32, cz:40, r:18, color:0x8a6f8a },
      { id:'research', name:'Research Center', cx:62, cz:-14, r:18, color:0x4a5a6a },
      { id:'airport', name:'Raven Field Airport', cx:6, cz:-58, r:40, color:0x5f6d77 },
    ]);
  }

  _zoneImports() {
    return { ZONES: this._zones() };
  }

  _updateWeaponChip(game) {
    const chip = this.el_hud.querySelector('#weapon-chip');
    if (!chip) return;
    const c = game.combat;
    const weaponName = c.activeWeapon;
    const isGun = c.isGun();
    const icon = weaponName === 'pistol' ? '🔫' : weaponName === 'rifle' ? '🎯' : weaponName === 'melee' ? '🏏' : weaponName === 'axe' ? '🪓' : '🔪';
    const label = weaponName === 'pistol' ? 'Sidearm' : weaponName === 'rifle' ? 'Rifle' : weaponName === 'melee' ? 'Club' : weaponName === 'axe' ? 'Axe' : 'Knife';
    chip.querySelector('.icon').textContent = icon;
    chip.querySelector('.name').textContent = label;
    const reserve = game.inventory.count('ammo');
    chip.querySelector('.ammo').textContent = isGun ? `${c.mag} / ${c.magSize()}  (R: ${reserve})` : '—';
    // gear chip: flashlight state
    const gear = this.el_hud.querySelector('#gear-flashlight');
    if (gear) gear.textContent = game.player.flashlightOn ? 'Flashlight ON' : 'Flashlight OFF';
  }

  _renderHUDStatic() {
    this._updateWeaponChip(this.game);
    // companion card
    const card = this.el_hud.querySelector('#companion-card');
    card.innerHTML = this.game.companions.companions.map(c => {
      const status = c.down ? '💀' : '✔';
      return `<div class="comp"><span>${status}</span><span class="c-name">${c.def.name}</span><span class="c-role">${c.def.role}</span><span class="c-hp">${Math.round(c.hp)}/${c.maxHp}</span></div>`;
    }).join('');
  }

  // HUD refresh each frame (called by game)
  updateHUD(game) {
    this._updateWeaponChip(game);
    const p = game.player;
    // bars
    this.el_hud.querySelector('#bar-health').style.width = `${p.health}%`;
    this.el_hud.querySelector('#val-health').textContent = fmt(p.health);
    this.el_hud.querySelector('#bar-hunger').style.width = `${p.hunger}%`;
    this.el_hud.querySelector('#val-hunger').textContent = fmt(p.hunger);
    this.el_hud.querySelector('#bar-thirst').style.width = `${p.thirst}%`;
    this.el_hud.querySelector('#val-thirst').textContent = fmt(p.thirst);
    this.el_hud.querySelector('#bar-stamina').style.width = `${p.stamina}%`;
    this.el_hud.querySelector('#val-stamina').textContent = fmt(p.stamina);
    // day/night
    const isNight = game.isNight();
    this.el_hud.querySelector('#day-night').textContent = isNight ? '🌙 Night' : (p.hunger < 25 ? '☀ Day (low food)' : '☀ Day');
    // siege indicator
    const siegeEl = this.el_hud.querySelector('#hud-siege');
    if (siegeEl) siegeEl.style.display = game.siegeState?.active ? 'block' : 'none';
    // vignette at low HP
    this.el_vignette.style.opacity = p.health < 35 ? String(0.8 - p.health / 50) : '0';
    this._updateDriveHUD(game);
    // quest tracker
    this._updateQuestTracker(game);
    // minimap
    this._drawMinimap(game);
    // live re-render of the big map while its panel is open (dynamic map)
    // throttled so innerHTML does not churn every frame
    const now = performance.now();
    if (this.currentPanel === 'map' && now - (this._mapRenderT || 0) > 120) {
      this._mapRenderT = now;
      this._renderMap();
    }
  }

  _updateQuestTracker(game) {
    const el = this.el_hud.querySelector('#quest-current');
    const prog = this.el_hud.querySelector('#quest-progress');
    // first active main quest
    const q = game.quests.quests.find(q => q.main && q.state === 'active');
    if (!q) {
      el.textContent = '— All main missions complete —';
      prog.textContent = '';
      return;
    }
    el.textContent = q.title;
    const obj = q.objectives.find((o, i) => q.progress[i] < o.target);
    if (obj) {
      const idx = q.objectives.indexOf(obj);
      prog.textContent = `${obj.text}  (${q.progress[idx]}/${obj.target})`;
    } else {
      prog.textContent = '— complete —';
    }
  }

  _drawMinimap(game) {
    const c = this.minimap;
    if (!c) return;
    const ctx = c.getContext && c.getContext('2d');
    if (!ctx) return;
    const W = c.width, H = c.height;
    ctx.clearRect(0, 0, W, H);
    // ocean ring
    ctx.fillStyle = '#16303e';
    ctx.beginPath(); ctx.arc(W/2, H/2, W*0.49, 0, Math.PI*2); ctx.fill();
    // island
    ctx.fillStyle = '#2e3b28';
    ctx.beginPath(); ctx.arc(W/2, H/2, W*0.40, 0, Math.PI*2); ctx.fill();
    // zones
    const zones = this._zoneImports().ZONES;
    const discovered = game.story?.discovered || new Set();
    for (const z of zones) {
      const x = W/2 + (z.cx / 100) * (W * 0.40);
      const y = H/2 + (z.cz / 100) * (H * 0.40);
      const r = (z.r / 100) * (W * 0.40);
      ctx.fillStyle = 'rgba(' + (z.color >> 16 & 0xff) + ',' + (z.color >> 8 & 0xff) + ',' + (z.color & 0xff) + ',' + (discovered.has(z.id) ? '0.6' : '0.18') + ')';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill();
      if (!discovered.has(z.id)) { ctx.strokeStyle = 'rgba(140,150,160,0.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.stroke(); }
    }
    // vehicles
    for (const v of [game.van, game.pickup, game.tank].filter(Boolean)) {
      const x = W/2 + (v.x / 100) * (W * 0.40);
      const y = H/2 + (v.z / 100) * (H * 0.40);
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI*2); ctx.fill();
    }
    // shelter marker
    const sx = W/2 + (0 / 100) * (W * 0.40), sy = H/2 + (6 / 100) * (H * 0.40);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, Math.PI*2); ctx.fill();
    // zombies
    ctx.fillStyle = '#ff5a4a';
    for (const z of game.zombies.zombies) {
      if (z.dead) continue;
      const x = W/2 + (z.x / 100) * (W * 0.40);
      const y = H/2 + (z.z / 100) * (H * 0.40);
      ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI*2); ctx.fill();
    }
    // player
    const p = game.activeVehicle.driving ? game.activeVehicle : game.player;
    const x = W/2 + (p.x / 100) * (W * 0.40);
    const y = H/2 + (p.z / 100) * (H * 0.40);
    // direction wedge
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI - (p.yaw ?? 0));
    ctx.fillStyle = '#ffcc44';
    ctx.beginPath(); ctx.moveTo(0, -8.5); ctx.lineTo(4.5, 3.5); ctx.lineTo(0, 1.2); ctx.lineTo(-4.5, 3.5); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = '#ffcc44'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI*2); ctx.stroke();
  }

  // ===================== state updates from game =====================
  // center-screen interaction indicator — only when something is in range
  setInteractPrompt(descriptor) {
    if (!this.el_interact) return;
    if (!descriptor) { this.el_interact.classList.remove('visible'); return; }
    const lbl = this.el_interact.querySelector('.i-label');
    if (lbl) lbl.textContent = descriptor.label || 'interact';
    this.el_interact.classList.add('visible');
  }

  showHUD(visible = true) {
    this.el_hud.style.display = visible ? 'block' : 'none';
    this.el_crosshair.style.display = visible ? 'flex' : 'none';
    if (!visible) this.closeAllPanels();
  }

  togglePauseMenu(paused) {
    this.el_pause.classList.toggle('visible', paused);
    this.el_pause.querySelector('.modal')?.classList.toggle('visible', paused);
    if (paused) this.closeAllPanels();
  }

  showToast(text, kind = 'info') {
    const t = document.createElement('div');
    t.className = 'toast ' + kind;
    t.textContent = text;
    this.el_toasts.appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 500); }, 2400);
  }

  showHitMarker() {
    this.el_hitmarker.classList.remove('show');
    void this.el_hitmarker.offsetWidth;
    this.el_hitmarker.classList.add('show');
  }

  flashDamage() {
    this.el_flash.classList.remove('flash');
    void this.el_flash.offsetWidth;
    this.el_flash.classList.add('flash');
  }

  showDriveHUD(visible) {
    this.el_drive.classList.toggle('visible', visible);
  }

  _updateDriveHUD(game) {
    if (!this.el_drive || this.el_drive.classList.contains('visible') === false) return;
    const v = game.activeVehicle;
    if (!v) return;
    const speedEl = this.el_drive.querySelector('#drive-speed');
    const gearEl = this.el_drive.querySelector('#drive-gear');
    const fuelEl = this.el_drive.querySelector('#drive-fuel');
    const bodyEl = this.el_drive.querySelector('#drive-body');
    const engEl = this.el_drive.querySelector('#drive-engine');
    const lightsEl = this.el_drive.querySelector('#drive-lights-lbl');
    if (speedEl) speedEl.textContent = Math.round(Math.abs(v.speed) * 6);
    if (gearEl) gearEl.textContent = v.gear ?? 'N';
    if (fuelEl) fuelEl.textContent = Math.round(v.fuel);
    if (bodyEl) bodyEl.textContent = Math.round(v.body);
    if (engEl) engEl.textContent = Math.round(v.engine);
    if (lightsEl) lightsEl.textContent = v.lightsOn ? 'Lights ON' : 'Lights OFF';
  }

  showEndScreen(title, won) {
    this.el_end.querySelector('#end-title').textContent = title;
    this.el_end.querySelector('#end-detail').textContent = won ? 'You made it out of Raven Island. The island stays — but you are free.' : 'The darkness took you. The island remembers.';
    this.el_end.classList.add('visible');
    this.el_end.querySelector('.modal')?.classList.add('visible');
  }

  // ===================== main menu / intro =====================
  showMainMenu(game, hasSave) {
    if (!game) {
      this.el_menu.classList.remove('visible');
      this.el_intro.classList.remove('visible');
      return;
    }
    this.el_menu.classList.add('visible');
    this.el_intro.classList.remove('visible');
    this.el_menu.querySelector('#btn-continue').disabled = !hasSave;
    this.el_menu.querySelector('#btn-continue').textContent = hasSave ? 'Continue' : 'Continue (no save)';
  }

  showIntroOverlay(title) {
    this.el_intro.classList.add('visible');
    this.el_intro.querySelector('#intro-title').textContent = title;
  }

  showIntroDialogue(idx, text) {
    this.el_intro.classList.add('visible');
    this.el_intro.querySelector('#intro-dialogue').textContent = text;
  }

  hideIntro() {
    this.el_intro.classList.remove('visible');
  }

  showDialogue(speaker, text, opts = {}) {
    if (!this.el_dialogue) return;
    const d = this.el_dialogue;
    d.querySelector('#dialogue-speaker').textContent = speaker;
    d.querySelector('#dialogue-line').textContent = text;
    d.classList.add('visible');
    this._dialogueT = 0;
    d._autohide = opts.duration ?? 5.5;
  }

  hideDialogue() {
    this.el_dialogue?.classList.remove('visible');
  }

  update(dt) {
    if (this.el_dialogue && this.el_dialogue.classList.contains('visible')) {
      this._dialogueT = (this._dialogueT || 0) + dt;
      if (this._dialogueT >= (this.el_dialogue._autohide || 5)) this.hideDialogue();
    }
  }

  showChapterBanner(title, text, duration = 4.2) {
    if (!this.el_banner) return;
    this.el_banner.querySelector('#banner-kicker').textContent = 'CHAPTER';
    this.el_banner.querySelector('#banner-title').textContent = title;
    this.el_banner.querySelector('#banner-text').textContent = text || '';
    this.el_banner.classList.add('visible');
    // reset animation
    const el = this.el_banner;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    this._bannerT = 0;
    this.el_banner._autohide = duration;
  }

  updateBanner(dt) {
    if (this.el_banner && this.el_banner.classList.contains('visible')) {
      this._bannerT = (this._bannerT || 0) + dt;
      if (this._bannerT >= (this.el_banner._autohide || 4)) this.el_banner.classList.remove('visible');
    }
  }

  // escape cinematic: overlay with live line + animated plane progress
  startEscape(lines = []) {
    if (!this.el_escape) return;
    this.el_escape.classList.add('visible');
    this._escapeStage = -1;
    this._escapeT = 0;
    this._escapeLines = lines;
  }

  updateEscape(dt) {
    if (!this.el_escape || !this.el_escape.classList.contains('visible')) return false;
    this._escapeT = (this._escapeT || 0) + dt;
    const lines = this._escapeLines || [];
    const stageLen = 2.4;
    const stage = Math.floor(this._escapeT / stageLen);
    if (stage >= lines.length) {
      this.hideEscape();
      return true;  // finished
    }
    const line = lines[stage];
    const el = this.el_escape.querySelector('#escape-line');
    if (el && el.textContent !== line) el.textContent = line;
    return false;
  }

  hideEscape() {
    this.el_escape?.classList.remove('visible');
  }

  // ===================== resize =====================
  resizeMinimap() {
    // nothing (fixed size)
  }
}
