// ============================================================
//  LAST SHELTER: ISLAND — config, data tables, new zones & items
// ============================================================

export const CONFIG = {
  dayLength: 1500,
  startTime: 0.35,
  gravity: 24,
  player: {
    maxHealth: 100,
    maxHunger: 100,
    maxThirst: 100,
    maxStamina: 100,
    speed: 7.5,
    sprintMult: 1.55,
    jumpSpeed: 8.5,
    eyeHeight: 1.65,
  },
  zombie: { despawnDist: 55, activeLimit: 26 },
  inventory: { size: 24 },
  // quality presets: low / medium / high
  quality: {
    low:    { pixelRatio: 1.0, shadows: false, shadowMapSize: 0,  effects: 0.5, fog: true },
    medium: { pixelRatio: 1.25, shadows: true, shadowMapSize: 512, effects: 1.0, fog: true },
    high:   { pixelRatio: 2.0, shadows: true, shadowMapSize: 1024,effects: 1.4, fog: true },
  },
};

export const ZONE_DEFS = [
  { id: 'shelter',   name: 'Raven Shelter',      cx: 0,   cz: 6,    r: 26,  color: 0x6b7a8a },
  { id: 'city',      name: 'Kestrel Crossing',   cx: -46, cz: -6,   r: 30,  color: 0x707a86 },
  { id: 'forest',    name: 'Whisperwood',        cx: -16, cz: -42,  r: 34,  color: 0x3f6a44 },
  { id: 'industrial',name: 'Ashford Yards',      cx: 44,  cz: -14,  r: 30,  color: 0x6b655c },
  { id: 'barracks',  name: 'Raven Barracks',     cx: 30,  cz: 38,   r: 28,  color: 0x5d6b52 },
  { id: 'beach',     name: 'Driftline Docks',    cx: -40, cz: 46,   r: 30,  color: 0x8a6f52 },
  { id: 'airport',   name: 'Raven Field',        cx: 6,   cz: -58,  r: 40,  color: 0x5f6d77 },
];

// Extra buildings scattered around the island (Phase 2 expansion)
export const NEW_BUILDINGS = [
  { id: 'radio',   name: 'Radio Station',     story: 'Old radio tower, still buzzing.', cx: -52, cz: -18, w: 6,  d: 6,  h: 7.5, mat: 'metal', windows: 4,  lit: true,
    loot: [{ item: 'wire', n: 8 }, { item: 'circuit', n: 2 }, { item: 'battery', n: 3 }, { item: 'key', n: 1 }] },
  { id: 'village', name: 'Port Haven',        story: 'A small coastal village of houses.', cx: -44, cz: 16, w: 12, d: 8, h: 4.0, mat: 'buildingA', windows: 6, lit: false,
    loot: [{ item: 'food', n: 8 }, { item: 'water', n: 8 }, { item: 'cloth', n: 6 }, { item: 'medicine', n: 2 }] },
  { id: 'fire',    name: 'Fire Station',      story: 'Empty. The hose is still coiled.', cx: -22, cz: -18, w: 8,  d: 6,  h: 3.8, mat: 'buildingC', windows: 3, lit: true,
    loot: [{ item: 'metal', n: 6 }, { item: 'cloth', n: 4 }, { item: 'water', n: 4 }] },
  { id: 'farm',    name: 'Old Farm',          story: 'Fields overgrown with weeds.', cx: -24, cz: 26, w: 9,  d: 6,  h: 3.4, mat: 'buildingA', windows: 3, lit: false,
    loot: [{ item: 'seed', n: 5 }, { item: 'food', n: 6 }, { item: 'water', n: 5 }, { item: 'wood', n: 8 }] },
  { id: 'water',   name: 'Water Treatment',   story: 'Pumps hum quietly.', cx: -38, cz: -30, w: 8,  d: 6,  h: 4.2, mat: 'metal', windows: 4, lit: true,
    loot: [{ item: 'metal', n: 8 }, { item: 'wire', n: 5 }, { item: 'water', n: 8 }] },
  { id: 'tunnel',  name: 'Underground Tunnel', story: 'A sealed utility crawlspace.', cx: 36, cz: 22, w: 6,  d: 6,  h: 3.0, mat: 'buildingB', windows: 1, lit: false, locked: true,
    loot: [{ item: 'metal', n: 10 }, { item: 'plastic', n: 6 }, { item: 'circuit', n: 2 }] },
  { id: 'hotel',   name: 'Coral Hotel',       story: 'A faded seaside hotel.', cx: -32, cz: 40, w: 14, d: 9,  h: 5.0, mat: 'buildingC', windows: 10, lit: false, locked: true, interiorId: 'hotel',
    loot: [{ item: 'cloth', n: 8 }, { item: 'medicine', n: 3 }, { item: 'food', n: 6 }, { item: 'water', n: 6 }] },
  { id: 'research', name: 'Research Center',  story: 'The outbreak started in this lab.', cx: 62, cz: -14, w: 10, d: 9, h: 5.2, mat: 'whiteMetal', windows: 6, lit: true, interiorId: 'research',
    loot: [{ item: 'circuit', n: 4 }, { item: 'battery', n: 3 }, { item: 'wire', n: 8 }, { item: 'medicine', n: 4 }, { item: 'note', n: 2 }] },
  { id: 'power',   name: 'Power Station',     story: 'Old power plant, humming.', cx: 16, cz: -48, w: 9,  d: 8,  h: 4.6, mat: 'buildingC', windows: 4, lit: true,
    loot: [{ item: 'metal', n: 10 }, { item: 'circuit', n: 2 }, { item: 'battery', n: 4 }, { item: 'note', n: 1 }] },
  { id: 'camp',    name: 'Forest Camp',       story: 'A small camp: what was left of a crew.', cx: -28, cz: -44, w: 6, d: 6, h: 3.0, mat: 'woodDark', windows: 2, lit: false,
    loot: [{ item: 'food', n: 5 }, { item: 'water', n: 6 }, { item: 'wood', n: 6 }, { item: 'cloth', n: 3 }, { item: 'note', n: 1 }] },
];

