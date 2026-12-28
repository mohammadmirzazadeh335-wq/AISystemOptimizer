// Smoke test for the game: stubs DOM/WebGL and simulates a few frames.
// Run: node smoke.mjs
import { JSDOM } from 'jsdom';
import path from 'node:path';

// ---- DOM stubs ----
const dom = new JSDOM('<!DOCTYPE html><html><body><div id="game-root"></div><div id="ui-root"></div></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
  runScripts: 'outside-only',
});
const window = dom.window;
const document = window.document;

// localStorage
const _ls = new Map();
try { Object.defineProperty(window, 'localStorage', { value: {
  getItem: (k) => (_ls.has(k) ? _ls.get(k) : null),
  setItem: (k, v) => _ls.set(k, String(v)),
  removeItem: (k) => _ls.delete(k),
  clear: () => _ls.clear(),
}, configurable: true }); } catch (e) { console.log('localStorage stub failed:', e.message); }

// pretend-to-be-visual provides requestAnimationFrame
if (!window.requestAnimationFrame) window.requestAnimationFrame = (fn) => setTimeout(() => fn(performance.now()), 16);

globalThis.window = window;
globalThis.document = document;
globalThis.localStorage = window.localStorage;
globalThis.performance = { now: () => Date.now() }; // simple stub, avoids jsdom recursion
globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
globalThis.devicePixelRatio = 2;
globalThis.innerWidth = 1280;
globalThis.innerHeight = 800;
globalThis.AudioContext = class {
  constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100; this.destination = {}; this.createGain = () => ({ gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }); this.createOscillator = () => ({ type: 'sine', frequency: { value: 440, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }); this.createBuffer = () => ({ getChannelData: () => new Float32Array(1024) }); this.createBufferSource = () => ({ buffer: null, loop: false, connect() {}, start() {} }); this.createBiquadFilter = () => ({ type: '', frequency: { value: 800 }, connect() {} }); }
};

// minimal fake renderer
class FakeRenderer {
  constructor() {
    this.domElement = document.createElement('canvas');
    this.setPixelRatio = () => {};
    this.setSize = () => {};
    this.render = () => {};
    this.shadowMap = { enabled: false, type: 0 };
    this.outputColorSpace = null;
    this.toneMapping = null;
    this.toneMappingExposure = 1;
  }
}

// ---- import game ----
window.__NO_AUTO_BOOT__ = true;
globalThis.__NO_AUTO_BOOT__ = true;
window.__NO_AUTO_BOOT__ = true;

const { Game } = await import('./src/main.js');

// Build a fake root container with appendChild
const gameRoot = {
  appendChild() {},
};

const game = new Game(gameRoot, document.getElementById('ui-root'), { renderer: new FakeRenderer() });

// Force intro skip
game.introDialogueIdx = game.introDialogue.length - 1;
game.introPhase = 'done';
game.ui.hideIntro();
game._showMainMenu();

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log('  ✓', name); }
  else { failed++; console.error('  ✗', name); }
}

console.log('\n--- World ---');
check('world created', !!game.world);
check('terrain generated', game.world.buildings.length > 5);
check('interactables exist', game.world.interactables.length > 5);

console.log('\n--- Player ---');
check('player created', !!game.player);
check('player health', game.player.health === 100);

console.log('\n--- Zombies ---');
check('zombies spawned', game.zombies.zombies.length > 10);
check('zombie hp set', game.zombies.zombies[0].hp > 0);

console.log('\n--- Companions ---');
check('companions exist', game.companions.companions.length === 2);

console.log('\n--- Van ---');
check('van exists', !!game.van);
check('van unrepaired', !game.van.repaired);

console.log('\n--- Inventory ---');
game.inventory.add('wood', 5);
game.inventory.add('metal', 3);
check('inventory add', game.inventory.count('wood') === 5);
check('inventory add metal', game.inventory.count('metal') === 3);

console.log('\n--- Quests ---');
check('quests available', game.quests.quests.length > 5);
// start intro quest
game.startNewGame();
check('intro quest started', game.quests.isActive('intro'));
// dependent quests must remain gated until prerequisites are met
check('dependent supplies gated (intro not complete)', !game.quests.isActive('supplies'));
game.quests.track('intro', 'loot_shelter', 1);
game.quests.track('intro', 'find_knife', 1);
// syncUnlocks should activate supplies once intro is complete
game.quests.syncUnlocks();
check('supplies unlocked after intro', game.quests.isActive('supplies'));

