// ============================================================
//  LAST SHELTER — positional-ish WebAudio SFX + ambient layers
//  No continuous background music; sparse, context-aware ambient.
//  Layered: wind, rain, port waves, generator hum, engine hum.
// ============================================================

class AudioSys {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
    this._amb = null;
    // spatial listener
    this.listenerPos = { x: 0, z: 0 };
    this.listenerYaw = 0;
    // ambient gain nodes
    this._windGain = null;
    this._rainGain = null;
    this._portGain = null;
    this._genGain = null;
    this._engineGain = null;
    this._zombieGain = null;
    this._stingerCooldown = 0;
    this._stepCooldown = 0;
  }

  resume() {
    try { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) {}
  }

  init() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.45;
      this.master.connect(this.ctx.destination);
      this._startAmbientLayers();
    } catch (e) { /* audio unavailable */ }
  }

  setEnabled(v) {
    this.enabled = v;
    if (this.master) this.master.gain.value = v ? 0.45 : 0;
  }

  // -------- listener position --------
  setListener(x, z, yaw = 0) {
    this.listenerPos = { x, z };
    this.listenerYaw = yaw;
  }

  // pan -1..1 for a world position relative to listener
  panFor(x, z) {
    const dx = x - this.listenerPos.x, dz = z - this.listenerPos.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < 0.001) return 0;
    const fx = Math.sin(this.listenerYaw), fz = Math.cos(this.listenerYaw);
    const rx = fx * -1, rz = fz * 1;
    const dot = dx * -rx + dz * -rz;
    return Math.max(-1, Math.min(1, dot / d));
  }

  // distance 0..1 (1 = close)
  proximity(x, z, maxD = 40) {
    const dx = x - this.listenerPos.x, dz = z - this.listenerPos.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    return Math.max(0, 1 - d / maxD);
  }

  // -------- generic tone helpers --------
  _env(freq, type, dur, vol = 0.5, slide = 0, pan = 0) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (pan !== 0 && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p); p.connect(this.master);
    } else {
      g.connect(this.master);
    }
    osc.connect(g);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  // short noise burst (pan optional)
  _noise(dur, vol = 0.3, lowpass = 800, pan = 0, high = 0) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = lowpass;
    if (high) { filt.Q.value = 0.6; }
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt).connect(g);
    if (pan !== 0 && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p); p.connect(this.master);
    } else {
      g.connect(this.master);
    }
    src.start(t);
  }

  // -------- existing one-shots (kept, with pan support) --------
  shoot() { this._noise(0.18, 0.5, 1400); this._env(180, 'square', 0.12, 0.25, -120); }
  melee() { this._noise(0.12, 0.4, 500); }
  hit()   { this._env(110, 'sawtooth', 0.18, 0.4, -40); }
  pickup(){ this._env(520, 'sine', 0.12, 0.3, 160); this._env(780, 'sine', 0.1, 0.2, 120); }
  craft() { this._env(420, 'triangle', 0.14, 0.3, 140); }
  hurt()  { this._env(90, 'sawtooth', 0.28, 0.4, -40); }
  heal()  { this._env(620, 'sine', 0.25, 0.25, 220); }
  refill(){ this._env(300, 'sine', 0.18, 0.3, 200); }
  quest() { this._env(440, 'sine', 0.16, 0.32, 120); setTimeout(() => this._env(660, 'sine', 0.2, 0.3, 160), 130); }
  ui()    { this._env(680, 'sine', 0.06, 0.18, 60); }
  upgrade(){ this._env(380, 'triangle', 0.18, 0.3, 220); setTimeout(() => this._env(560, 'triangle', 0.2, 0.3, 180), 120); }
  zombieDie(){ this._env(80, 'sawtooth', 0.4, 0.35, -30); this._noise(0.25, 0.3, 300); }
  roar()  { this._env(150, 'sawtooth', 0.5, 0.5, -90); this._noise(0.5, 0.3, 350); }
  engineStart(){ this._env(70, 'sawtooth', 0.6, 0.5, 60); }
  chapterStinger() {
    if (this._stingerCooldown > 0) return;
    this._stingerCooldown = 0.8;
    this._env(180, 'sine', 0.5, 0.22, 60);
    this._env(240, 'sine', 0.6, 0.14, 40);
  }

  // -------- NEW interaction one-shots --------
  footstep(pan = 0, vol = 0.28) {
    this._noise(0.07, vol, 420, pan);
  }
  zombieMoan(pan = 0, vol = 0.22) {
    this._env(75 + Math.random() * 40, 'sawtooth', 0.7, vol, -30, pan);
    this._noise(0.4, vol * 0.5, 240, pan);
  }
  doorCreak(pan = 0) {
    this._env(140 + Math.random() * 80, 'sawtooth', 0.24, 0.16, -90, pan);
  }
  engineHum() {
    // short-ish rumble (called per frame while driving, throttled by caller)
    this._env(55, 'sawtooth', 0.35, 0.18, 45);
  }
  generatorHum() {
    this._env(110, 'square', 0.5, 0.12, 0);
  }

  // -------- ambient layers --------
  _startAmbientLayers() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const master = this.master;
    const noise = this._noiseBuffer(ctx);
    const mk = (type, freq, q = 0.7) => {
      const filt = ctx.createBiquadFilter();
      filt.type = type; filt.frequency.value = freq; filt.Q.value = q;
      const src = ctx.createBufferSource();
      src.buffer = noise; src.loop = true;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(filt).connect(g).connect(master);
      src.start();
      return { src, filt, g };
    };
    this._wind = mk('lowpass', 320);
    this._rain = mk('bandpass', 1600, 0.6);
    this._port = mk('lowpass', 240);
    this._gen = mk('lowpass', 130, 1.2);
    this._engine = mk('lowpass', 180, 0.8);
  }

  _noiseBuffer(ctx) {
    if (this._cachedNoise) return this._cachedNoise;
    const len = 2 * ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1);
    this._cachedNoise = buf;
    return buf;
  }

  // called each frame by game
  setAmbience(levels) {
    // levels: { wind, rain, port, generator, engine, zombie } each 0..1
    if (!this.ctx) return;
    const targets = [
      ['_wind', levels.wind || 0],
      ['_rain', levels.rain || 0],
      ['_port', levels.port || 0],
      ['_gen', levels.generator || 0],
      ['_engine', levels.engine || 0],
    ];
    for (const [key, lvl] of targets) {
      const layer = this[key];
      if (!layer) continue;
      const g = layer.g.gain;
      const target = lvl * 0.09;
      g.setTargetAtTime(target, this.ctx.currentTime, 0.6);
    }
  }

  updateAmbient(dt) {
    if (this._stingerCooldown > 0) this._stingerCooldown = Math.max(0, this._stingerCooldown - dt);
    if (this._stepCooldown > 0) this._stepCooldown = Math.max(0, this._stepCooldown - dt);
  }

  // footstep throttle helper — returns true when a step should sound
  footstepReady() {
    if (this._stepCooldown > 0) return false;
    this._stepCooldown = 0.34;
    return true;
  }

  // generic dispatch — used by game code
  play(name, pan = 0) {
    try {
      if (typeof this[name] === 'function') this[name](pan);
    } catch (e) { /* audio errors should not break game */ }
  }

  // Light ambient loop — kept for legacy callers
  ambient(level = 0.05) {
    if (!this.enabled || !this.ctx) return;
    if (this._amb) return;
    const len = 2 * this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
    const src = this.ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filt = this.ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 300;
    const g = this.ctx.createGain(); g.gain.value = 0.035;
    src.connect(filt).connect(g).connect(this.master);
    src.start();
    this._amb = { src, g };
  }
}

export const audio = new AudioSys();
