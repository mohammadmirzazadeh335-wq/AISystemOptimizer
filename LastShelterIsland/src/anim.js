// ============================================================
//  LAST SHELTER — rig animation state machine
//  Drives a rig's joints from game state.
// ============================================================
import { poseRig } from './rig.js';
import { clamp, lerp } from './util.js';

export class RigAnimator {
  constructor() {
    this.state = 'idle';
    this.phase = 0;
    this.speedNorm = 0;
    this.attackT = -1;    // -1 = not attacking
    this.hitT = -1;
    this.interactT = -1;
    this.deathT = -1;
    this.dead = false;
    this._deadPose = null;
    this.mode = 'player'; // 'player' | 'zombie'
  }

  setZombieMode(flag) { this.mode = flag ? 'zombie' : 'player'; }

  setState(s) { this.state = s; }
  triggerAttack() { this.attackT = 0; }
  triggerHit() { this.hitT = 0; }
  triggerInteract() { this.interactT = 0; }
  triggerDeath() { this.deathT = 0; this.dead = true; }
  reset() { this.dead = false; this.deathT = -1; this.attackT = -1; this.hitT = -1; this.interactT = -1; }

  update(dt, rig, opts = {}) {
    const moving = !!opts.moving;
    const jumping = !!opts.jumping;
    const sprinting = !!opts.sprinting;
    const targetSpeed = clamp(opts.speedNorm ?? 0, 0, 1.6);
    this.speedNorm = lerp(this.speedNorm, targetSpeed, Math.min(1, dt * 8));

    // advance timers
    if (this.attackT >= 0) { this.attackT += dt; if (this.attackT > 0.42) this.attackT = -1; }
    if (this.hitT >= 0) { this.hitT += dt; if (this.hitT > 0.5) this.hitT = -1; }
    if (this.interactT >= 0) { this.interactT += dt; if (this.interactT > 0.85) this.interactT = -1; }
    if (this.deathT >= 0) { this.deathT += dt; if (this.deathT > 1.2) this.deathT = Math.min(this.deathT, 1.2); }

    // phase for gait
    const freq = this.state === 'walk' ? 6.5 : this.state === 'run' || this.state === 'sprint' ? 11 : 7;
    if (moving && !this._dead && !jumping) this.phase += dt * freq * (0.6 + this.speedNorm * 0.9);
    const p = this.phase;

    // ---- pick pose ----
    let poseFn;
    if (this.dead && this.deathT >= 0) return this._poseDeath(rig, dt);
    if (this.attackT >= 0) return this._poseAttack(rig, dt);
    if (this.hitT >= 0) return this._poseHit(rig, dt);
    if (this.interactT >= 0) return this._poseInteract(rig, dt);
    if (jumping) return this._poseJump(rig, dt);

    const speed = this.speedNorm;
    const lean = clamp(0.06 + speed * 0.32, 0, 0.5);
    if (this.mode === 'zombie') {
      // zombies hunch and reach with arms
      const hunch = 0.38 + clamp(speed * 0.18, 0, 0.22);
      if (this.state === 'sprint' || this.state === 'run') return this._poseZombie(rig, p, speed, hunch, 0.9 + speed * 0.25);
      if (moving) return this._poseZombie(rig, p, speed, hunch, 0.7 + speed * 0.3);
      return this._poseZombieIdle(rig, p, hunch);
    }
    if (this.state === 'sprint') return this._poseSprint(rig, p, speed, lean);
    if (this.state === 'run') return this._poseRun(rig, p, speed, lean);
    if (moving) return this._poseWalk(rig, p, speed, lean);
    return this._poseIdle(rig, p, dt);
  }

  _poseZombieIdle(rig, p, hunch) {
    poseRig(rig, {
      waist: { x: hunch, y: 0, z: 0 },
      neck: { x: 0.18, y: 0, z: 0 },
      head: { x: 0.22, y: 0, z: 0 },
      armL: { x: -1.35, y: 0, z: -0.12 },
      armR: { x: -1.3, y: 0, z: 0.14 },
      elbowL: { x: -0.95 },
      elbowR: { x: -1.0 },
      legL: { x: 0.06, y: 0, z: 0 },
      kneeL: { x: -0.18 },
      legR: { x: -0.06, y: 0, z: 0 },
      kneeR: { x: -0.18 },
      root: { y: 0 },
    });
  }

  _poseZombie(rig, p, speed, hunch, reach) {
    const swing = Math.sin(p) * (0.4 + speed * 0.2);
    const swingR = -swing;
    poseRig(rig, {
      waist: { x: hunch + 0.05, y: 0, z: 0 },
      neck: { x: 0.2, y: 0, z: 0 },
      head: { x: 0.24, y: 0, z: 0 },
      armL: { x: -reach + swingR * 0.12, y: 0, z: -0.14 },
      armR: { x: -reach * 0.92 + swing * 0.12, y: 0, z: 0.16 },
      elbowL: { x: -0.95 + Math.abs(swing) * 0.3 },
      elbowR: { x: -1.0 + Math.abs(swing) * 0.3 },
      legL: { x: swing * 0.75, y: 0, z: 0 },
      kneeL: { x: -0.25 - Math.max(0, swing) * 0.45 },
      legR: { x: swingR * 0.75, y: 0, z: 0 },
      kneeR: { x: -0.25 - Math.max(0, swingR) * 0.45 },
      root: { y: Math.abs(Math.sin(p)) * 0.05 },
    });
  }