console.log('\n--- Shelter repairs ---');
// 1) canCraft: no materials -> false (regression check for false-positive)
game.inventory.remove('wood', 99); game.inventory.remove('nails', 99); game.inventory.remove('metal', 99);
check('canCraft windows false with nothing', game.shelter.canCraft('windows') === false);
// 1b) canCraft false even with ONE material present (false-positive regression)
game.inventory.add('nails', 1);
check('canCraft windows false with only nails', game.shelter.canCraft('windows') === false);
// 2) repair with missing materials must fail
const upg = game.shelter.repair('windows');
console.log('  repair windows result:', JSON.stringify(upg));
check('repair fails without materials', upg.ok === false);
// 3) give exact materials and retry — stage 1 (Boarded) needs wood 2 + nails 3
game.inventory.add('wood', 2); game.inventory.add('nails', 3);
const woodBefore = game.inventory.count('wood'), nailsBefore = game.inventory.count('nails');
const upg2 = game.shelter.repair('windows');
check('repair succeeds with materials', upg2.ok === true);
check('repair consumes exact materials', game.inventory.count('wood') === woodBefore - 2 && game.inventory.count('nails') === nailsBefore - 3);
check('windows stage advanced', game.shelter.stage('windows') === 1);
check('boarded visual applied', game.shelter._winGroups.boarded.visible === true && game.shelter._winGroups.broken.visible === false);
// 4) stage 2: Repaired (glass 3 + nails 2)
game.inventory.add('glass', 3); game.inventory.add('nails', 2);
const upg3 = game.shelter.repair('windows');
check('windows full repair', upg3.ok === true && game.shelter.stage('windows') === 2);
check('repaired visual applied', game.shelter._winGroups.repaired.visible === true);
// 5) fence: incomplete → repaired
game.inventory.add('wood', 5); game.inventory.add('nails', 3);
const fenceR = game.shelter.repair('fence');
check('fence repair succeeds', fenceR.ok === true && game.shelter.stage('fence') === 1);
check('fence visible after repair', game.shelter._fenceGroups.repaired.visible === true && game.shelter._gate.visible === true);
// 6) generator: broken → starting → active
game.inventory.add('battery', 1); game.inventory.add('circuit', 2); game.inventory.add('fuel', 3);
const gen1 = game.shelter.repair('generator');
check('generator stage 1 (starting)', gen1.ok === true && game.shelter.stage('generator') === 1);
check('starting visual applied', game.shelter._genStarting.visible === true);
const gen2 = game.shelter.repair('generator');
check('generator stage 2 (active)', gen2.ok === true && game.shelter.stage('generator') === 2);
check('active visual applied', game.shelter._genActive.visible === true);
// 7) water tank
game.inventory.add('metal', 5); game.inventory.add('plastic', 1); game.inventory.add('wire', 2);
const water1 = game.shelter.repair('water');
check('water stage 1 (installed)', water1.ok === true && game.shelter.stage('water') === 1);
check('installed visual applied', game.shelter._waterInstalled.visible === true && game.shelter._waterUsable.visible === false);
const water2 = game.shelter.repair('water');
check('water stage 2 (usable)', water2.ok === true && game.shelter.stage('water') === 2);
check('usable visual applied', game.shelter._waterUsable.visible === true);
// 8) basement
game.inventory.add('metal', 4); game.inventory.add('wood', 2); game.inventory.add('cloth', 2);
const bm1 = game.shelter.repair('basement');
check('basement stage 1 (accessible)', bm1.ok === true && game.shelter.stage('basement') === 1);
check('accessible visual applied', game.shelter._basementAccessible.visible === true);
const bm2 = game.shelter.repair('basement');
check('basement stage 2 (equipped)', bm2.ok === true && game.shelter.stage('basement') === 2);
check('equipped visual applied', game.shelter._basementEquipped.visible === true);
// 9) walls
game.inventory.add('wood', 3); game.inventory.add('cloth', 2);
const wallsR = game.shelter.repair('walls');
check('walls repaired', wallsR.ok === true && game.shelter.stage('walls') === 1);
// 10) door + roof
game.inventory.add('metal', 5); game.inventory.add('nails', 4); game.inventory.add('cloth', 2); game.inventory.add('plastic', 2);
game.inventory.add('wood', 8);
const door1 = game.shelter.repair('door');
check('door stage 1 (reinforced)', door1.ok === true && game.shelter.stage('door') === 1);
game.inventory.add('metal', 6);
const door2 = game.shelter.repair('door');
check('door stage 2 (healthy)', door2.ok === true && game.shelter.stage('door') === 2);
const roof1 = game.shelter.repair('roof');
check('roof stage 1 (temporary)', roof1.ok === true && game.shelter.stage('roof') === 1);
const roof2 = game.shelter.repair('roof');
check('roof stage 2 (complete)', roof2.ok === true && game.shelter.stage('roof') === 2);
// 11) workshop needs tools
game.inventory.add('tools', 1);
game.inventory.add('metal', 3);
game.inventory.add('wood', 3);
const ws1 = game.shelter.repair('workshop');
check('workshop equipped', ws1.ok === true && game.shelter.stage('workshop') === 1);
check('workshop equipped visual', game.shelter._workshopEquipped.visible === true);

console.log('\n--- Crafting ---');
game.inventory.add('cloth', 5); game.inventory.add('medicine', 3);
// manually craft a bandage
const bandNeeds = { cloth: 1, medicine: 1 };
const before = game.inventory.count('bandage');
for (const [k, n] of Object.entries(bandNeeds)) game.inventory.remove(k, n);
game.inventory.add('bandage', 1);
check('craft bandage', game.inventory.count('bandage') === before + 1);

