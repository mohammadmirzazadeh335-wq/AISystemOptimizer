// ============================================================
//  LAST SHELTER — quests
// ============================================================

export const QUEST_DEFS = [
  {
    id: 'intro',
    title: 'Survive the Night',
    text: 'Explore the shelter and make sure you have supplies.',
    objectives: [
      { id: 'loot_shelter', text: 'Loot the shelter (visit the wardrobe)', count: 1, target: 1 },
      { id: 'find_knife', text: 'Find a weapon or tool', count: 1, target: 1 },
    ],
    main: true,
  },
  {
    id: 'supplies',
    title: 'Resupply',
    text: 'Seek out materials to rebuild the shelter.',
    objectives: [
      { id: 'wood',  text: 'Find 10 wood',  count: 0, target: 10, track: 'wood' },
      { id: 'metal', text: 'Find 8 metal scrap', count: 0, target: 8, track: 'metal' },
    ],
    main: true,
  },
  {
    id: 'pharmacy',
    title: 'Find Medicine',
    text: 'Get medicine from the pharmacy in Kestrel Crossing.',
    objectives: [
      { id: 'medicine', text: 'Take medicine from the pharmacy', count: 0, target: 1, track: 'medicine' },
    ],
    main: true,
  },
  {
    id: 'shelter',
    title: 'Rebuild the Shelter',
    text: 'Upgrade the mansion to make it livable.',
    objectives: [
      { id: 'upgrades', text: 'Complete shelter upgrades', count: 0, target: 3, track: 'upgrades' },
    ],
    main: true,
  },
  {
    id: 'generator',
    title: 'Power Up',
    text: 'Bring the shelter generator online.',
    objectives: [
      { id: 'gen', text: 'Complete the Generator & Lights upgrade', count: 0, target: 1, track: 'generator' },
    ],
    main: true,
  },
  {
    id: 'van',
    title: 'Fix the Van',
    text: 'Repair the old van so it can be driven.',
    objectives: [
      { id: 'fuel',  text: 'Find fuel (3)', count: 0, target: 3, track: 'fuel' },
      { id: 'engine_repair', text: 'Repair the van', count: 0, target: 1, track: 'van_repaired' },
    ],
    main: true,
  },
  {
    id: 'airport',
    title: 'Reach the Airport',
    text: 'Drive to Raven Field airport and leave Raven Island.',
    objectives: [
      { id: 'reach', text: 'Reach Raven Field (airport)', count: 0, target: 1, track: 'airport' },
    ],
    main: true,
  },
  // --- side quests ---
  {
    id: 'doctor',
    title: 'Doctor\'s Notes',
    text: 'Look around the Industrial yard for Mara\'s old research notes.',
    objectives: [
      { id: 'notes', text: 'Find the research notes', count: 0, target: 1, track: 'notes' },
    ],
    main: false,
  },
  {
    id: 'fence',
    title: 'Perimeter',
    text: 'Build a fence around the shelter.',
    objectives: [
      { id: 'fence', text: 'Build the perimeter fence', count: 0, target: 1, track: 'fence' },
    ],
    main: false,
  },
  {
    id: 'ammo',
    title: 'Ammo Run',
    text: 'Craft ammo for the sidearm.',
    objectives: [
      { id: 'ammo', text: 'Craft 20 ammo', count: 0, target: 20, track: 'ammo' },
    ],
    main: false,
  },
  {
    id: 'garden',
    title: 'A Green Thumb',
    text: 'Plant a small garden at the shelter.',
    objectives: [
      { id: 'garden', text: 'Plant the garden', count: 0, target: 1, track: 'garden' },
    ],
    main: false,
  },
  {
    id: 'companions',
    title: 'Keep Them Alive',
    text: 'Look after your companions by checking their health.',
    objectives: [
      { id: 'rest', text: 'Rest both companions at the shelter', count: 0, target: 1, track: 'rest' },
    ],
    main: false,
  },
];

export class QuestSystem {
  constructor(game) {
    this.game = game;
    this.quests = QUEST_DEFS.map(q => ({
      ...q,
      state: 'available', // available | active | complete
      progress: q.objectives.map(() => 0),
    }));
    this.active = [];
    this.complete = [];
  }

  def(id) { return this.quests.find(q => q.id === id); }

  start(id) {
    const q = this.quests.find(q => q.id === id);
    if (!q || q.state !== 'available') return false;
    q.state = 'active';
    if (!this.active.includes(id)) this.active.push(id);
    this.game.questsChanged?.();
    return true;
  }

