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

  private touchStartTime = 0;
  private longPressTriggered = false;
  private aimingTouchId: number | null = null;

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

  private handleTouchStart(e: TouchEvent, canvas: HTMLCanvasElement) {
    e.preventDefault();
    if (this.aimingTouchId === null && e.touches.length > 0) {
      const t = e.touches[0];
      this.aimingTouchId = t.identifier;
      const r = canvas.getBoundingClientRect();
      this.mouseX = t.clientX - r.left;
      this.mouseY = t.clientY - r.top;
      this.touchStartTime = performance.now();
      this.longPressTriggered = false;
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
      const stillAiming = Array.from(e.touches).some(t => t.identifier === this.aimingTouchId);
      if (!stillAiming) {
        if (this.longPressTriggered) {
          this.mouseDown = false;
          this.mouseJustReleased = true;
        } else {
          this.mouseJustPressed = true;
          this.mouseDown = false;
        }
        this.aimingTouchId = null;
        this.longPressTriggered = false;
      }
    }
  }

  update(dt: number) {
    if (this.aimingTouchId !== null && !this.longPressTriggered) {
      if (performance.now() - this.touchStartTime > 350) {
        this.longPressTriggered = true;
        this.mouseDown = true;
        this.mouseJustPressed = true;
      }
    }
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
