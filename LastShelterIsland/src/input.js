// ============================================================
//  LAST SHELTER — keyboard/mouse input
//  Keys: WASD move · Shift sprint · Space jump · E interact
//        LMB attack/shoot · RMB aim · R reload · F flashlight
//        I inventory · C crafting · Q missions · M map · Esc pause
// ============================================================
export class Input {
  constructor() {
    this.keys = new Set();
    this.move = { x: 0, z: 0 };
    this.vertical = 0;   // -1..1 (W forward, S back)
    this.horizontal = 0; // -1..1 (A left, D right)
    this.sprint = false;
    this.jump = false;
    this.attack = false;       // edge trigger
    this.interact = false;     // edge trigger
    this.reload = false;       // edge trigger
    this.toggleFlashlight = false; // edge
    this.toggleDrive = false;
    this.toggleInventory = false;
    this.toggleCrafting = false;
    this.toggleMap = false;
    this.toggleQuests = false;
    this.toggleShelter = false;
    this.toggleVehicle = false;
    this.togglePause = false;
    this.toggleDebug = false;
    this.toggleView = false;  // edge trigger: First/Third person toggle
    this.mouse = { x: 0, y: 0, down: false, dx: 0, dy: 0 };
    this.aim = false;          // right mouse button held (aim / ADS)
    this.pointerLocked = false;
    this._setup();
  }

  _setup() {
    window.addEventListener('keydown', (e) => this._onKey(e, true));
    window.addEventListener('keyup', (e) => this._onKey(e, false));
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement) {
        this.mouse.dx += e.movementX;
        this.mouse.dy += e.movementY;
        this.mouse.x = e.movementX;
        this.mouse.y = e.movementY;
      }
    });
    window.addEventListener('mousedown', (e) => {
      if (e.button === 0 && document.pointerLockElement) this.mouse.down = true;
      if (e.button === 2 && document.pointerLockElement) this.aim = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.down = false;
      if (e.button === 2) this.aim = false;
    });
    // right-click = aim; never open the browser context menu over the game
    window.addEventListener('contextmenu', (e) => {
      if (document.pointerLockElement || (this.pointerLocked)) e.preventDefault();
    });
    // release all buttons when the pointer lock is lost (e.g. Esc)
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement) {
        this.mouse.down = false;
        this.aim = false;
      }
    });
  }

  _onKey(e, down) {
    const c = e.code;
    if (down) this.keys.add(c); else this.keys.delete(c);
    // edge-trigger flags
    if (down) {
      if (c === 'KeyE') this.interact = true;
      if (c === 'KeyF') this.toggleFlashlight = true;
      if (c === 'KeyR') this.reload = true;
      if (c === 'KeyM') this.toggleMap = true;
      if (c === 'KeyI') this.toggleInventory = true;
      if (c === 'KeyC') this.toggleCrafting = true;
      if (c === 'KeyQ') this.toggleQuests = true;
      if (c === 'KeyV') this.toggleVehicle = true;
      if (c === 'KeyG') this.toggleDrive = true;
      if (c === 'Escape' && !document.pointerLockElement) this.togglePause = true;
      if (c === 'KeyP') this.togglePause = true;
      if (c === 'F3') this.toggleDebug = true;
      if (c === 'KeyH') this.toggleView = true;
    }
    // any keydown prevents browser scroll
    if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(c)) e.preventDefault();
  }

  get key() { return (c) => this.keys.has(c); }

  verticalInput() {
    let v = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) v += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) v -= 1;
    return v;
  }
  horizontalInput() {
    let h = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) h -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) h += 1;
    return h;
  }

  // consume edge triggers — call once per frame end
  endFrame() {
    this.attack = false; this.interact = false; this.reload = false;
    this.toggleFlashlight = false;
    this.toggleDrive = false; this.toggleInventory = false; this.toggleCrafting = false;
    this.toggleMap = false; this.toggleQuests = false; this.toggleShelter = false;
    this.toggleVehicle = false; this.togglePause = false; this.toggleDebug = false; this.toggleView = false;
    this.mouse.dx = 0; this.mouse.dy = 0;
  }
}
