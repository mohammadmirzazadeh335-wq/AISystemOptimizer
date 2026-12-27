// ============================================================
//  LAST SHELTER — Story & World expansion
// ============================================================
// Five chapters, zone discovery, context-aware dialogue, and the
// Airport endgame (plane parts → fuel → prepare → reach → ambush → escape).
// All persistent state is in serialize()/load().

export const ZONE_META = [
  { id: 'shelter',   name: 'Raven Mansion',       cx: 0,   cz: 6,   r: 26,  color: 0x6b7a8a, icon: '🏘', accent: '#ffd98a',
    speech: { speaker: 'Dane', text: 'This is our nest. The roof is patched, the fence is mostly up — for now. This is where we start.' } },
  { id: 'city',      name: 'Kestrel Crossing',    cx: -46, cz: -6,  r: 30,  color: 0x707a86, icon: '🏙', accent: '#c9d4dd',
    speech: { speaker: 'Mara', text: 'Kestrel Crossing. Empty streets, a working pharmacy, and the dead that own the dark parts.' } },
  { id: 'forest',    name: 'Whisperwood',         cx: -16, cz: -42, r: 34,  color: 0x3f6a44, icon: '🌲', accent: '#a8e0a8',
    speech: { speaker: 'Dane', text: 'Whisperwood. Quiet during the day. Do not push deeper after dark.' } },
  { id: 'industrial',name: 'Ashford Yards',       cx: 44,  cz: -14, r: 30,  color: 0x6b655c, icon: '🏭', accent: '#d8c8a8',
    speech: { speaker: 'Mara', text: 'Ashford Yards. Half machines, half bone. The old dead still work the night shift.' } },
  { id: 'barracks',  name: 'Raven Barracks',      cx: 30,  cz: 38,  r: 28,  color: 0x5d6b52, icon: '🎖', accent: '#cfe4e0',
    speech: { speaker: 'Dane', text: 'Raven Barracks. Where the old squad was kept. Their equipment is still here.' } },
  { id: 'beach',     name: 'Driftline Docks',     cx: -40, cz: 46,  r: 30,  color: 0x8a6f52, icon: '⚓', accent: '#d8c8a8',
    speech: { speaker: 'Mara', text: 'Driftline Docks. The fog swallows the harbor every night. Mind the rot on the piers.' } },
  { id: 'hotel',     name: 'Coral Hotel',         cx: -32, cz: 40,  r: 18,  color: 0x8a6f8a, icon: '🏨', accent: '#e8c8d8',
    speech: { speaker: 'Mara', text: 'Coral Hotel. Locked rooms, empty beds, a smell of old perfume frozen in the walls.' } },
  { id: 'research',  name: 'Research Center',     cx: 62,  cz: -14, r: 18,  color: 0x4a5a6a, icon: '🧪', accent: '#b8d8f0',
    speech: { speaker: 'Mara', text: 'The outbreak began here. Every stain on the floor tells me what happened, once I find the notes.' } },
  { id: 'airport',   name: 'Raven Field Airport', cx: 6,   cz: -58, r: 40,  color: 0x5f6d77, icon: '✈', accent: '#ffd98a',
    speech: { speaker: 'Dane', text: 'Raven Field. Runway lights still on. This is where we leave.' } },
];

export const CHAPTERS = [
  { id: 'ch1', n: 1, title: 'Survive the Night', text: 'The light goes out. Raven Mansion becomes the only place we go.' },
  { id: 'ch2', n: 2, title: 'The Long Repair',   text: 'Wood, metal, patience. The island gives back — in bits.' },
  { id: 'ch3', n: 3, title: 'The Outbreak',      text: 'Something is wrong with Raven Island, and it is older than the dead.' },
  { id: 'ch4', n: 4, title: 'Fix the Fleet',     text: 'No way off the island without wheels and wings.' },
  { id: 'ch5', n: 5, title: 'Escape',            text: 'Raven Field. Plane ready. Then — run.' },
];

export class Story {
  constructor(game) {
    this.game = game;
    this.ZONE_META = ZONE_META;
    this.CHAPTERS = CHAPTERS;
    this.chapter = null;
    this.seen = new Set();           // dialog triggers already fired
    this.discovered = new Set();     // zone ids discovered
    this.chapterBannerShown = new Set();
    this.plane = {
      parts: false,          // hangar parts looted
      fuel: false,           // inventory has fuel for the plane
      prepared: false,       // plane prepped at the hangar
      reached: false,        // van / tank reached Raven Field
      challengeActive: false,// ambush zombie group spawned
      challengeDone: false,  // ambush killed
      activated: false,      // escape cinematic played
      killed: 0,
      spawnedFor: 0,
    };
    this._chapterShown = {};
  }

  // ---------- chapter helpers ----------
  chapterById(id) { return CHAPTERS.find(c => c.id === id) || null; }
  currentChapter() { return this.chapterById(this.chapter); }
  chapterIndex(id) { return CHAPTERS.findIndex(c => c.id === id); }

  advanceChapter(id) {
    if (this.chapter === id) return;
    if (this.chapterIndex(id) < this.chapterIndex(this.chapter)) return;
    this.chapter = id;
    const ch = this.chapterById(id);
    if (ch) {
      this.game.showToast?.(`📖 Chapter ${ch.n} — ${ch.title}`, 'info');
      if (!this.chapterBannerShown.has(id)) {
        this.chapterBannerShown.add(id);
        this.game.ui?.showChapterBanner?.(ch.title, ch.text);
      }
    }
  }