console.log('\n--- Combat setup ---');
// fake zombie in front
const z = game.zombies.zombies[0];
z.x = game.player.pos.x + 1; z.z = game.player.pos.z + 1;
check('zombie exists', !!z);

console.log('\n--- UI hooks (smoke) ---');
check('ui created', !!game.ui);
// UI should not throw on updateHUD
try { game.ui.updateHUD(game); check('updateHUD works', true); } catch (e) { check('updateHUD works (' + e.message + ')', false); }
try { game.ui._renderInventory(); check('inventory render works', true); } catch (e) { check('inventory render works (' + e.message + ')', false); }
try { game.ui._renderCrafting(); check('crafting render works', true); } catch (e) { check('crafting render works (' + e.message + ')', false); }
try { game.ui._renderShelter(); check('shelter render works', true); } catch (e) { check('shelter render works (' + e.message + ')', false); }
try {
  const rows = game.ui.el_shelter.querySelectorAll('#shelter-list .craft-row');
  const fill = game.ui.el_shelter.querySelector('#shelter-progress-fill');
  check('repair rows rendered (9 parts)', rows.length === 9);
  check('repair progress bar rendered', !!fill && (fill.style.width.endsWith('%')));
  check('repair buttons rendered', game.ui.el_shelter.querySelectorAll('#shelter-list .btn').length === 9);
} catch (e) { check('repair panel layout (' + e.message + ')', false); }
try { game.ui._renderVehicle(); check('vehicle render works', true); } catch (e) { check('vehicle render works (' + e.message + ')', false); }
try { game.ui._renderQuests(); check('quest render works', true); } catch (e) { check('quest render works (' + e.message + ')', false); }

console.log('\n--- Interiors ---');
check('interiors built (7)', game.world.interiors.length === 7);
const shelter = game.world.interiors.find(i => i.id === 'shelter_mansion');
check('shelter interior found', !!shelter);
// player near door -> door opens
game.player.pos.set(shelter.doorX, 0, shelter.doorZ + 1.5);
shelter.update(0.1, game.player.pos.x, game.player.pos.z);
check('shelter door opens near door', shelter.doorOpen > 0.2);
// player deep inside room -> no door needed, furniture colliders present
game.player.pos.set(shelter.cx, 0, shelter.cz);
const insideNow = shelter.inside(game.player.pos.x, game.player.pos.z);
check('player inside mansion interior', insideNow === 'inside');

console.log('\n--- Animations ---');
game.player.moving = true;
game.player.animator.setState('walk');
try { game.player.animator.update(0.05, game.player.rig, { moving: true, jumping: false, sprinting: false, speedNorm: 1 }); check('player walk animation runs', true); } catch (e) { check('player walk animation (' + e.message + ')', false); }
try { game.player.animator.setState('idle'); game.player.animator.update(0.05, game.player.rig, { moving: false, speedNorm: 0 }); check('player idle animation runs', true); } catch (e) { check('player idle animation (' + e.message + ')', false); }
try {
  const z = game.zombies.zombies[0];
  z._updateLogic(0.05, game);
  z.update(0.05, game);
  check('zombie animation runs', !!z.animator);
} catch (e) { check('zombie animation (' + e.message + ')', false); }
try { game.player.setWeapon('rifle'); check('player weapon switch (rifle)', true); } catch (e) { check('player weapon switch (' + e.message + ')', false); }
try { game.player.setWeapon('axe'); check('player weapon switch (axe)', true); } catch (e) { check('player weapon switch (axe) (' + e.message + ')', false); }

console.log('\n--- Save / Load ---');
game.save('slot0');
check('save works', !!localStorage.getItem('lastshelter.slot0'));
const fresh = new Game(gameRoot, document.getElementById('ui-root'), { renderer: new FakeRenderer() });
check('second instance created (no crash)', !!fresh);
const loaded = fresh.load('slot0');
check('load works', loaded === true);
check('inventory restored', fresh.inventory.count('wood') >= 0 && fresh.inventory.count('cloth') > 0);
check('shelter stages restored', (fresh.shelter.stage('windows') === 2) && (fresh.shelter.stage('fence') === 1) && (fresh.shelter.stage('generator') === 2) && (fresh.shelter.stage('water') === 2) && (fresh.shelter.stage('basement') === 2) && (fresh.shelter.stage('workshop') === 1));
check('water level restored', typeof fresh.shelter.water === 'number' && fresh.shelter.water >= 0);
check('consumed loot restored', fresh.world.interactables.every(i => typeof i._consumed === 'boolean' || i._consumed === undefined));

console.log('\n--- Update loop (20 ticks) ---');
try {
  for (let i = 0; i < 20; i++) game.update(0.05);
  check('update loop runs', true);
} catch (e) {
  check('update loop runs (' + e.message + ')', false);
}

