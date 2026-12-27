// Input routing. Keyboard is handled by each app. Gamepads are read through the
// standard Gamepad API (Xbox/PlayStation/generic XInput-compatible pads): the
// D-pad and left stick become directions, A/B become confirm/back. Events are
// emitted only on the transition, so holding a button does not repeat.
import { bus } from './bus.js';

const DEADZONE = 0.5;
const state = new Map(); // gamepad index -> { prev: {dir, a, b, start} }
let running = false;

const DIRS = { 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

function readPad(pad) {
  const b = pad.buttons;
  const ax = pad.axes[0] || 0;
  const ay = pad.axes[1] || 0;
  let dir = null;
  if (b[12]?.pressed) dir = 'up';
  else if (b[13]?.pressed) dir = 'down';
  else if (b[14]?.pressed) dir = 'left';
  else if (b[15]?.pressed) dir = 'right';
  else if (ax < -DEADZONE) dir = 'left';
  else if (ax > DEADZONE) dir = 'right';
  else if (ay < -DEADZONE) dir = 'up';
  else if (ay > DEADZONE) dir = 'down';
  return { dir, a: !!b[0]?.pressed, b: !!b[1]?.pressed, start: !!b[9]?.pressed };
}

function poll() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const pad of pads) {
    if (!pad) continue;
    const cur = readPad(pad);
    const prev = state.get(pad.index)?.prev || { dir: null, a: false, b: false, start: false };
    if (cur.dir && cur.dir !== prev.dir) bus.emit('pad', { type: 'dir', dir: cur.dir, index: pad.index });
    if (cur.a && !prev.a) bus.emit('pad', { type: 'button', button: 'a', index: pad.index });
    if (cur.b && !prev.b) bus.emit('pad', { type: 'button', button: 'b', index: pad.index });
    if (cur.start && !prev.start) bus.emit('pad', { type: 'button', button: 'start', index: pad.index });
    state.set(pad.index, { prev: cur, id: pad.id });
  }
  requestAnimationFrame(poll);
}

export function startGamepadRouting() {
  if (running) return;
  running = true;
  window.addEventListener('gamepadconnected', (e) => bus.emit('pad:connected', { id: e.gamepad.id, index: e.gamepad.index }));
  window.addEventListener('gamepaddisconnected', (e) => {
    state.delete(e.gamepad.index);
    bus.emit('pad:disconnected', { id: e.gamepad.id, index: e.gamepad.index });
  });
  requestAnimationFrame(poll);
}

/** Currently connected gamepads, for the Controller settings page. */
export function connectedPads() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  return [...pads].filter(Boolean).map((p) => ({ id: p.id, index: p.index, buttons: p.buttons.length, axes: p.axes.length }));
}

export { DIRS };