export const ISLAND_RADIUS = 96;

export const ITEMS = {
  wood:        { name: 'Wood',          type: 'material', icon: '🪵', stack: 99, desc: 'Basic timber' },
  metal:       { name: 'Metal Scrap',   type: 'material', icon: '🔩', stack: 99, desc: 'Rusted metal' },
  plastic:     { name: 'Plastic',       type: 'material', icon: '🧴', stack: 99, desc: 'Lightweight plastic' },
  cloth:       { name: 'Cloth',         type: 'material', icon: '🧵', stack: 99, desc: 'Torn fabric' },
  glass:       { name: 'Glass',         type: 'material', icon: '🪟', stack: 99, desc: 'Broken glass shards' },
  wire:        { name: 'Wire',          type: 'material', icon: '🔌', stack: 99, desc: 'Copper wiring' },
  battery:     { name: 'Battery',       type: 'material', icon: '🔋', stack: 99, desc: 'A charged cell' },
  circuit:     { name: 'Circuit Board', type: 'material', icon: '💾', stack: 99, desc: 'Electronic scrap' },
  fuel:        { name: 'Fuel',          type: 'material', icon: '⛽', stack: 99, desc: 'Petroleum' },
  food:        { name: 'Canned Food',   type: 'food',     icon: '🥫', stack: 99, desc: 'Food that restores hunger', use: { hunger: 35 } },
  water:       { name: 'Water Bottle',  type: 'drink',    icon: '💧', stack: 99, desc: 'Drink restores thirst', use: { thirst: 45 } },
  medicine:    { name: 'Medicine Vial', type: 'medical',  icon: '💊', stack: 99, desc: 'Potent healing liquid', use: { heal: 18 } },
  antidote:    { name: 'Antidote',      type: 'medical',  icon: '💉', stack: 99, desc: 'Strong treatment for infection', use: { heal: 32 } },
  bandage:     { name: 'Bandage',       type: 'medical',  icon: '🩹', stack: 99, desc: 'Stops minor wounds', use: { heal: 14 } },
  medkit:      { name: 'Medkit',        type: 'medical',  icon: '🧰', stack: 99, desc: 'Restores a lot of health', use: { heal: 42 } },
  ammo:        { name: 'Pistol Ammo',   type: 'ammo',     icon: '🔫', stack: 99, desc: 'For the sidearm' },
  flashlight:  { name: 'Flashlight',    type: 'tool',     icon: '🔦', stack: 1,  desc: 'Portable light (toggle L)' },
  tools:       { name: 'Multitool',     type: 'tool',     icon: '🛠', stack: 1,  desc: 'A compact toolkit' },
  key:          { name: 'Door Key',      type: 'tool',     icon: '🗝', stack: 1,  desc: 'Unlocks locked rooms' },
  pistol:      { name: 'Sidearm',       type: 'weapon',   icon: '🔫', stack: 1,  desc: 'A semi-automatic pistol' },
  knife:       { name: 'Knife',         type: 'weapon',   icon: '🔪', stack: 1,  desc: 'Melee blade' },
  axe:         { name: 'Axe',           type: 'weapon',   icon: '🪓', stack: 1,  desc: 'Heavy melee weapon' },
  rifle:       { name: 'Rifle',         type: 'weapon',   icon: '🎯', stack: 1,  desc: 'Long-range rifle' },
  armor:       { name: 'Armor Plate',   type: 'armor',    icon: '🛡', stack: 1,  desc: 'Heavy protection (slower)' },
  seed:        { name: 'Seeds',         type: 'food',     icon: '🌱', stack: 99, desc: 'Planting seeds', use: { hunger: 10 } },
  note:        { name: 'Research Note', type: 'tool',     icon: '📜', stack: 99, desc: 'A research document' },
};