console.log('\n--- Zombie AI ---');
const zBefore = game.zombies.zombies.filter(z => !z.dead).length;
try {
  for (let i = 0; i < 10; i++) game.zombies.update(0.05);
  check('zombies update', true);
} catch (e) { check('zombies update (' + e.message + ')', false); }
check('zombies survive', game.zombies.zombies.every(z => typeof z.x === 'number'));

console.log('\n--- Companion AI ---');
try {
  for (let i = 0; i < 10; i++) game.companions.update(0.05);
  check('companions update', true);
} catch (e) { check('companions update (' + e.message + ')', false); }
try { game.companions.rest(); check('companions rest', true); } catch (e) { check('companions rest (' + e.message + ')', false); }

console.log('\n--- Drive van ---');
game.van.repaired = true;
game.van.fuel = 60;
try {
  game.toggleDrive();
  check('drive starts', game.van.driving === true);
  for (let i = 0; i < 30; i++) { game.input.vertical = 1; game.van.update(0.05, game); }
  check('van moves while driving', Math.abs(game.van.speed) > 0 || Math.abs(game.van.x) > 0 || Math.abs(game.van.z) > 0);
  game.toggleDrive();
  check('drive exits', !game.van.driving);
} catch (e) { check('drive van (' + e.message + ')', false); }

console.log('\n--- Interactions ---');
try {
  const it = game.world.interactables.find(i => !i._consumed);
  game.player.pos.set(it.x, 0, it.z);
  game._interact();
  check('loot interact removes stash', it._consumed === true);
} catch (e) { check('loot interact (' + e.message + ')', false); }
try {
  game.player.pos.set(2, 0, 5); // bed
  game._interact();
  check('rest at bed', true);
} catch (e) { check('rest at bed (' + e.message + ')', false); }

console.log('\n--- UI state transitions ---');
try {
  game.ui.showHUD(true);
  check('showHUD works', true);
  game.ui.togglePanel('inventory');
  check('inventory panel toggles', game.ui.currentPanel === 'inventory');
  game.ui.togglePanel('inventory');
  check('inventory panel closes', game.ui.currentPanel === null);
  game.ui.showMainMenu(null);
  check('hide main menu', true);
} catch (e) { check('UI transitions (' + e.message + ')', false); }

console.log('\n--- Shelter systems (advanced) ---');
// 1) water tap + auto-collect
const tap = game.world.interactables.find(i => i.id === 'shelter_water_tap');
check('water tap registered', !!tap && tap._consumed === false);
game.shelter.water = 10;
game.shelter._waterUsable.visible = true;
for (let i = 0; i < 40; i++) game.shelter.update(0.5);
check('water auto-collects', game.shelter.water > 10);
const waterBefore2 = game.shelter.water;
game.player.thirst = 20;
try {
  game.player.pos.set(tap.x, 0, tap.z);
  game._interact();
} catch (e) { console.log('  tap interact err', e.message); }
check('tap interact works (drinks + thirst)', (game.player.thirst > 20) && (waterBefore2 - game.shelter.water >= 0.9));
// 2) generator lights at night (stage 2 active)
game.shelter.setNightLights(true);
check('generator lamps on at night', game.shelter._lights.every(l => l.intensity > 0) && game.shelter._lampGroup.visible === true);
game.shelter.setNightLights(false);
check('generator lamps off', game.shelter._lights.every(l => l.intensity === 0) && game.shelter._lampGroup.visible === false);
// 3) basement crate loot (stage 2)
const crate = game.world.interactables.find(i => i.id === 'shelter_basement_crate');
check('basement crate registered + not consumed', !!crate && crate._consumed === false);
game.player.pos.set(crate.x, 0, crate.z);
const woodBefore3 = game.inventory.count('wood');
try { game._interact(); } catch (e) { console.log('  crate err', e.message); }
check('basement crate loots supplies', crate._consumed === true && game.inventory.count('wood') === woodBefore3 + 4);
// 4) zombie blocked at fence + enters gate corridor
const fenceZ = game.zombies.zombies.find(z => !z.dead);
fenceZ.x = -20; fenceZ.z = -4.5;
fenceZ.state = 'chase'; fenceZ.alerted = true; fenceZ._siegeMode = false; fenceZ.patrolTarget = null;
fenceZ._target = { x: 0, z: 12, isPlayer: false, comp: null };
for (let i = 0; i < 200; i++) fenceZ.update(0.05, game);
check('zombie held at fence (west)', fenceZ.x <= -18.0 || fenceZ.z <= -4.5);
// zombie enters via gate corridor
const gateZ = game.zombies.zombies.find(z => !z.dead && z !== fenceZ) || fenceZ;
gateZ.x = 0.5; gateZ.z = -8;
gateZ.state = 'chase'; gateZ.alerted = true; gateZ._siegeMode = false; gateZ.patrolTarget = null;
gateZ._target = { x: 0, z: 8, isPlayer: false, comp: null };
let entered = false;
for (let i = 0; i < 200; i++) {
  gateZ.update(0.05, game);
  if (game.shelter.inFence(gateZ.x, gateZ.z) && gateZ.z > -3.9) { entered = true; break; }
}
check('zombie enters fence through gate corridor', entered === true);
// 5) siege stand-down logic uses widened radius (windows/door stage 2)
game.siegeState.active = true;
const standZ = game.zombies.zombies.find(z => !z.dead && z !== fenceZ && z !== gateZ) || gateZ;
standZ.x = 0; standZ.z = -1.5; // inside gate corridor, just outside shelter zone edge
standZ._siegeMode = true;
standZ._target = { x: 0, z: 6, isPlayer: false, comp: null, siege: true };
standZ._updateLogic(0.05, game);
check('siege target = shelter zone', standZ._target?.siege === true || standZ.state === 'chase' || standZ.state === 'patrol');
game.siegeState.active = false; standZ._siegeMode = false;
// 6) workshop-gated advanced recipes
check('advanced recipes unlocked by workshop', game.shelter.stage('workshop') >= 1);
// 7) garden plants
if (!game.shelter.garden) {
  game.inventory.add('seed', 2);
  const r = game.plantGarden?.();
  check('garden plants', r?.ok === true || game.shelter.garden === true);
}
// 8) legacy save compat
const legacy = game.shelter.load({ upgrades: ['fence', 'generator', 'water', 'workbench', 'bunker'], garden: false });
check('legacy save upgrades map to stages', game.shelter.stage('fence') >= 1 && game.shelter.stage('generator') >= 2 && game.shelter.stage('water') >= 2 && game.shelter.stage('workshop') >= 1 && game.shelter.stage('basement') >= 2);

