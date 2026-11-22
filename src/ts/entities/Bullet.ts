export class Bullet {
  x: number; y: number;
  vx: number; vy: number;
  life: number;
  damage: number;
  fromPlayer: boolean;
  radius = 2;
  constructor(x: number, y: number, vx: number, vy: number, life: number, damage: number, fromPlayer: boolean) {
    this.x = x; this.y = y; this.vx = vx; this.vy = vy;
    this.life = life; this.damage = damage; this.fromPlayer = fromPlayer;
  }
  update(dt: number) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
  }
}

export class Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; maxLife: number;
  color: string;
  size: number;
  gravity = 0;
  constructor(x: number, y: number, vx: number, vy: number, life: number, color: string, size: number) {
    this.x = x; this.y = y; this.vx = vx; this.vy = vy;
    this.life = life; this.maxLife = life;
    this.color = color; this.size = size;
  }
  update(dt: number) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vx *= 0.92;
    this.vy *= 0.92;
    this.vy += this.gravity * dt;
    this.life -= dt;
  }
}

export class LootContainer {
  x: number; y: number;
  tx: number; ty: number;
  kind: 'crate' | 'cabinet' | 'corpse';
  opened = false;
  inventory: { itemId: string; qty: number }[] = [];
  r = 14;
  interactProgress = 0;
  constructor(tx: number, ty: number, kind: 'crate' | 'cabinet' | 'corpse', x: number, y: number) {
    this.tx = tx; this.ty = ty; this.kind = kind; this.x = x; this.y = y;
  }
}

export interface SpatialBullet extends Bullet { r: number; }
export interface SpatialContainer extends LootContainer { r: number; }
