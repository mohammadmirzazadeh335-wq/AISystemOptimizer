// ============================================================
//  LAST SHELTER — quests (story-driven, chapter-gated)
// ============================================================

export const CHAPTERS = [
  { id: 'ch1', n: 1, title: 'Survive the Night' },
  { id: 'ch2', n: 2, title: 'The Long Repair' },
  { id: 'ch3', n: 3, title: 'The Outbreak' },
  { id: 'ch4', n: 4, title: 'Fix the Fleet' },
  { id: 'ch5', n: 5, title: 'Escape' },
];

export const QUEST_DEFS = [
  // ---- main story chain (chapters 1–5) ----
  {
    id: 'intro', chapter: 'ch1', main: true,
    title: 'Survive the Night',
    text: 'Explore the shelter and make sure you have supplies.',
    objectives: [
      { id: 'loot_shelter', text: 'Loot the shelter (visit the wardrobe)', count: 1, target: 1 },
      { id: 'find_knife',    text: 'Find a weapon or tool', count: 1, target: 1 },
    ],
  },
  {
    id: 'supplies', chapter: 'ch2', main: true, requires: ['intro'],
    title: 'The Resupply',
    text: 'Seek out materials to rebuild the shelter.',
    objectives: [
      { id: 'wood',  text: 'Find 10 wood', count: 0, target: 10, track: 'wood' },
      { id: 'metal', text: 'Find 8 metal scrap', count: 0, target: 8, track: 'metal' },
    ],
  },
  {
    id: 'shelter', chapter: 'ch2', main: true, requires: ['supplies'],
    title: 'Rebuild the Mansion',
    text: 'Repair the shelter stages so the mansion can be lived in.',
    objectives: [
      { id: 'upgrades', text: 'Complete 3 repairs', count: 0, target: 3, track: 'upgrades' },
    ],
  },
  {
    id: 'generator', chapter: 'ch3', main: true, requires: ['shelter'],
    title: 'Bring the Generator Online',
    text: 'Bring the shelter generator to full strength.',
    objectives: [
      { id: 'gen', text: 'Complete the generator (Active)', count: 0, target: 1, track: 'generator' },
    ],
  },
  {
    id: 'research', chapter: 'ch3', main: true, requires: ['generator'],
    title: 'Find the Outbreak',
    text: 'Search the Research Center for the notes behind the epidemic.',
    objectives: [
      { id: 'notes', text: 'Find 1 research note', count: 0, target: 1, track: 'notes' },
    ],
  },
  {
    id: 'pharmacy', chapter: 'ch3', main: true, requires: ['research'],
    title: 'Find Medicine',
    text: 'Take medicine from the pharmacy in Kestrel Crossing.',
    objectives: [
      { id: 'medicine', text: 'Take medicine from the pharmacy', count: 0, target: 1, track: 'medicine' },
    ],
  },
  {
    id: 'van', chapter: 'ch4', main: true, requires: ['pharmacy'],
    title: 'Fix the Van',
    text: 'Repair the van so it can carry us out.',
    objectives: [
      { id: 'fuel',  text: 'Find fuel (3)', count: 0, target: 3, track: 'fuel' },
      { id: 'engine_repair', text: 'Repair the van', count: 0, target: 1, track: 'van_repaired' },
    ],
  },
  {
    id: 'tank', chapter: 'ch4', main: true, requires: ['van'],
    title: 'Repair the Tank',
    text: 'Dane wants the recon tank ready to roll.',
    objectives: [
      { id: 'tank_repaired', text: 'Repair the tank', count: 0, target: 1, track: 'tank_repaired' },
    ],
  },
  {
    id: 'airport', chapter: 'ch5', main: true, requires: ['van', 'tank'],
    title: 'Escape Raven Island',
    text: 'Prepare the plane, beat the ambush, and leave.',
    objectives: [
      { id: 'parts',     text: 'Find the plane parts at the hangar', count: 0, target: 1 },
      { id: 'fuel',      text: 'Find fuel for the plane (3)', count: 0, target: 1 },
      { id: 'prepare',   text: 'Prepare the plane', count: 0, target: 1 },
      { id: 'reach',     text: 'Drive to Raven Field', count: 0, target: 1 },
      { id: 'challenge', text: 'Defeat the ambush', count: 0, target: 1 },
      { id: 'escape',    text: 'Leave the island', count: 0, target: 1 },
    ],
    track: 'airport',
  },

  // ---- side quests ----
  {
    id: 'doctor', chapter: 'ch2', main: false, requires: ['intro'],
    title: "Doctor's Notes",
    text: "Look around the Industrial yard for Mara's old research notes.",
    objectives: [
      { id: 'notes', text: 'Find the research notes', count: 0, target: 1, track: 'notes' },
    ],
  },
  {
    id: 'fence', chapter: 'ch2', main: false, requires: ['shelter'],
    title: 'Perimeter',
    text: 'Build a fence around the shelter.',
    objectives: [
      { id: 'fence', text: 'Build the perimeter fence', count: 0, target: 1, track: 'fence' },
    ],
  },
  {
    id: 'ammo', chapter: 'ch2', main: false, requires: ['supplies'],
    title: 'Ammo Run',
    text: 'Craft ammo for the sidearm.',
    objectives: [
      { id: 'ammo', text: 'Craft 20 ammo', count: 0, target: 20, track: 'ammo' },
    ],
  },
  {
    id: 'garden', chapter: 'ch2', main: false, requires: ['intro'],
    title: 'A Green Thumb',
    text: 'Plant a small garden at the shelter.',
    objectives: [
      { id: 'garden', text: 'Plant the garden', count: 0, target: 1, track: 'garden' },
    ],
  },
  {
    id: 'companions', chapter: 'ch2', main: false, requires: ['intro'],
    title: 'Keep Them Alive',
    text: 'Look after your companions by checking their health.',
    objectives: [
      { id: 'rest', text: 'Rest both companions at the shelter', count: 0, target: 1, track: 'rest' },
    ],
  },
  {
    id: 'keys', chapter: 'ch2', main: false, requires: ['intro'],
    title: 'Locked Rooms',
    text: 'Find the missing keys to the locked rooms on the island.',
    objectives: [
      { id: 'locked', text: 'Unlock the locked buildings', count: 0, target: 2, track: 'locked' },
    ],
  },
  {
    id: 'tech', chapter: 'ch2', main: false, requires: ['supplies'],
    title: 'Tech Run',
    text: 'Haul copper wire and circuits for Dane.',
    objectives: [
      { id: 'wire', text: 'Collect 10 wire', count: 0, target: 10, track: 'wire' },
    ],
  },
  {
    id: 'medic', chapter: 'ch3', main: false, requires: ['pharmacy'],
    title: 'Field Clinic',
    text: 'Stock up on bandages and medicine for Mara.',
    objectives: [
      { id: 'meds', text: 'Find 8 medicine or bandages', count: 0, target: 8, track: 'meds' },
    ],
  },
  {
    id: 'fuel', chapter: 'ch3', main: false, requires: ['generator'],
    title: 'Fuel Cache',
    text: 'Stock up fuel for the fleet.',
    objectives: [
      { id: 'fuel', text: 'Find 8 fuel', count: 0, target: 8, track: 'fuel' },
    ],
  },
  {
    id: 'sight', chapter: 'ch3', main: false, requires: ['intro'],
    title: 'Survey the Island',
    text: 'Walk the whole island and map its zones.',
    objectives: [
      { id: 'zones', text: 'Discover all 9 zones', count: 0, target: 9, track: 'zones' },
    ],
  },
  {
    id: 'outbreak', chapter: 'ch3', main: false, requires: ['research'],
    title: 'Unravel the Outbreak',
    text: 'Get to the bottom of the epidemic.',
    objectives: [
      { id: 'notes2', text: 'Find 2 research notes', count: 0, target: 2, track: 'notes' },
    ],
  },
  {
    id: 'darkness', chapter: 'ch3', main: false, requires: ['shelter'],
    title: 'Night Watch',
    text: 'Survive a night siege.',
    objectives: [
      { id: 'survive', text: 'Survive a full night siege', count: 0, target: 1, track: 'survive' },
    ],
  },
];