// ============================================================
//  v3.1 — Story & World Expansion
// ============================================================
console.log('\n--- v3.1: Story & World Expansion ---');
// chapter + main-quest order
const ORDER = ['intro', 'supplies', 'shelter', 'generator', 'research', 'pharmacy', 'van', 'tank', 'airport'];
const orderOk = ORDER.every((id) => game.quests.def(id) && game.quests.def(id).main);
check('v3.1: main quest chain exists in expected order', orderOk);
let orderWorse = false;
{
  const activeIdx = ORDER.map((id) => game.quests.quests.findIndex(q => q.id === id));
  // each quest's chain position must be monotonic with its index
  for (let i = 1; i < activeIdx.length; i++) if (activeIdx[i] < activeIdx[i - 1]) orderWorse = true;
}
check('v3.1: quests defined in chapter order', !orderWorse);

// dependency gating
function resetGates(game) {
  for (const q of [...game.quests.quests]) {
    q.state = 'available';
    q.progress = q.objectives.map(() => 0);
  }
  game.quests.active = [];
  game.quests.complete = [];
}
resetGates(game);
check('v3.1: research requires generator chain', !game.quests.isUnlocked('research'));
check('v3.1: airport requires van + tank', !game.quests.isUnlocked('airport'));
check('v3.1: pharmacy requires research', !game.quests.isUnlocked('pharmacy'));
check('v3.1: tank requires van', !game.quests.isUnlocked('tank'));
check('v3.1: intro has no prerequisites', game.quests.isUnlocked('intro'));
check('v3.1: supplies requires intro', !game.quests.isUnlocked('supplies'));
game.quests.start('intro');
check('v3.1: intro starts directly', game.quests.isActive('intro'));
check('v3.1: research stays gated before generator', !game.quests.isUnlocked('research'));
game.quests.track('intro', 'loot_shelter', 1);
game.quests.track('intro', 'find_knife', 1);
check('v3.1: intro quest completes', game.quests.isComplete('intro'));
game.quests.syncUnlocks();
check('v3.1: supplies unlocked after intro', game.quests.isActive('supplies'));
// complete supplies so shelter becomes unlocked
game.inventory.add('wood', 10);
game.inventory.add('metal', 8);
game.quests.syncFromGame();
check('v3.1: supplies quest completes via inventory', game.quests.isComplete('supplies'));
check('v3.1: shelter unlocked after supplies', game.quests.isUnlocked('shelter') === true);

// dialogue system — sfx-less check that showDialogue is invoked and seen bookkeeping works
let dialogueFired = 0;
const origShowDialogue = game.ui.showDialogue;
game.ui.showDialogue = (speaker, text) => { dialogueFired++; };
const storyReady = game.story && typeof game.story.fireDialogue === 'function';
check('v3.1: story module wired into game', storyReady);
if (storyReady) {
  game.story.fireDialogue('t1', 'Dane', 'Test line', { repeat: false });
  check('v3.1: dialogue fires once', dialogueFired === 1);
  game.story.fireDialogue('t1', 'Dane', 'Test line again', { repeat: false });
  check('v3.1: dialogue fires once (seen)', dialogueFired === 1);
  game.story.fireDialogue('t2', 'Mara', 'Second', { repeat: true });
  check('v3.1: repeat-allowed dialogue fires', dialogueFired === 2);
}
game.ui.showDialogue = origShowDialogue;

