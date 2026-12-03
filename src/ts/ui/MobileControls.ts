import { Input } from '../core/Input';

type TouchRole = 'joystick' | 'button' | 'aim';

interface TouchAssignment {
  id: number;
  role: TouchRole;
  buttonKey?: string;
  startTime?: number;
  longPressTriggered?: boolean;
}

interface VirtualButton {
  key: string;
  label: string;
  cx: number;
  cy: number;
  r: number;
  color: string;
  activeColor: string;
  pressed: boolean;
  toggle?: boolean;
}

export class MobileControls {
  private assignments = new Map<number, TouchAssignment>();

  private joystickRadius = 70;
  private joystickBaseX = 0;
  private joystickBaseY = 0;
  private joystickStickX = 0;
  private joystickStickY = 0;
  private joystickOwnerId: number | null = null;

  private buttons: VirtualButton[] = [];
  private canvas: HTMLCanvasElement;
  private input: Input;
  private hideControls = false;

  private aimTouchId: number | null = null;
  private aimStartTime = 0;
  private aimLongPressTriggered = false;
  aimLockEnabled = false;
  aimLockTargetId: string | null = null;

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
      { key: 'r', label: '换', cx: 0, cy: 0, r: baseSize * 0.5, color: '#4b5563', activeColor: '#fbbf24', pressed: false },
      { key: 'tab', label: '包', cx: 0, cy: 0, r: baseSize * 0.5, color: '#4b5563', activeColor: '#fbbf24', pressed: false },
      { key: 'f', label: '捡', cx: 0, cy: 0, r: baseSize * 0.5, color: '#4b5563', activeColor: '#22c55e', pressed: false },
      { key: 'medkit', label: '+', cx: 0, cy: 0, r: baseSize * 0.45, color: '#7f1d1d', activeColor: '#ef4444', pressed: false },
      { key: 'fire', label: '●', cx: 0, cy: 0, r: baseSize * 0.7, color: '#7f1d1d', activeColor: '#ef4444', pressed: false },
      { key: 'aimlock', label: '🎯', cx: 0, cy: 0, r: baseSize * 0.45, color: '#1e3a5f', activeColor: '#22c55e', pressed: false, toggle: true },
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

    const aimBtn = this.buttons.find(b => b.key === 'aimlock')!;
    aimBtn.cx = W - pad - btnR * 4.6;
    aimBtn.cy = H * 0.55 + btnR * 2.4;

