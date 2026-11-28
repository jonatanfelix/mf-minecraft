// Rootrise — keyboard and mouse. Pointer lock for looking, clicks for breaking and
// planting, digits and the wheel for the hotbar. Game-level keys are passed upward.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.lookX = 0;
    this.lookY = 0;
    this.onBreak = null;
    this.onPlace = null;
    this.onSelect = null;
    this.onCycle = null;
    this.onKey = null;
    this.onLockChange = null;

    canvas.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== canvas) return;
      e.preventDefault();
      if (e.button === 0) this.onBreak?.();
      else if (e.button === 2) this.onPlace?.();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      if (document.pointerLockElement !== canvas) return;
      e.preventDefault();
      this.onCycle?.(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });

    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== this.canvas) return;
      this.lookX += e.movementX || 0;
      this.lookY += e.movementY || 0;
    });

    window.addEventListener('keydown', (e) => {
      if (e.repeat) {
        this.keys.add(e.code);
        return;
      }
      this.keys.add(e.code);
      if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4') {
        this.onSelect?.(Number(e.code.slice(5)) - 1);
      }
      this.onKey?.(e.code, e);
    });

    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('pointerlockchange', () => this.onLockChange?.(document.pointerLockElement === this.canvas));
  }

  get locked() {
    return document.pointerLockElement === this.canvas;
  }

  lock() {
    if (document.pointerLockElement === this.canvas) return;
    try {
      const p = this.canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      /* a browser may refuse without a gesture; the pause screen explains */
    }
  }

  unlock() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  takeLook() {
    const out = { x: this.lookX, y: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return out;
  }

  moveAxis() {
    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;
    return {
      forward,
      strafe,
      jump: this.keys.has('Space'),
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
    };
  }
}