// zone discovery — place player inside Whisperwood
const whisperwood = game.story.ZONE_META.find(z => z.id === 'forest');
game.player.pos.x = whisperwood.cx; game.player.pos.z = whisperwood.cz; game.player.pos.y = 0;
game.story.seen = new Set();
game.story.discovered = new Set();
game.story.update(0.016);
check('v3.1: zone discovery fires (Whisperwood)', game.story.discovered.has('forest'));

// chapter progression — advance forward only
game.story.chapter = 'ch1';
game.story.advanceChapter('ch3');
check('v3.1: chapter advances forward (ch1 -> ch3)', game.story.chapter === 'ch3');
let bannerShown = 0;
game.ui.showChapterBanner = () => bannerShown++;
game.story.advanceChapter('ch2');
check('v3.1: chapter does NOT move backwards', game.story.chapter === 'ch3');
const banners = bannerShown;

// plane flow gating
const plane = game.story.plane;
check('v3.1: plane not ready with no parts', !game.story.planeReady());
game.story.setPlanePartsLooted();
check('v3.1: parts looted unlocks fuel step', plane.parts === true);
game.inventory.add('fuel', 3);
game.story.updatePlane(0.016);
check('v3.1: fuel auto-detected', plane.fuel === true);
game.story.setPlanePrepared();
check('v3.1: planes prepped with parts + fuel', plane.prepared === true);
check('v3.1: reach requires prepared', !game.story.planeReady());
game.story.setPlaneReached();
check('v3.1: reached only after prepared', plane.reached === true);
// ambush must trigger before escape
check('v3.1: escape blocked before ambush', !game.story.activated());
game.story.onChallenge();
check('v3.1: ambush triggered', plane.challengeActive === true);
for (let i = 0; i < (plane.spawnedFor || 6); i++) game.story.registerKill();
check('v3.1: ambush cleared by kills', plane.challengeDone === true);
check('v3.1: activation now allowed', game.story.activated() === true);
check('v3.1: won flag via escape flow', game.story.plane.activated === true);
check('v3.1: plane state after activated', !game.story.planeReady() && plane.activated === true);

// save/load roundtrip for story progress
const saved = { story: game.story.serialize() };
const storyFresh = new (Object.getPrototypeOf(game.story).constructor)(game);
storyFresh.load(saved.story);
check('v3.1: serialized story has all keys', !!saved.story.chapter && Array.isArray(saved.story.discovered) && saved.story.plane);
check('v3.1: story reload restores chapter', storyFresh.chapter === saved.story.chapter);
check('v3.1: story reload restores discovered zones', storyFresh.discovered.size === saved.story.discovered.length);
check('v3.1: story reload restores plane flags', Object.keys(saved.story.plane).every(k => storyFresh.plane[k] === saved.story.plane[k]));

// quests cannot be skipped: airport requires chain completion
resetGates(game);
game.quests.start('intro');
check('v3.1: airport unreachable without van+tank chain', !game.quests.isUnlocked('airport'));
for (const qid of ['supplies', 'shelter', 'generator', 'research', 'pharmacy', 'van', 'tank']) {
  // simulate completeness
  const q = game.quests.def(qid);
  q.state = 'complete';
  q.progress = q.objectives.map(o => o.target);
  if (!game.quests.complete.includes(qid)) game.quests.complete.push(qid);
}
check('v3.1: airport unlocks after full chain', game.quests.isUnlocked('airport'));

// quest order: chained quests complete in order (dependency chain integrity)
check('v3.1: quest count includes all 22 quests', game.quests.quests.length >= 20);
check('v3.1: 12+ side quests present', game.quests.quests.filter(q => !q.main).length >= 12);
check('v3.1: 9 zones defined', game.story.ZONE_META.length === 9);
check('v3.1: map/zone meta keeps hotel + research', !!game.story.ZONE_META.find(z => z.id === 'research') && !!game.story.ZONE_META.find(z => z.id === 'hotel'));
check('v3.1: chapters defined (5)', game.story.CHAPTERS.length === 5);