  // ---------- zone discovery ----------
  update(dt) {
    const g = this.game;
    const p = g.activeVehicle?.driving ? g.activeVehicle : g.player;
    if (!p) return;
    const pos = { x: p.x ?? p.pos.x, z: p.z ?? p.pos.z };
    for (const z of ZONE_META) {
      if (this.discovered.has(z.id)) continue;
      const d = dist2(pos.x, pos.z, z.cx, z.cz);
      if (d < z.r) {
        this.discovered.add(z.id);
        const zone = this._zoneInfo(z.id);
        this.game.showToast?.(`${z.icon} Discovered: ${z.name}`, 'success');
        this.fireDialogue(`zone:${z.id}`, z.speech.speaker, `${z.speech.text}`);
        this.game.audio?.play('quest');
      }
    }
  }

  _zoneInfo(id) { return ZONE_META.find(z => z.id === id) || null; }

  // ---------- dialogue ----------
  fireDialogue(key, speaker, text, opts = {}) {
    if (!text) return false;
    if (!opts.repeat && this.seen.has(key)) return false;
    if (!opts.repeat) this.seen.add(key);
    this.game.ui?.showDialogue?.(speaker, text, opts);
    return true;
  }

  // siege / chapter-start / etc.
  onNightSiege(isNight) {
    if (isNight) this.fireDialogue('siege-night', 'Mara', 'The dead are coming to the mansion. Stay inside.', { repeat: false });
  }
  onDawn(isNight) {
    if (!isNight) this.fireDialogue('dawn', 'Dane', 'Dawn. They are quiet now.', { repeat: false });
  }
  onQuestComplete(qId, title) {
    this.fireDialogue(`quest-done:${qId}`, 'Dane', `${title} — done. Good work.`, { repeat: false });
  }
  onQuestStart(qId, title) {
    this.fireDialogue(`quest-start:${qId}`, 'Mara', `New mission: ${title}. Let us go.`, { repeat: false });
  }

  // ---------- plane / endgame ----------
  // called every frame from main.js update
  updatePlane(dt) {
    if (this.plane.activated) return;
    const p = this.plane;
    if (!p.parts || p.fuel) return;
    if ((this.game.inventory?.count('fuel') ?? 0) >= 3) {
      p.fuel = true;
      this.fireDialogue('plane-fuel', 'Dane', 'Fuel is in the tank. Now we need to get the plane out of here.', { repeat: false });
      this.game.quests?.track('airport', 'fuel', 1);
    }
  }

  // mark progress through steps; reject if not ready
  setPlanePartsLooted() {
    if (this.plane.parts) return true;
    this.plane.parts = true;
    this.fireDialogue('plane-parts', 'Dane', 'Parts secured. The engine should spin if we can get her running.', { repeat: false });
    return true;
  }

  setPlaneFuelConfirmed() {
    if (this.plane.fuel) return true;
    if ((this.game.inventory?.count('fuel') ?? 0) < 3) return false;
    this.plane.fuel = true;
    return true;
  }

  setPlanePrepared() {
    if (!this.plane.parts || !this.plane.fuel) return false;
    this.plane.prepared = true;
    this.fireDialogue('plane-ready', 'Dane', 'Plane ready. If we can survive the ambush, we are out of here.', { repeat: false });
    return true;
  }

  setPlaneReached() {
    if (!this.plane.prepared) return false;
    this.plane.reached = true;
    this.fireDialogue('plane-reached', 'Dane', 'Airport. There it is. Plane ready for takeoff.', { repeat: false });
    return true;
  }

  onChallenge() {
    if (!this.plane.reached || this.plane.challengeActive || this.plane.challengeDone || this.plane.activated) return false;
    this.plane.challengeActive = true;
    this.plane.killed = 0;
    this.plane.spawnedFor = 6;
    this.fireDialogue('plane-ambush', 'Mara', 'Something is coming at the runway. They want us stopped — stand your ground!', { repeat: false });
    return true;
  }

  registerKill() {
    if (this.plane.activated || !this.plane.challengeActive) return;
    this.plane.killed = Math.min(this.plane.killed + 1, this.plane.spawnedFor);
    if (this.plane.killed >= this.plane.spawnedFor) {
      this.plane.challengeActive = false;
      this.plane.challengeDone = true;
      this.game.quests?.track?.('airport', 'challenge', 1);
      this.fireDialogue('plane-cleared', 'Mara', 'Runway clear. Take us home.', { repeat: false });
    }
  }

  activated() {
    if (this.plane.activated) return false;
    if (!this.plane.challengeDone) return false;
    this.plane.activated = true;
    return true;
  }

  planeReady() {
    return this.plane.prepared && this.plane.reached && this.plane.challengeDone && !this.plane.activated;
  }

  // ---------- save / load ----------
  serialize() {
    return {
      chapter: this.chapter,
      seen: Array.from(this.seen),
      discovered: Array.from(this.discovered),
      chapterBannerShown: Array.from(this.chapterBannerShown),
      plane: { ...this.plane },
    };
  }

  load(data) {
    if (!data) return;
    this.chapter = data.chapter !== undefined ? data.chapter : null;
    this.seen = new Set(Array.isArray(data.seen) ? data.seen : []);
    this.discovered = new Set(Array.isArray(data.discovered) ? data.discovered : []);
    this.chapterBannerShown = new Set(Array.isArray(data.chapterBannerShown) ? data.chapterBannerShown : []);
    const p = data.plane || {};
    Object.assign(this.plane, p);
  }
}

function dist2(x, z, dx, dz) {
  return Math.hypot(x - dx, z - dz);
}
