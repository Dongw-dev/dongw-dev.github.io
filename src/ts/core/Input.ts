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

    if (!this.isTouchDevice) {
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
