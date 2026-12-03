export class Input {
  keys = new Set<string>();
  prevKeys = new Set<string>();
  mouseX = 0;
  mouseY = 0;
  mouseDown = false;
  mouseJustPressed = false;
  mouseJustReleased = false;

  virtualMoveX = 0;
  virtualMoveY = 0;

  isTouchDevice = false;

  private justPressedSet = new Set<string>();
  private justReleasedSet = new Set<string>();

  private aimingTouchId: number | null = null;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchStartTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (!this.keys.has(k)) this.justPressedSet.add(k);
      this.keys.add(k);
      if (['w','a','s','d','e','f','r','1','2','3','4','5',' ','shift','tab','escape'].includes(k)) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      this.keys.delete(k);
      this.justReleasedSet.add(k);
    });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = e.clientX - r.left;
      this.mouseY = e.clientY - r.top;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.mouseDown = true;
        this.mouseJustPressed = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.mouseDown = false;
        this.mouseJustReleased = true;
      }
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener('touchstart', (e) => this.handleTouchStart(e, canvas), { passive: false });
    canvas.addEventListener('touchmove', (e) => this.handleTouchMove(e, canvas), { passive: false });
    canvas.addEventListener('touchend', (e) => this.handleTouchEnd(e), { passive: false });
    canvas.addEventListener('touchcancel', (e) => this.handleTouchEnd(e), { passive: false });
  }

  private isInVirtualControlArea(tx: number, ty: number, w: number, h: number): boolean {
    const leftZone = tx < w * 0.4 && ty > h * 0.4;
    const rightZone = tx > w * 0.5;
    return leftZone || rightZone;
  }

  private handleTouchStart(e: TouchEvent, canvas: HTMLCanvasElement) {
    e.preventDefault();
    if (this.aimingTouchId === null && e.touches.length > 0) {
      const t = e.touches[0];
      const r = canvas.getBoundingClientRect();
      const tx = t.clientX - r.left;
      const ty = t.clientY - r.top;
      if (!this.isInVirtualControlArea(tx, ty, canvas.width, canvas.height)) {
        this.mouseX = tx;
        this.mouseY = ty;
        this.aimingTouchId = t.identifier;
        this.touchStartX = tx;
        this.touchStartY = ty;
        this.touchStartTime = performance.now();
      }
    }
  }

  private handleTouchMove(e: TouchEvent, canvas: HTMLCanvasElement) {
    e.preventDefault();
    if (this.aimingTouchId !== null) {
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        if (t.identifier === this.aimingTouchId) {
          const r = canvas.getBoundingClientRect();
          this.mouseX = t.clientX - r.left;
          this.mouseY = t.clientY - r.top;
          break;
        }
      }
    }
  }

  private handleTouchEnd(e: TouchEvent) {
    e.preventDefault();
    if (this.aimingTouchId !== null) {
      const stillThere = Array.from(e.touches).some(t => t.identifier === this.aimingTouchId);
      if (!stillThere) {
        const dt = performance.now() - this.touchStartTime;
        const dist = Math.hypot(this.mouseX - this.touchStartX, this.mouseY - this.touchStartY);
        if (dt < 300 && dist < 15) {
          this.mouseJustPressed = true;
        }
        this.aimingTouchId = null;
      }
    }
  }

  update(_dt: number) {
  }

  pressVirtualKey(key: string) {
    if (!this.keys.has(key)) {
      this.justPressedSet.add(key);
    }
    this.keys.add(key);
  }

  releaseVirtualKey(key: string) {
    this.keys.delete(key);
    this.justReleasedSet.add(key);
  }

  endFrame() {
    this.justPressedSet.clear();
    this.justReleasedSet.clear();
    this.mouseJustPressed = false;
    this.mouseJustReleased = false;
    this.prevKeys = new Set(this.keys);
  }

  isDown(k: string) { return this.keys.has(k); }
  wasPressed(k: string) { return this.justPressedSet.has(k); }
  wasReleased(k: string) { return this.justReleasedSet.has(k); }
}
