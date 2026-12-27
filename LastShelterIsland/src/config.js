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
  //  pixelRatio: device ratio multiplier (capped)
  //  shadows:     sun castShadow
  //  shadowMapSize: shadow map size
  //  effects:     0.5 = low (dust/stars/clouds/rain suppressed)
  //                0.75 = medium (reduced)
  //                1.0 = high (full)
  //  fog:        scene fog enabled
  //  bloom:      placeholder (reserved)
  quality: {
    low:    { pixelRatio: 1.0,  shadows: false, shadowMapSize: 0,    effects: 0.5,  fog: true, bloom: false },
    medium: { pixelRatio: 1.25, shadows: true,  shadowMapSize: 512,  effects: 0.75, fog: true, bloom: false },
    high:   { pixelRatio: 2.0,  shadows: true,  shadowMapSize: 1024, effects: 1.0,  fog: true, bloom: false },
  },
};

export const ZONE_DEFS = [
  { id: 'shelter',   name: 'Raven Mansion',      cx: 0,   cz: 6,    r: 26,  color: 0x6b7a8a },
  { id: 'city',      name: 'Kestrel Crossing',   cx: -46, cz: -6,   r: 30,  color: 0x707a86 },
  { id: 'forest',    name: 'Whisperwood',        cx: -16, cz: -42,  r: 34,  color: 0x3f6a44 },
  { id: 'industrial',name: 'Ashford Yards',      cx: 44,  cz: -14,  r: 30,  color: 0x6b655c },
  { id: 'barracks',  name: 'Raven Barracks',     cx: 30,  cz: 38,   r: 28,  color: 0x5d6b52 },
  { id: 'beach',     name: 'Driftline Docks',    cx: -40, cz: 46,   r: 30,  color: 0x8a6f52 },
  { id: 'airport',   name: 'Raven Field Airport',cx: 6,   cz: -58,  r: 40,  color: 0x5f6d77 },
  { id: 'hotel',     name: 'Coral Hotel',        cx: -32, cz: 40,   r: 18,  color: 0x8a6f8a },
  { id: 'research',  name: 'Research Center',    cx: 62,  cz: -14,  r: 18,  color: 0x4a5a6a },
];

// Extra buildings scattered around the island (Phase 2 expansion)
export const NEW_BUILDINGS = [
  { id: 'radio',   name: 'Radio Station',     story: 'Old radio tower, still buzzing.', cx: -52, cz: -18, w: 6,  d: 6,  h: 7.5, mat: 'metal', windows: 4,  lit: true,
    loot: [{ item: 'wire', n: 8 }, { item: 'circuit', n: 2 }, { item: 'battery', n: 3 }, { item: 'key', n: 1 }, { item: 'nails', n: 6 }] },
  { id: 'village', name: 'Port Haven',        story: 'A small coastal village of houses.', cx: -44, cz: 16, w: 12, d: 8, h: 4.0, mat: 'buildingA', windows: 6, lit: false,
    loot: [{ item: 'food', n: 8 }, { item: 'water', n: 8 }, { item: 'cloth', n: 6 }, { item: 'medicine', n: 2 }] },
  { id: 'fire',    name: 'Fire Station',      story: 'Empty. The hose is still coiled.', cx: -22, cz: -18, w: 8,  d: 6,  h: 3.8, mat: 'buildingC', windows: 3, lit: true,
    loot: [{ item: 'metal', n: 6 }, { item: 'cloth', n: 4 }, { item: 'water', n: 4 }, { item: 'nails', n: 3 }] },
  { id: 'farm',    name: 'Old Farm',          story: 'Fields overgrown with weeds.', cx: -24, cz: 26, w: 9,  d: 6,  h: 3.4, mat: 'buildingA', windows: 3, lit: false,
    loot: [{ item: 'seed', n: 5 }, { item: 'food', n: 6 }, { item: 'water', n: 5 }, { item: 'wood', n: 8 }] },
  { id: 'water',   name: 'Water Treatment',   story: 'Pumps hum quietly.', cx: -38, cz: -30, w: 8,  d: 6,  h: 4.2, mat: 'metal', windows: 4, lit: true,
    loot: [{ item: 'metal', n: 8 }, { item: 'wire', n: 5 }, { item: 'water', n: 8 }, { item: 'nails', n: 4 }] },
  { id: 'tunnel',  name: 'Underground Tunnel', story: 'A sealed utility crawlspace.', cx: 36, cz: 22, w: 6,  d: 6,  h: 3.0, mat: 'buildingB', windows: 1, lit: false, locked: true,
    loot: [{ item: 'metal', n: 10 }, { item: 'plastic', n: 6 }, { item: 'circuit', n: 2 }, { item: 'nails', n: 5 }] },
  { id: 'hotel',   name: 'Coral Hotel',       story: 'A faded seaside hotel.', cx: -32, cz: 40, w: 14, d: 9,  h: 5.0, mat: 'buildingC', windows: 10, lit: false, locked: true, interiorId: 'hotel',
    loot: [{ item: 'cloth', n: 8 }, { item: 'medicine', n: 3 }, { item: 'food', n: 6 }, { item: 'water', n: 6 }] },
  { id: 'research', name: 'Research Center',  story: 'The outbreak started in this lab.', cx: 62, cz: -14, w: 10, d: 9, h: 5.2, mat: 'whiteMetal', windows: 6, lit: true, interiorId: 'research',
    loot: [{ item: 'circuit', n: 4 }, { item: 'battery', n: 3 }, { item: 'wire', n: 8 }, { item: 'medicine', n: 4 }, { item: 'note', n: 2 }] },
  { id: 'power',   name: 'Power Station',     story: 'Old power plant, humming.', cx: 16, cz: -48, w: 9,  d: 8,  h: 4.6, mat: 'buildingC', windows: 4, lit: true,
    loot: [{ item: 'metal', n: 10 }, { item: 'circuit', n: 2 }, { item: 'battery', n: 4 }, { item: 'note', n: 1 }, { item: 'fuel', n: 5 }, { item: 'nails', n: 4 }] },
  { id: 'camp',    name: 'Forest Camp',       story: 'A small camp: what was left of a crew.', cx: -28, cz: -44, w: 6, d: 6, h: 3.0, mat: 'woodDark', windows: 2, lit: false,
    loot: [{ item: 'food', n: 5 }, { item: 'water', n: 6 }, { item: 'wood', n: 6 }, { item: 'cloth', n: 3 }, { item: 'note', n: 1 }] },
];

