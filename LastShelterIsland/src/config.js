// ============================================================
//  LAST SHELTER: ISLAND — global configuration & data tables
// ============================================================

export const CONFIG = {
  // Day length in real seconds
  dayLength: 1500, // 25 minutes full cycle
  startTime: 0.35, // fraction of cycle at start (morning)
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
  zombie: {
    despawnDist: 55,
    activeLimit: 26,
  },
  inventory: { size: 24 },
};

export const ZONE_DEFS = [
  { id: 'shelter',   name: 'Raven Island — Shelter',  cx: 0,   cz: 6,    r: 26,  color: 0x6b7a8a },
  { id: 'city',      name: 'Kestrel Crossing',        cx: -46, cz: -6,   r: 30,  color: 0x707a86 },
  { id: 'forest',    name: 'Whisperwood',             cx: -16, cz: -42,  r: 34,  color: 0x3f6a44 },
  { id: 'industrial',name: 'Ashford Yards',         cx: 44,  cz: -14,  r: 30,  color: 0x6b655c },
  { id: 'barracks',  name: 'Raven Barracks',          cx: 30,  cz: 38,   r: 28,  color: 0x5d6b52 },
  { id: 'beach',     name: 'Driftline Docks',         cx: -40, cz: 46,   r: 30,  color: 0x8a6f52 },
  { id: 'airport',   name: 'Raven Field',             cx: 6,   cz: -58,  r: 40,  color: 0x5f6d77 },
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
  bandage:     { name: 'Bandage',       type: 'medical',  icon: '🩹', stack: 99, desc: 'Stops minor wounds', use: { heal: 14 } },
  medkit:      { name: 'Medkit',        type: 'medical',  icon: '🧰', stack: 99, desc: 'Restores a lot of health', use: { heal: 42 } },
  ammo:        { name: 'Pistol Ammo',   type: 'ammo',     icon: '🔫', stack: 99, desc: 'For the sidearm' },
  flashlight:  { name: 'Flashlight',    type: 'tool',     icon: '🔦', stack: 1,  desc: 'Portable light (toggle F)' },
  tools:       { name: 'Multitool',     type: 'tool',     icon: '🛠', stack: 1,  desc: 'A compact toolkit' },
  pistol:      { name: 'Sidearm',       type: 'weapon',   icon: '🔫', stack: 1,  desc: 'A semi-automatic pistol' },
  knife:       { name: 'Knife',         type: 'weapon',   icon: '🔪', stack: 1,  desc: 'Melee blade' },
  armor:       { name: 'Armor Plate',   type: 'armor',    icon: '🛡', stack: 1,  desc: 'Heavy protection (slower)' },
  seed:        { name: 'Seeds',         type: 'food',     icon: '🌱', stack: 99, desc: 'Planting seeds', use: { hunger: 10 } },
};

export const RECIPES = [
  { id: 'bandage',   name: 'Bandage',      icon: '🩹', q: 1, needs: { cloth: 1, medicine: 1 }, out: { item: 'bandage', n: 1 } },
  { id: 'medkit',    name: 'Medkit',       icon: '🧰', q: 1, needs: { cloth: 2, medicine: 1 }, out: { item: 'medkit', n: 1 } },
  { id: 'ammo',      name: 'Pistol Ammo',  icon: '🔫', q: 1, needs: { metal: 3, wire: 2 }, out: { item: 'ammo', n: 10 } },
  { id: 'flashlight',name: 'Flashlight',   icon: '🔦', q: 1, needs: { battery: 1, circuit: 1 }, out: { item: 'flashlight', n: 1 } },
  { id: 'fuel',      name: 'Fuel Can',     icon: '⛽', q: 1, needs: { plastic: 1, wood: 1 }, out: { item: 'fuel', n: 2 } },
];

// Shelter upgrades. Each is purchasable/craftable at the workbench (or auto-granted).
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

// Van parts & machine repairs
export const VAN_UPGRADES = [
  { id: 'body',   name: 'Body Panels',  needs: { metal: 4, plastic: 2 } },
  { id: 'engine', name: 'Engine',       needs: { metal: 4, circuit: 1, battery: 1 } },
  { id: 'tires',  name: 'Tires',        needs: { plastic: 2, rubber: 0 } }, // rubber fallback to plastic
  { id: 'fuel',   name: 'Fuel Tank',    needs: { metal: 2, fuel: 3 } },
];

export const ZONES = ZONE_DEFS;
