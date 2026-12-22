// ============================================================
//  LAST SHELTER — tiny procedural WebAudio SFX synth
//  No audio assets required.
// ============================================================

class AudioSys {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
    this._amb = null;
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
    } catch (e) { /* audio unavailable */ }
  }

  setEnabled(v) {
    this.enabled = v;
    if (this.master) this.master.gain.value = v ? 0.45 : 0;
  }

  _env(freq, type, dur, vol = 0.5, slide = 0) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  // short noise burst
  _noise(dur, vol = 0.3, lowpass = 800) {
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
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t);
  }

  shoot() { this._noise(0.18, 0.5, 1400); this._env(180, 'square', 0.12, 0.25, -120); }
  melee() { this._noise(0.12, 0.4, 500); }
  hit()   { this._env(110, 'sawtooth', 0.18, 0.4, -40); }
  pickup(){ this._env(520, 'sine', 0.12, 0.3, 160); this._env(780, 'sine', 0.1, 0.2, 120); }
  craft() { this._env(420, 'triangle', 0.14, 0.3, 140); }
  hurt()  { this._env(90, 'sawtooth', 0.28, 0.4, -40); }
  heal()  { this._env(620, 'sine', 0.25, 0.25, 220); }
  refill(){ this._env(300, 'sine', 0.18, 0.3, 200); }
  quest() { this._env(440, 'sine', 0.16, 0.32, 120); setTimeout(()=>this._env(660, 'sine', 0.2, 0.3, 160), 130); }
  ui()    { this._env(680, 'sine', 0.06, 0.18, 60); }
  upgrade(){ this._env(380, 'triangle', 0.18, 0.3, 220); setTimeout(()=>this._env(560,'triangle',0.2,0.3,180), 120); }
  zombieDie(){ this._env(80, 'sawtooth', 0.4, 0.35, -30); this._noise(0.25, 0.3, 300); }
  roar()  { this._env(150, 'sawtooth', 0.5, 0.5, -90); this._noise(0.5, 0.3, 350); }
  engineStart(){ this._env(70, 'sawtooth', 0.6, 0.5, 60); }

  // Generic dispatch — used by game code
  play(name) {
    try {
      if (typeof this[name] === 'function') this[name]();
    } catch (e) { /* audio errors should not break game */ }
  }

  // Light ambient loop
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