export const ISLAND_RADIUS = 96;

export const ITEMS = {
  wood:        { name: 'Wood',          type: 'material', icon: '🪵', stack: 99, desc: 'Basic timber' },
  nails:       { name: 'Nails',         type: 'material', icon: '🔩', stack: 99, desc: 'Straight steel nails' },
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
  { id: 'tools',     name: 'Multitool',    icon: '🛠', q: 1, needs: { metal: 2, wire: 1 }, out: { item: 'tools', n: 1 } },
  // advanced recipes — require the workshop to be equipped
  { id: 'adv_medkit', name: 'Advanced Medkit', icon: '🩹', q: 1, needs: { medicine: 2, cloth: 2 }, out: { item: 'medkit', n: 1 }, workshop: true, desc: 'High-grade field kit' },
  { id: 'adv_armor',  name: 'Reinforced Armor', icon: '🛡', q: 1, needs: { metal: 4, cloth: 3 }, out: { item: 'armor', n: 1 }, workshop: true, desc: 'Reinforced plate' },
];

// ---------- Shelter Repairs (Raven Mansion) ----------
// parts with staged repairs; stage index 0 = broken/not-built (initial)
export const REPAIRS = [
  { id: 'windows',  icon: '🪟', name: 'Windows',    desc: 'Broken, boarded, or repaired glass',
    stages: [
      { name: 'Boarded',  needs: { wood: 2, nails: 3 } },
      { name: 'Repaired', needs: { glass: 3, nails: 2 } },
    ] },
  { id: 'door',     icon: '🚪', name: 'Door',       desc: 'Reinforced mansion door',
    stages: [
      { name: 'Reinforced', needs: { metal: 3, nails: 2 } },
      { name: 'Healthy',   needs: { metal: 2, cloth: 2 } },
    ] },
  { id: 'roof',     icon: '🏚', name: 'Roof',       desc: 'Tarped, replaced, or rebuilt roof',
    stages: [
      { name: 'Temporary', needs: { wood: 4, plastic: 2 } },
      { name: 'Complete',  needs: { wood: 3, metal: 2 } },
    ] },
  { id: 'walls',    icon: '🧱', name: 'Walls',      desc: 'Cracked, patched, or repaired',
    stages: [
      { name: 'Repaired',  needs: { wood: 3, cloth: 2 } },
    ] },
  { id: 'fence',    icon: '🚧', name: 'Fence',      desc: 'Perimeter fence blocking the dead',
    stages: [
      { name: 'Repaired',   needs: { wood: 5, nails: 3 } },
      { name: 'Reinforced', needs: { metal: 3, nails: 4 } },
    ] },
  { id: 'generator', icon: '⚡', name: 'Generator',  desc: 'Perimeter generator & lights',
    stages: [
      { name: 'Starting', needs: { battery: 1, circuit: 1 } },
      { name: 'Active',   needs: { fuel: 3, circuit: 1 } },
    ] },
  { id: 'water',    icon: '💧', name: 'Water Tank',  desc: 'Rainwater collection & tap',
    stages: [
      { name: 'Installed', needs: { metal: 3, plastic: 1 } },
      { name: 'Usable',   needs: { metal: 2, wire: 2 } },
    ] },
  { id: 'workshop', icon: '🛠', name: 'Workshop',    desc: 'Equipped tool bench (advanced crafting)',
    stages: [
      { name: 'Equipped', needs: { wood: 3, metal: 3, tools: 1 } },
    ] },
  { id: 'basement', icon: '🪖', name: 'Basement',    desc: 'Secured storage hatch & supplies',
    stages: [
      { name: 'Accessible', needs: { metal: 2, wood: 2 } },
      { name: 'Equipped',   needs: { metal: 2, cloth: 2 } },
    ] },
];

// Shelter upgrades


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