export const RECIPES = [
  { id: 'bandage',   name: 'Bandage',      icon: '🩹', q: 1, needs: { cloth: 1, medicine: 1 }, out: { item: 'bandage', n: 1 } },
  { id: 'medkit',    name: 'Medkit',       icon: '🧰', q: 1, needs: { cloth: 2, medicine: 1 }, out: { item: 'medkit', n: 1 }, research: 1 },
  { id: 'ammo',      name: 'Pistol Ammo',  icon: '🔫', q: 1, needs: { metal: 3, wire: 2 }, out: { item: 'ammo', n: 10 } },
  { id: 'flashlight',name: 'Flashlight',   icon: '🔦', q: 1, needs: { battery: 1, circuit: 1 }, out: { item: 'flashlight', n: 1 } },
  { id: 'fuel',      name: 'Fuel Can',     icon: '⛽', q: 1, needs: { plastic: 1, wood: 1 }, out: { item: 'fuel', n: 2 } },
  { id: 'axe',       name: 'Axe',          icon: '🪓', q: 1, needs: { metal: 3, wood: 2 }, out: { item: 'axe', n: 1 }, research: 1 },
  { id: 'rifle',     name: 'Rifle',        icon: '🎯', q: 1, needs: { metal: 5, circuit: 1, wire: 2 }, out: { item: 'rifle', n: 1 }, research: 2 },
  { id: 'antidote',  name: 'Antidote',     icon: '💉', q: 1, needs: { medicine: 2, cloth: 1 }, out: { item: 'antidote', n: 1 }, research: 1 },
  { id: 'armor',     name: 'Armor Plate',  icon: '🛡', q: 1, needs: { metal: 3, cloth: 2 }, out: { item: 'armor', n: 1 }, research: 2 },
];

// Shelter upgrades
export const UPGRADES = [
  { id: 'windows',    name: 'Install New Windows', needs: { glass: 3 }, rqText: '3 Glass', effect: 'windows' },
  { id: 'roof',       name: 'Repair Roof',         needs: { wood: 4, plastic: 1 }, rqText: '4 Wood, 1 Plastic', effect: 'roof' },
  { id: 'door',       name: 'Reinforce Door',      needs: { metal: 3 }, rqText: '3 Metal Scrap', effect: 'door' },
  { id: 'fence',      name: 'Build Perimeter Fence', needs: { wood: 5, metal: 2 }, rqText: '5 Wood, 2 Metal', effect: 'fence' },
  { id: 'generator',  name: 'Generator & Lights',  needs: { circuit: 1, battery: 2, metal: 2 }, rqText: '1 Circuit, 2 Battery, 2 Metal', effect: 'generator' },
  { id: 'water',      name: 'Rainwater Collection', needs: { metal: 2, glass: 2 }, rqText: '2 Metal, 2 Glass', effect: 'water' },
  { id: 'workbench',  name: 'Workshop',            needs: { wood: 3, metal: 2, wire: 1 }, rqText: '3 Wood, 2 Metal, 1 Wire', effect: 'workbench' },
  { id: 'bunker',     name: 'Reinforced Bunker',   needs: { metal: 4, cloth: 2 }, rqText: '4 Metal, 2 Cloth', effect: 'bunker' },
];

// Van parts
export const VAN_UPGRADES = [
  { id: 'body',   name: 'Body Panels',  needs: { metal: 4, plastic: 2 } },
  { id: 'engine', name: 'Engine',       needs: { metal: 4, circuit: 1, battery: 1 } },
  { id: 'tires',  name: 'Tires',        needs: { plastic: 2, rubber: 0 } },
  { id: 'fuel',   name: 'Fuel Tank',    needs: { metal: 2, fuel: 3 } },
];

// Research levels
export const RESEARCH_LEVELS = [
  { level: 1, need: 2,  title: 'Pathogen',   desc: 'Unlock: Antidote & Axe crafting' },
  { level: 2, need: 4,  title: 'Quarantine', desc: 'Unlock: Rifle & Medkit' },
  { level: 3, need: 6,  title: 'Biolab',     desc: 'Unlock: Special zombie drops' },
];

// Companion orders
export const COMPANION_ORDERS = ['follow', 'shelter', 'gather', 'rest'];

export const ZONES = ZONE_DEFS;