export class QuestSystem {
  constructor(game) {
    this.game = game;
    this.quests = QUEST_DEFS.map(q => ({
      ...q,
      state: 'available',
      progress: q.objectives.map(() => 0),
    }));
    this.active = [];
    this.complete = [];
  }

  def(id) { return this.quests.find(q => q.id === id); }
  byChapter(id) { return this.quests.filter(q => q.chapter === id); }

  // prerequisite-gate helper
  isUnlocked(qOrId) {
    const q = typeof qOrId === 'string' ? this.def(qOrId) : qOrId;
    if (!q) return false;
    if (!Array.isArray(q.requires) || q.requires.length === 0) return true;
    return q.requires.every(id => this.isComplete(id));
  }

  start(id) {
    const q = this.quests.find(q => q.id === id);
    if (!q || q.state !== 'available') return false;
    if (!this.isUnlocked(q)) return false;
    q.state = 'active';
    if (!this.active.includes(id)) this.active.push(id);
    this.game.questsChanged?.();
    this.game.story?.onQuestStart(q.id, q.title);
    return true;
  }

  completeQuest(id) {
    const q = this.quests.find(q => q.id === id);
    if (!q || q.state !== 'active') return;
    q.state = 'complete';
    this.active = this.active.filter(x => x !== id);
    this.complete.push(id);
    this.game.questsChanged?.();
    this.game.story?.onQuestComplete(q.id, q.title);
  }

