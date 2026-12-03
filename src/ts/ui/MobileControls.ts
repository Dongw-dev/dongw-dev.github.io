import { Input } from '../core/Input';

interface VirtualButton {
  key: string;
  label: string;
  cx: number;
  cy: number;
  r: number;
  color: string;
  activeColor: string;
  pressed: boolean;
  touchId: number | null;
}

export class MobileControls {
  private joystickTouchId: number | null = null;
  private joystickBaseX = 0;
  private joystickBaseY = 0;
  private joystickStickX = 0;
  private joystickStickY = 0;
  private joystickRadius = 70;
  private joystickActive = false;

  private buttons: VirtualButton[] = [];
  private canvas: HTMLCanvasElement;
  private input: Input;
  private hideControls = false;

  constructor(canvas: HTMLCanvasElement, input: Input) {
    this.canvas = canvas;
    this.input = input;
    this.setupButtons();
    this.attachEvents();
  }

  private setupButtons() {
    const W = this.canvas.width;
    const H = this.canvas.height;
    const baseSize = Math.max(50, Math.min(70, Math.min(W, H) * 0.09));

    this.buttons = [
      { key: 'r', label: '换', cx: 0, cy: 0, r: baseSize * 0.5, color: '#4b5563', activeColor: '#fbbf24', pressed: false, touchId: null },
      { key: 'tab', label: '包', cx: 0, cy: 0, r: baseSize * 0.5, color: '#4b5563', activeColor: '#fbbf24', pressed: false, touchId: null },
      { key: 'f', label: '检', cx: 0, cy: 0, r: baseSize * 0.5, color: '#4b5563', activeColor: '#22c55e', pressed: false, touchId: null },
      { key: 'medkit', label: '+', cx: 0, cy: 0, r: baseSize * 0.45, color: '#7f1d1d', activeColor: '#ef4444', pressed: false, touchId: null },
      { key: 'fire', label: '●', cx: 0, cy: 0, r: baseSize * 0.7, color: '#7f1d1d', activeColor: '#ef4444', pressed: false, touchId: null },
    ];
    this.repositionButtons(W, H);
  }

  repositionButtons(W: number, H: number) {
    const pad = Math.max(16, W * 0.04);
    const btnR = this.buttons[0].r;

    const fireBtn = this.buttons.find(b => b.key === 'fire')!;
    fireBtn.cx = W - pad - fireBtn.r;
    fireBtn.cy = H * 0.55;

    const medkitBtn = this.buttons.find(b => b.key === 'medkit')!;
    medkitBtn.cx = W - pad - btnR * 2.6;
    medkitBtn.cy = H * 0.55 + btnR * 1.6;

    const rBtn = this.buttons.find(b => b.key === 'r')!;
    rBtn.cx = W - pad - btnR * 2.6;
    rBtn.cy = H * 0.55 - btnR * 1.4;

    const tabBtn = this.buttons.find(b => b.key === 'tab')!;
    tabBtn.cx = W - pad - btnR * 4.6;
    tabBtn.cy = H * 0.55 - btnR * 0.6;

    const fBtn = this.buttons.find(b => b.key === 'f')!;
    fBtn.cx = W - pad - btnR * 4.6;
    fBtn.cy = H * 0.55 + btnR * 0.9;

    this.joystickBaseX = pad + 80;
    this.joystickBaseY = H - pad - 80;
  }

  setVisible(visible: boolean) {
    this.hideControls = !visible;
    this.resetAll();
  }

  private resetAll() {
    this.joystickTouchId = null;
    this.joystickActive = false;
    this.joystickStickX = this.joystickBaseX;
    this.joystickStickY = this.joystickBaseY;
    this.input.virtualMoveX = 0;
    this.input.virtualMoveY = 0;
    for (const b of this.buttons) {
      if (b.pressed) {
        b.pressed = false;
        this.input.releaseVirtualKey(b.key === 'fire' ? 'fire' : b.key);
      }
      b.touchId = null;
    }
  }

  private attachEvents() {
    const c = this.canvas;
    c.addEventListener('touchstart', (e) => this.onTouchStart(e), { passive: false });
    c.addEventListener('touchmove', (e) => this.onTouchMove(e), { passive: false });
    c.addEventListener('touchend', (e) => this.onTouchEnd(e), { passive: false });
    c.addEventListener('touchcancel', (e) => this.onTouchEnd(e), { passive: false });
  }