  // ---------------- states ----------------
  _poseIdle(rig, p, dt) {
    const breath = Math.sin(performance.now() * 0.0032) * 0.5 + 0.5;
    const bob = Math.sin(p * 0.5) * 0.012;
    poseRig(rig, {
      waist: { x: 0.02, y: 0, z: Math.sin(p * 0.4) * 0.015 },
      neck: { x: 0, y: 0, z: 0 },
      head: { x: -0.02 + breath * 0.03, y: Math.sin(p * 0.3) * 0.05, z: 0 },
      armL: { x: -0.06 + bob, y: 0, z: -0.06 },
      armR: { x: -0.38, y: 0, z: 0.12 },
      elbowL: { x: -0.32 },
      elbowR: { x: -0.7 },
      legL: { x: 0, y: 0, z: 0 },
      kneeL: { x: -0.08 },
      legR: { x: 0, y: 0, z: 0 },
      kneeR: { x: -0.08 },
      root: { y: bob * 0.4 },
    });
  }

  _poseWalk(rig, p, speed, lean) {
    const swing = Math.sin(p) * (0.42 + speed * 0.28);
    const swingR = -swing;
    const torso = 0.04 + Math.abs(Math.sin(p)) * 0.05;
    poseRig(rig, {
      waist: { x: lean, y: Math.sin(p * 0.5) * 0.06, z: Math.sin(p) * 0.05 },
      neck: { x: -lean * 0.35, y: 0, z: 0 },
      head: { x: lean * 0.15, y: 0, z: 0 },
      armL: { x: swingR * 0.75, y: 0, z: -0.08 + swingR * 0.1 },
      armR: { x: -swingR * 0.55 - 0.38, y: 0, z: 0.12 + swing * 0.05 },
      elbowL: { x: -0.35 + Math.abs(swing) * 0.25 },
      elbowR: { x: -0.65 + Math.abs(swing) * 0.2 },
      legL: { x: swing, y: 0, z: 0 },
      kneeL: { x: -0.15 - Math.max(0, swing) * 0.5 },
      legR: { x: swingR, y: 0, z: 0 },
      kneeR: { x: -0.15 - Math.max(0, swingR) * 0.5 },
      root: { y: Math.abs(Math.sin(p)) * 0.09 },
    });
  }

  _poseRun(rig, p, speed, lean) {
    const swing = Math.sin(p) * (0.6 + speed * 0.22);
    const swingR = -swing;
    const arm = Math.sin(p + Math.PI) * 0.85;
    poseRig(rig, {
      waist: { x: lean + 0.1, y: Math.sin(p * 0.5) * 0.1, z: 0 },
      neck: { x: -lean * 0.3, y: 0, z: 0 },
      head: { x: lean * 0.1, y: 0, z: 0 },
      armL: { x: arm * 0.9, y: 0, z: -0.06 },
      armR: { x: -arm * 0.65 - 0.38, y: 0, z: 0.15 },
      elbowL: { x: -0.5 + Math.abs(arm) * 0.35 },
      elbowR: { x: -0.65 + Math.abs(arm) * 0.3 },
      legL: { x: swing, y: 0, z: 0 },
      kneeL: { x: -0.25 - Math.max(0, swing) * 0.85 },
      legR: { x: swingR, y: 0, z: 0 },
      kneeR: { x: -0.25 - Math.max(0, swingR) * 0.85 },
      root: { y: Math.abs(Math.sin(p)) * 0.14 },
    });
  }

  _poseSprint(rig, p, speed, lean) {
    const swing = Math.sin(p) * 0.95;
    const swingR = -swing;
    const arm = Math.sin(p + Math.PI) * 1.1;
    poseRig(rig, {
      waist: { x: lean + 0.28, y: 0, z: 0 },
      neck: { x: -lean * 0.35, y: 0, z: 0 },
      head: { x: lean * 0.22, y: 0, z: 0 },
      armL: { x: arm * 1.0, y: 0, z: -0.12 },
      armR: { x: -arm * 0.55 - 0.4, y: 0, z: 0.18 },
      elbowL: { x: -0.55 + Math.abs(arm) * 0.4 },
      elbowR: { x: -0.7 + Math.abs(arm) * 0.3 },
      legL: { x: swing, y: 0, z: 0 },
      kneeL: { x: -0.3 - Math.max(0, swing) * 1.05 },
      legR: { x: swingR, y: 0, z: 0 },
      kneeR: { x: -0.3 - Math.max(0, swingR) * 1.05 },
      root: { y: Math.abs(Math.sin(p)) * 0.2 },
    });
  }