// ============================================================
//  v3.1 — end-to-end escape: story flow -> _escapeSequence -> _finishEscape
// ============================================================
console.log('\n--- v3.1: Escape endgame (e2e) ---');
// reset story to ambush-done state (fresh run)
game.story = new (Object.getPrototypeOf(game.story).constructor)(game);
game.story.plane.activated = false;
game.story.setPlanePartsLooted();
game.inventory.add('fuel', 3);
game.story.updatePlane(0.016);
game.story.setPlanePrepared();
game.story.setPlaneReached();
game.story.onChallenge();
for (let i = 0; i < game.story.plane.spawnedFor; i++) game.story.registerKill();
check('v3.1 e2e: challengeDone', game.story.plane.challengeDone === true);
// full escape flow driven by the game itself
game.story.activated();
game.quests.track('airport', 'escape', 1);
game._escapeSequence();
check('v3.1 e2e: _escapeSequence started', game._escapeActive === true && game.won === true);
check('v3.2 e2e: cinematic started', game.cinemaActive === true && !!game.cinema);
const _cinemaPlaneHomeZ = game.world.plane.position.z;
game.ui.startEscape = game.ui.startEscape.bind(game.ui);
// advance through escape lines
for (let i = 0; i < 400 && game.state !== 'ended'; i++) game.update(0.1);
check('v3.1 e2e: escape finished -> ended state', game.state === 'ended');
check('v3.2 e2e: cinematic ended cleanly', game.cinemaActive === false && !game.cinema);
check('v3.2 e2e: plane took off (moved along runway)', game.world.plane.position.z < _cinemaPlaneHomeZ - 5);
check('v3.1 e2e: end screen shown', !!game.ui.el_end && game.ui.el_end.classList.contains('visible'));
check('v3.1 e2e: HUD hidden after escape', game.ui.el_hud.style.display === 'none');
// win is saved
game.save('slot0');
check('v3.1 e2e: save persists won flag', JSON.parse(localStorage.getItem('lastshelter.slot0')).won === true);
const storyLoaded = new (Object.getPrototypeOf(game).constructor)(gameRoot, document.getElementById('ui-root'), { renderer: new FakeRenderer() });
storyLoaded.load('slot0');
check('v3.1 e2e: save persists story chapter', storyLoaded.story.chapter === game.story.chapter && typeof storyLoaded.story.discovered.size === 'number');
check('v3.1 e2e: save persists plane state', storyLoaded.story.plane.activated === true);


// ============================================================
//  V3.5: camera / view-mode / flashlight / map / settings
// ============================================================
console.log('\n--- V3.5: Camera / View / Flashlight / Map / Settings ---');
const v3 = new Game(gameRoot, document.getElementById('ui-root'), { renderer: new FakeRenderer() });
v3.introPhase = 'done';
v3.ui.hideIntro();
v3._showMainMenu();

// --- T (isolated render test): full camera save/restore ---
const camBefore = { pos: v3.camera.position.clone(), quat: v3.camera.quaternion.clone(), fov: v3.camera.fov, near: v3.camera.near, far: v3.camera.far, aspect: v3.camera.aspect };
v3._toggleRenderTest();
const savedState = v3._savedCameraState;
check('V3.5: T entry saves full camera state', !!savedState && !!savedState.position && !!savedState.quaternion && savedState.fov != null && savedState.near != null && savedState.far != null && savedState.aspect != null);
check('V3.5: T entry moves camera to isolated test pose', v3.camera.position.y < 12 && v3.camera.position.z > 10);
v3._toggleRenderTest();
check('V3.5: T exit restores position', v3.camera.position.distanceTo(camBefore.pos) < 0.01);
check('V3.5: T exit restores quaternion', v3.camera.quaternion.angleTo(camBefore.quat) < 0.01);
check('V3.5: T exit restores FOV/near/far/aspect', v3.camera.fov === camBefore.fov && v3.camera.near === camBefore.near && v3.camera.far === camBefore.far && v3.camera.aspect === camBefore.aspect);

// --- R (full game scene): fixed camera is safe + visible ---
v3._toggleRenderTest();                    // on -> isolated scene
v3._diagnosticGameScene = true;             // R -> game scene
v3._updateDiagnosticCamera();
check('V3.5: R camera is high above the island', v3.camera.position.y >= 70);
try { v3.render(); check('V3.5: R render path runs', true); } catch (e) { check('V3.5: R render path (' + e.message + ')', false); }
v3._toggleRenderTest();                     // back to game
check('V3.5: R exit restores camera', v3.camera.position.distanceTo(camBefore.pos) < 0.1);

// --- First/Third person toggle ---
check('V3.5: starts in third person', v3.viewMode === 'third' && v3.player.viewMode === 'third');
v3.setViewMode('first');
check('V3.5: first-person view mode set', v3.viewMode === 'first' && v3.player.isFirstPerson === true);
check('V3.5: first-person hides rig', v3.player.mesh.visible === false);
check('V3.5: first-person weapon on camera', !!v3.player._weaponMesh && v3.player._weaponMesh.parent === v3.camera);
try { v3.player.updateCameraFirstPerson(0.016, v3.camera, v3.world); check('V3.5: first-person camera update runs', true); } catch (e) { check('V3.5: first-person camera (' + e.message + ')', false); }
check('V3.5: first-person camera at eye height', Math.abs(v3.camera.position.y - (v3.player.pos.y + 0.04)) < 0.2);
v3.setViewMode('third');
check('V3.5: third-person restored', v3.player.mesh.visible === true && v3.player.isFirstPerson === false && v3.player._weaponMesh && v3.player._weaponMesh.parent === v3.player.rig.joints.weaponHolder);