  private getCanvasXY(e: Touch): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private onTouchStart(e: TouchEvent) {
    e.preventDefault();
    if (this.hideControls) return;

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const { x, y } = this.getCanvasXY(t);

      let handled = false;

      for (const b of this.buttons) {
        if (b.touchId !== null) continue;
        const dist = Math.hypot(x - b.cx, y - b.cy);
        if (dist <= b.r * 1.5) {
          b.pressed = true;
          b.touchId = t.identifier;
          if (b.key === 'fire') {
            this.input.mouseDown = true;
            this.input.mouseJustPressed = true;
          } else {
            this.input.pressVirtualKey(b.key);
          }
          handled = true;
          break;
        }
      }

      if (!handled && this.joystickTouchId === null) {
        const distToBase = Math.hypot(x - this.joystickBaseX, y - this.joystickBaseY);
        if (distToBase < this.joystickRadius * 3 || x < this.canvas.width * 0.4) {
          this.joystickTouchId = t.identifier;
          this.joystickActive = true;
          this.joystickBaseX = x;
          this.joystickBaseY = y;
          this.joystickStickX = x;
          this.joystickStickY = y;
          this.updateJoystick(x, y);
        }
      }
    }
  }

  private onTouchMove(e: TouchEvent) {
    e.preventDefault();
    if (this.hideControls) return;

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const { x, y } = this.getCanvasXY(t);

      if (t.identifier === this.joystickTouchId) {
        this.updateJoystick(x, y);
      }
    }
  }

  private onTouchEnd(e: TouchEvent) {
    e.preventDefault();
    if (this.hideControls) return;

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];

      if (t.identifier === this.joystickTouchId) {
        this.joystickTouchId = null;
        this.joystickActive = false;
        this.joystickStickX = this.joystickBaseX;
        this.joystickStickY = this.joystickBaseY;
        this.input.virtualMoveX = 0;
        this.input.virtualMoveY = 0;
      }

      for (const b of this.buttons) {
        if (b.touchId === t.identifier) {
          b.touchId = null;
          b.pressed = false;
          if (b.key === 'fire') {
            this.input.mouseDown = false;
            this.input.mouseJustReleased = true;
          } else {
            this.input.releaseVirtualKey(b.key);
          }
        }
      }
    }
  }

  private updateJoystick(x: number, y: number) {
    let dx = x - this.joystickBaseX;
    let dy = y - this.joystickBaseY;
    const dist = Math.hypot(dx, dy);
    if (dist > this.joystickRadius) {
      dx = (dx / dist) * this.joystickRadius;
      dy = (dy / dist) * this.joystickRadius;
    }
    this.joystickStickX = this.joystickBaseX + dx;
    this.joystickStickY = this.joystickBaseY + dy;
    const deadzone = 0.15;
    const nx = dx / this.joystickRadius;
    const ny = dy / this.joystickRadius;
    const len = Math.hypot(nx, ny);
    if (len < deadzone) {
      this.input.virtualMoveX = 0;
      this.input.virtualMoveY = 0;
    } else {
      const scale = (len - deadzone) / (1 - deadzone);
      this.input.virtualMoveX = (nx / len) * scale;
      this.input.virtualMoveY = (ny / len) * scale;
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    if (this.hideControls) return;

    ctx.save();

    if (this.joystickActive || this.joystickTouchId === null) {
      ctx.globalAlpha = this.joystickActive ? 0.85 : 0.35;
      ctx.fillStyle = '#2a2f3a';
      ctx.beginPath();
      ctx.arc(this.joystickBaseX, this.joystickBaseY, this.joystickRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    if (this.joystickActive) {
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(this.joystickStickX, this.joystickStickY, this.joystickRadius * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.globalAlpha = 0.75;
    for (const b of this.buttons) {
      ctx.fillStyle = b.pressed ? b.activeColor : b.color;
      ctx.beginPath();
      ctx.arc(b.cx, b.cy, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = b.pressed ? '#ffffff' : '#6b7280';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.floor(b.r * 0.8)}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, b.cx, b.cy);
    }

    ctx.restore();
  }
}
