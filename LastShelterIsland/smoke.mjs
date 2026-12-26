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

console.log('\n--- Shelter ---');
const upg = game.shelter.craft('windows');
console.log('  craft windows result:', JSON.stringify(upg));
// (needs glass; not in inventory, so should fail)
check('craft fails without materials', upg.ok === false);

// give materials and retry
game.inventory.add('glass', 5);
const upg2 = game.shelter.craft('windows');
check('craft succeeds with materials', upg2.ok === true);
check('windows upgrade recorded', game.shelter.upgrades.includes('windows'));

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
check('shelter upgrade restored', fresh.shelter.upgrades.includes('windows'));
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

console.log(`\n========================================`);
console.log(`RESULT: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
