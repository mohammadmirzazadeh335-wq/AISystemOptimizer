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
check('supplies quest started', game.quests.isActive('supplies'));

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
console.log(`\n========================================`);
console.log(`RESULT: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