    this.joystickBaseX = pad + 80;
    this.joystickBaseY = H - pad - 80;
  }

  setVisible(visible: boolean) {
    this.hideControls = !visible;
    this.resetAll();
  }

  private resetAll() {
    for (const [, a] of this.assignments) {
      if (a.role === 'button' && a.buttonKey) {
        const b = this.buttons.find(bb => bb.key === a.buttonKey);
        if (b) b.pressed = false;
        this.input.releaseVirtualKey(a.buttonKey);
      }
    }
    this.assignments.clear();

    this.joystickOwnerId = null;
    this.joystickStickX = this.joystickBaseX;
    this.joystickStickY = this.joystickBaseY;
    this.input.virtualMoveX = 0;
    this.input.virtualMoveY = 0;

    this.aimTouchId = null;
    this.aimLongPressTriggered = false;
    this.input.mouseDown = false;
    this.aimLockEnabled = false;
    this.aimLockTargetId = null;
  }

  private attachEvents() {
    const c = this.canvas;
    c.addEventListener('touchstart', (e) => this.onTouchStart(e), { passive: false });
    c.addEventListener('touchmove', (e) => this.onTouchMove(e), { passive: false });
    c.addEventListener('touchend', (e) => this.onTouchEnd(e), { passive: false });
    c.addEventListener('touchcancel', (e) => this.onTouchEnd(e), { passive: false });
  }

  private getCanvasXY(t: Touch): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: t.clientX - r.left, y: t.clientY - r.top };
  }

  private onTouchStart(e: TouchEvent) {
    e.preventDefault();

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (this.assignments.has(t.identifier)) continue;

      const { x, y } = this.getCanvasXY(t);
      const W = this.canvas.width;

      const hitButton = this.findButtonAt(x, y);
      if (hitButton && !this.hideControls) {
        hitButton.pressed = true;
        this.input.pressVirtualKey(hitButton.key);
        if (hitButton.key === 'fire') {
          this.input.mouseDown = true;
          this.input.mouseJustPressed = true;
        }
        this.assignments.set(t.identifier, { id: t.identifier, role: 'button', buttonKey: hitButton.key });
        continue;
      }

      if (this.joystickOwnerId === null && !this.hideControls) {
        if (x < W * 0.4) {
          this.joystickOwnerId = t.identifier;
          this.joystickBaseX = x;
          this.joystickBaseY = y;
          this.joystickStickX = x;
          this.joystickStickY = y;
          this.updateJoystick(x, y);
          this.assignments.set(t.identifier, { id: t.identifier, role: 'joystick' });
          continue;
        }
      }

      this.aimTouchId = t.identifier;
      this.aimStartTime = performance.now();
      this.aimLongPressTriggered = false;
      this.input.mouseX = x;
      this.input.mouseY = y;
      this.assignments.set(t.identifier, { id: t.identifier, role: 'aim', startTime: performance.now(), longPressTriggered: false });
    }
  }

  private onTouchMove(e: TouchEvent) {
    e.preventDefault();

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const a = this.assignments.get(t.identifier);
      if (!a) continue;
      const { x, y } = this.getCanvasXY(t);

      if (a.role === 'joystick') {
        this.updateJoystick(x, y);
      } else if (a.role === 'aim') {
        this.input.mouseX = x;
        this.input.mouseY = y;
      }
    }
  }

  private onTouchEnd(e: TouchEvent) {
    e.preventDefault();

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const a = this.assignments.get(t.identifier);
      if (!a) continue;
      this.assignments.delete(t.identifier);

      if (a.role === 'button' && a.buttonKey) {
        const b = this.buttons.find(bb => bb.key === a.buttonKey);
        if (b) {
          if (b.toggle) {
            this.aimLockEnabled = !this.aimLockEnabled;
            b.pressed = this.aimLockEnabled;
          } else {
            b.pressed = false;
            if (a.buttonKey === 'fire') {
              this.input.mouseDown = false;
              this.input.mouseJustReleased = true;
            } else {
              this.input.releaseVirtualKey(a.buttonKey);
            }
          }
        }
      } else if (a.role === 'joystick') {
        this.joystickOwnerId = null;
        this.joystickStickX = this.joystickBaseX;
        this.joystickStickY = this.joystickBaseY;
        this.input.virtualMoveX = 0;
        this.input.virtualMoveY = 0;
      } else if (a.role === 'aim') {
        if (a.longPressTriggered) {
          this.input.mouseDown = false;
          this.input.mouseJustReleased = true;
        } else {
          this.input.mouseJustPressed = true;
          this.input.mouseDown = false;
        }
        if (this.aimTouchId === t.identifier) {
          this.aimTouchId = null;
          this.aimLongPressTriggered = false;
        }
      }
    }
  }

  private findButtonAt(x: number, y: number): VirtualButton | null {
    for (const b of this.buttons) {
      const dist = Math.hypot(x - b.cx, y - b.cy);
      if (dist <= b.r * 1.5) return b;
    }
    return null;
  }

  update(dt: number) {
    if (this.aimTouchId === null) return;
    if (this.aimLongPressTriggered) return;
    if (performance.now() - this.aimStartTime > 350) {
      this.aimLongPressTriggered = true;
      this.input.mouseDown = true;
      this.input.mouseJustPressed = true;
      const a = this.assignments.get(this.aimTouchId);
      if (a) a.longPressTriggered = true;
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

    if (this.joystickOwnerId === null) {
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#2a2f3a';
      ctx.beginPath();
      ctx.arc(this.joystickBaseX, this.joystickBaseY, this.joystickRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#2a2f3a';
      ctx.beginPath();
      ctx.arc(this.joystickBaseX, this.joystickBaseY, this.joystickRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 2;
      ctx.stroke();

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

    if (this.aimLockEnabled) {
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(8, 8, 130, 24);
      ctx.setLineDash([]);
      ctx.fillStyle = '#22c55e';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('🎯 自动锁定: ON', 14, 20);
    }

    ctx.restore();
  }
}