  _poseJump(rig, dt) {
    poseRig(rig, {
      waist: { x: 0.18, y: 0, z: 0 },
      neck: { x: -0.1, y: 0, z: 0 },
      head: { x: 0, y: 0, z: 0 },
      armL: { x: -1.15, y: 0, z: -0.35 },
      armR: { x: -1.35, y: 0, z: 0.4 },
      elbowL: { x: -0.5 },
      elbowR: { x: -0.9 },
      legL: { x: 0.85, y: 0, z: 0 },
      kneeL: { x: -1.25 },
      legR: { x: 0.65, y: 0, z: 0 },
      kneeR: { x: -1.05 },
      root: { y: 0.05 },
    });
  }

  _poseAttack(rig, dt) {
    const t = this.attackT / 0.42; // 0..1
    // wind-up (0..0.35) then strike (0.35..0.55) then recover
    let armX, elbowX, waistX, rootY = 0;
    if (t < 0.35) {
      const k = t / 0.35;
      armX = lerp(-0.38, -1.9, k * k);
      elbowX = lerp(-0.7, -0.15, k);
      waistX = lerp(0, 0.28, k);
    } else if (t < 0.6) {
      const k = (t - 0.35) / 0.25;
      armX = lerp(-1.9, 1.65, k * k);
      elbowX = lerp(-0.15, -0.25, k);
      waistX = lerp(0.28, -0.35, k);
      rootY = -0.05;
    } else {
      const k = (t - 0.6) / 0.4;
      armX = lerp(1.65, -0.38, k);
      elbowX = lerp(-0.25, -0.7, k);
      waistX = lerp(-0.35, 0, k);
    }
    poseRig(rig, {
      waist: { x: waistX, y: Math.sin(t * Math.PI) * 0.18, z: 0 },
      neck: { x: -waistX * 0.4, y: 0, z: 0 },
      head: { x: waistX * 0.2, y: 0, z: 0 },
      armL: { x: -0.15 - Math.abs(Math.sin(t * Math.PI)) * 0.3, y: 0, z: -0.1 },
      armR: { x: armX, y: 0, z: 0.25 },
      elbowL: { x: -0.35 },
      elbowR: { x: elbowX },
      legL: { x: -0.3, y: 0, z: 0 },
      kneeL: { x: -0.35 },
      legR: { x: 0.45, y: 0, z: 0 },
      kneeR: { x: -0.5 },
      root: { y: rootY },
    });
  }

  _poseHit(rig, dt) {
    const t = this.hitT / 0.5; // 0..1
    const k = clamp(1 - t, 0, 1);
    poseRig(rig, {
      waist: { x: -0.32 * k, y: 0, z: 0 },
      neck: { x: 0.24 * k, y: 0, z: 0.1 * k },
      head: { x: 0.18 * k, y: 0, z: 0 },
      armL: { x: -0.85 * k, y: 0, z: -0.55 * k },
      armR: { x: -0.85 * k, y: 0, z: 0.55 * k },
      elbowL: { x: -0.5 },
      elbowR: { x: -0.5 },
      legL: { x: 0.25 * k, y: 0, z: 0 },
      kneeL: { x: -0.4 },
      legR: { x: -0.25 * k, y: 0, z: 0 },
      kneeR: { x: -0.4 },
      root: { y: -0.05 * k },
    });
  }

  _poseInteract(rig, dt) {
    const t = this.interactT / 0.85; // 0..1
    const reach = Math.sin(Math.min(1, t * 2) * Math.PI) * 0.95; // extend then retract
    poseRig(rig, {
      waist: { x: 0.12, y: 0, z: 0 },
      neck: { x: -0.1, y: 0, z: 0 },
      head: { x: 0.1, y: 0, z: 0 },
      armL: { x: -0.1, y: 0, z: -0.12 },
      armR: { x: -reach, y: 0, z: 0.35 },
      elbowL: { x: -0.35 },
      elbowR: { x: -0.35 },
      legL: { x: -0.18, y: 0, z: 0 },
      kneeL: { x: -0.2 },
      legR: { x: 0.22, y: 0, z: 0 },
      kneeR: { x: -0.3 },
      root: { y: 0 },
    });
  }

  _poseDeath(rig, dt) {
    // fall to the ground (root rotates to side, head droops)
    const t = clamp(this.deathT / 0.9, 0, 1);
    const k = t * t;
    poseRig(rig, {
      waist: { x: k * 0.25, y: 0, z: k * 0.5 },
      neck: { x: k * 0.55, y: 0, z: 0 },
      head: { x: k * 0.7, y: 0, z: 0 },
      armL: { x: -0.5 * k, y: 0, z: -1.3 * k },
      armR: { x: -0.5 * k, y: 0, z: 1.3 * k },
      elbowL: { x: -0.6 },
      elbowR: { x: -0.6 },
      legL: { x: 0.45 * k, y: 0, z: 0.15 * k },
      kneeL: { x: -0.5 },
      legR: { x: 0.4 * k, y: 0, z: -0.15 * k },
      kneeR: { x: -0.45 },
      rootRot: { x: 0, y: 0, z: k * 1.62 },
    });
    return { done: t >= 1 };
  }

  // reset dead state (for revive)
  revive() { this.reset(); }
}