  // (renamed from `complete` to avoid shadowing the `complete` array)
  completeQuest(id) {
    const q = this.quests.find(q => q.id === id);
    if (!q || q.state !== 'active') return;
    q.state = 'complete';
    this.active = this.active.filter(x => x !== id);
    this.complete.push(id);
    this.game.questsChanged?.();
  }

  isComplete(id) { const q = this.quests.find(q => q.id === id); return q && q.state === 'complete'; }
  isActive(id) { return this.active.includes(id); }
  isAvailable(id) { const q = this.quests.find(q => q.id === id); return q && q.state === 'available'; }

  // increment a named objective (returns the quest object)
  track(id, objectiveId, delta = 1) {
    const q = this.quests.find(q => q.id === id);
    if (!q || q.state !== 'active') return;
    const idx = q.objectives.findIndex(o => o.id === objectiveId);
    if (idx < 0) return;
    const obj = q.objectives[idx];
    q.progress[idx] = Math.min(obj.target, (q.progress[idx] || 0) + delta);
    const done = q.objectives.every((o, i) => q.progress[i] >= o.target);
    this.game.questsChanged?.();
    if (done) this.completeQuest(id);
  }

  setProgress(id, objectiveId, value) {
    const q = this.quests.find(q => q.id === id);
    if (!q || q.state !== 'active') return;
    const idx = q.objectives.findIndex(o => o.id === objectiveId);
    if (idx < 0) return;
    const obj = q.objectives[idx];
    q.progress[idx] = Math.min(obj.target, value);
    const done = q.objectives.every((o, i) => q.progress[i] >= o.target);
    this.game.questsChanged?.();
    if (done) this.completeQuest(id);
  }

  // auto-track based on game state (items, upgrades, etc.)
  syncFromGame() {
    const g = this.game;
    const inv = g.inventory;
    // supplies wood/metal
    for (const q of this.quests) {
      if (q.state !== 'active') continue;
      // supplies
      if (q.id === 'supplies') {
        g.quests.setProgress('supplies', 'wood', inv.count('wood'));
        g.quests.setProgress('supplies', 'metal', inv.count('metal'));
      }
      if (q.id === 'pharmacy') {
        g.quests.setProgress('pharmacy', 'medicine', inv.count('medicine') > 0 ? 1 : 0);
      }
      if (q.id === 'shelter') {
        g.quests.setProgress('shelter', 'upgrades', g.shelter.doneRepairs ? g.shelter.doneRepairs() : 0);
      }
      if (q.id === 'generator') {
        const done = g.shelter.stage && g.shelter.stage('generator') >= 2 ? 1 : 0;
        g.quests.setProgress('generator', 'gen', done);
      }
      if (q.id === 'van') {
        g.quests.setProgress('van', 'fuel', inv.count('fuel'));
        g.quests.setProgress('van', 'engine_repair', g.van.repaired ? 1 : 0);
      }
      if (q.id === 'fence') {
        g.quests.setProgress('fence', 'fence', g.shelter.stage && g.shelter.stage('fence') >= 1 ? 1 : 0);
      }
      if (q.id === 'ammo') {
        g.quests.setProgress('ammo', 'ammo', inv.count('ammo'));
      }
      if (q.id === 'garden') {
        g.quests.setProgress('garden', 'garden', g.shelter.garden ? 1 : 0);
      }
    }
  }

  serialize() {
    return this.quests.map(q => ({
      id: q.id,
      state: q.state,
      progress: q.progress,
    }));
  }

  load(saved) {
    if (!Array.isArray(saved)) return;
    for (const s of saved) {
      const q = this.quests.find(x => x.id === s.id);
      if (!q) continue;
      q.state = s.state;
      q.progress = Array.isArray(s.progress) ? s.progress.slice() : q.progress;
    }
    this.active = this.quests.filter(q => q.state === 'active').map(q => q.id);
    this.complete = this.quests.filter(q => q.state === 'complete').map(q => q.id);
  }
}

// Objective text for the quest panel
export function currentMainObjective(game) {
  // first non-complete main quest with unmet objective
  for (const q of game.quests.quests) {
    if (!q.main) continue;
    if (q.state === 'complete') continue;
    if (q.state === 'active') {
      const idx = q.objectives.findIndex((o, i) => q.progress[i] < o.target);
      if (idx >= 0) return { quest: q, objective: q.objectives[idx], progress: q.progress[idx] };
    }
    return { quest: q, objective: q.objectives[0], progress: 0 }; // available milestone hint
  }
  return null;
}
