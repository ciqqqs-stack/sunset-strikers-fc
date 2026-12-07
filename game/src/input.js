// Keyboard and mouse input for Sunset Strikers.
//
// The game reads keys by their physical `code` (KeyW, ArrowUp, Space
// and friends) so layouts do not matter, and it remembers which keys
// were pressed *this frame* so a tap of Space passes once instead of
// once per frame while held. The pointer is tracked in canvas pixels
// so a click can pass towards a spot on the pitch.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.tapped = new Set();
    this.pointer = { x: 0, y: 0, inside: false };
    this.clicked = false;
    this.anyKey = false;
    this._onKeyDown = (event) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
        event.preventDefault();
      }
      if (!event.repeat) this.tapped.add(event.code);
      this.held.add(event.code);
      this.anyKey = true;
    };
    this._onKeyUp = (event) => this.held.delete(event.code);
    this._onBlur = () => {
      this.held.clear();
      this.tapped.clear();
    };
    this._onMove = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / Math.max(1, rect.width);
      const scaleY = this.canvas.height / Math.max(1, rect.height);
      this.pointer.x = (event.clientX - rect.left) * scaleX;
      this.pointer.y = (event.clientY - rect.top) * scaleY;
      this.pointer.inside = true;
    };
    this._onDown = (event) => {
      this._onMove(event);
      this.clicked = true;
      this.anyKey = true;
    };
    this._onLeave = () => {
      this.pointer.inside = false;
    };
    this._onContext = (event) => event.preventDefault();
  }

  attach() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    this.canvas.addEventListener('pointermove', this._onMove);
    this.canvas.addEventListener('pointerdown', this._onDown);
    this.canvas.addEventListener('pointerleave', this._onLeave);
    this.canvas.addEventListener('contextmenu', this._onContext);
  }

  /** True while any of the given codes is held down. */
  down(codes) {
    return codes.some((code) => this.held.has(code));
  }

  /** True if any of the given codes was tapped since the last frame. */
  tappedCode(codes) {
    return codes.some((code) => this.tapped.has(code));
  }

  /** Was any key or click seen since the last frame? */
  get anyTap() {
    return this.anyKey || this.clicked;
  }

  /** The click point of this frame, or null when there was no click. */
  clickPoint() {
    if (!this.clicked || !this.pointer.inside) return null;
    return { x: this.pointer.x, y: this.pointer.y };
  }

  /** Movement vector from WASD / arrows, normalised to length 1. */
  moveVector(keys) {
    let x = 0;
    let y = 0;
    if (this.down(keys.left)) x -= 1;
    if (this.down(keys.right)) x += 1;
    if (this.down(keys.up)) y -= 1;
    if (this.down(keys.down)) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  /** Call once per frame, after the game has read the input. */
  endFrame() {
    this.tapped.clear();
    this.clicked = false;
    this.anyKey = false;
  }
}