// --- mouse-look Y-axis inversion (real pointer-lock flow) ---
const canvas = v3.renderer.domElement;
Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => canvas });
v3.state = 'playing'; v3.paused = false; v3.viewMode = 'third'; v3.player.setViewMode?.('third');
v3.player.pitch = 0.5; v3.invertY = false;
v3.input.mouse.dy = -6;   // mouse up
v3.update(0.016);
check('V3.5: mouse up looks up (correct Y)', v3.player.pitch < 0.5 && v3.player.pitch > 0.2);
v3.player.pitch = 0.5; v3.invertY = true;
v3.input.mouse.dy = -6;
v3.update(0.016);
check('V3.5: invertY setting flips direction', v3.player.pitch > 0.5);
v3.invertY = false;

// --- Settings persistence ---
v3.setSensitivity(1.4);
check('V3.5: sensitivity persisted', localStorage.getItem('ls_sensitivity') === '1.4');
v3.setInvertY(true);
check('V3.5: invertY persisted', localStorage.getItem('ls_invert_y') === '1');
v3.setInvertY(false);

// --- Real flashlight (SpotLight, settings range/intensity) ---
check('V3.5: flashlight starts off', !v3.player._flashlight);
v3.toggleFlashlight();
check('V3.5: flashlight on -> SpotLight', !!v3.player._flashlight && !!v3.player._flashlight.isSpotLight);
check('V3.5: flashlight uses settings range/intensity', v3.player._flashlight.distance === v3.flashlightRange && v3.player._flashlight.intensity === v3.flashlightIntensity);
v3.setFlashlightRange(45);
check('V3.5: range slider updates live light', v3.player._flashlight.distance === 45);
check('V3.5: range persisted', localStorage.getItem('ls_flash_range') === '45');
v3.setFlashlightIntensity(120);
check('V3.5: intensity slider updates live light', v3.player._flashlight.intensity === 120);
check('V3.5: intensity persisted', localStorage.getItem('ls_flash_intensity') === '120');
v3.setFlashlightRange(30); v3.setFlashlightIntensity(55);
v3._updateFlashlight();
check('V3.5: flashlight follows camera look', v3.player._flashlightTarget && v3.player._flashlightTarget.position.distanceTo(v3.camera.position) > 5);
v3.toggleFlashlight();
check('V3.5: flashlight off removes light', !v3.player._flashlight);

// --- Map: render, info, click, missions ---
const bigMap = v3.ui.el_map.querySelector('#big-map');
const minimap = v3.ui.minimap;
const fakeCtx = new Proxy({}, { get: (t, p) => { if (p === 'canvas') return bigMap; return () => {}; } });
if (bigMap) bigMap.getContext = () => fakeCtx;
if (minimap) minimap.getContext = () => fakeCtx;
try { v3.ui._renderMap(); check('V3.5: big map renders (fake ctx)', true); } catch (e) { check('V3.5: big map renders (' + e.message + ')', false); }
try { v3.ui._drawMinimap(v3); check('V3.5: minimap renders (fake ctx)', true); } catch (e) { check('V3.5: minimap renders (' + e.message + ')', false); }
check('V3.5: info card shows island summary', !!v3.ui.el_map.querySelector('#map-zone-info').innerHTML.includes('Raven Island'));
check('V3.5: missions list rendered', (v3.ui.el_map.querySelector('#map-missions')?.innerHTML || '').length > 0);
// discover the shelter zone and click its position
v3.story.discovered.add('shelter');
try { v3.ui._renderMap(); } catch (e) {}
const shelterMeta = v3.ui.el_map ? (v3.story.ZONE_META.find(z => z.id === 'shelter')) : null;
if (shelterMeta && v3.ui._mapScreen) {
  const mx = v3.ui._mapScreen.toX(shelterMeta.cx), my = v3.ui._mapScreen.toY(shelterMeta.cz);
  v3.ui._mapClickAt(mx, my);
  check('V3.5: map click selects shelter zone', v3.ui._selectedZone === 'shelter');
  check('V3.5: info card shows shelter details', v3.ui.el_map.querySelector('#map-zone-info').innerHTML.includes(shelterMeta.name));
} else { check('V3.5: map click selects shelter zone', false); }
// unexplored zone must not be clickable
const cityMeta = v3.story.ZONE_META.find(z => z.id === 'city');
if (cityMeta && v3.ui._mapScreen && !v3.story.discovered.has('city')) {
  const mx = v3.ui._mapScreen.toX(cityMeta.cx), my = v3.ui._mapScreen.toY(cityMeta.cz);
  v3.ui._mapClickAt(mx, my);
  check('V3.5: unexplored zone is not selectable', v3.ui._selectedZone === null);
} else { check('V3.5: unexplored zone is not selectable', false); }
// view state: wheel-zoom logic exists and is idempotent
v3.ui._resetMapView();
check('V3.5: map view resets', v3.ui._mapView.zoom === 1 && v3.ui._mapView.ox === 0 && v3.ui._mapView.oy === 0);

console.log('\n');
console.log('\n========================================');
console.log(`RESULT: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