  isComplete(id) { const q = this.quests.find(q => q.id === id); return q && q.state === 'complete'; }
  isActive(id) { return this.active.includes(id); }
  isAvailable(id) { const q = this.quests.find(q => q.id === id); return q && q.state === 'available'; }

  // auto-start any quest whose prerequisites are fulfilled
  syncUnlocks() {
    let any = false;
    for (const q of this.quests) {
      if (q.state !== 'available') continue;
      if (this.isUnlocked(q)) {
        if (this.start(q.id)) any = true;
      }
    }
    return any;
  }

  chapterComplete(chapterId) {
    const mains = this.byChapter(chapterId).filter(q => q.main);
    if (!mains.length) return false;
    return mains.every(q => q.state === 'complete');
  }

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
    for (const q of this.quests) {
      if (q.state !== 'active') continue;
      if (q.id === 'supplies') {
        g.quests.setProgress('supplies', 'wood', inv.count('wood'));
        g.quests.setProgress('supplies', 'metal', inv.count('metal'));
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
      if (q.id === 'tank') {
        g.quests.setProgress('tank', 'tank_repaired', g.tank.repaired ? 1 : 0);
      }
      if (q.id === 'research') {
        g.quests.setProgress('research', 'notes', inv.count('note'));
      }
      if (q.id === 'outbreak') {
        g.quests.setProgress('outbreak', 'notes2', inv.count('note'));
      }
      if (q.id === 'pharmacy') {
        g.quests.setProgress('pharmacy', 'medicine', inv.count('medicine') > 0 ? 1 : 0);
      }
      if (q.id === 'medic') {
        g.quests.setProgress('medic', 'meds', inv.count('medicine') + inv.count('bandage'));
      }
      if (q.id === 'fuel') {
        g.quests.setProgress('fuel', 'fuel', inv.count('fuel'));
      }
      if (q.id === 'fence') {
        g.quests.setProgress('fence', 'fence', g.shelter.stage && g.shelter.stage('fence') >= 1 ? 1 : 0);
      }
      if (q.id === 'ammo') {
        g.quests.setProgress('ammo', 'ammo', inv.count('ammo'));
      }
      if (q.id === 'tech') {
        g.quests.setProgress('tech', 'wire', inv.count('wire'));
      }
      if (q.id === 'garden') {
        g.quests.setProgress('garden', 'garden', g.shelter.garden ? 1 : 0);
      }
      if (q.id === 'sight' && g.story) {
        g.quests.setProgress('sight', 'zones', g.story.discovered.size);
      }
      if (q.id === 'keys') {
        const locked = g.world.interactables.filter(i => i.locked && i._consumed);
        g.quests.setProgress('keys', 'locked', locked.length);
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
  for (const q of game.quests.quests) {
    if (!q.main) continue;
    if (q.state === 'complete') continue;
    if (q.state === 'active') {
      const idx = q.objectives.findIndex((o, i) => q.progress[i] < o.target);
      if (idx >= 0) return { quest: q, objective: q.objectives[idx], progress: q.progress[idx] };
      return null; // active but all objectives done (shouldn't render)
    }
    // gated quest: only show a hint when it is actually usable
    if (q.state === 'available' && game.quests.isUnlocked(q)) {
      return { quest: q, objective: q.objectives[0], progress: 0 };
    }
  }
  return null;
}

// first active chapter: the chapter whose mains are not all complete
export function currentChapter(game) {
  if (!game.quests) return null;
  const by = CHAPTERS.map(ch => ({
    chapter: ch,
    mains: game.quests.byChapter(ch.id).filter(q => q.main),
  }));
  for (const { chapter, mains } of by) {
    if (!mains.length) continue;
    if (!mains.every(q => q.state === 'complete')) return chapter;
  }
  return null;
}
