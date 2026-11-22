export const TILE = 32;
export const MAP_W = 50;
export const MAP_H = 38;
export const WORLD_W = TILE * MAP_W;
export const WORLD_H = TILE * MAP_H;

export type TileType = 0 | 1 | 2 | 3;
// 0=地面 1=墙 2=门洞(可穿过标记) 3=窗户(可穿过但矮墙, 这里简化)

export interface Room {
  x: number; y: number; w: number; h: number;
  cx: number; cy: number;
}

export interface ExitPoint {
  tileX: number;
  tileY: number;
  active: boolean;
}

export interface LootSpot {
  tx: number;
  ty: number;
  kind: 'crate' | 'cabinet' | 'corpse';
  roomIdx: number;
}

export class GameMap {
  tiles: TileType[] = [];
  rooms: Room[] = [];
  exits: ExitPoint[] = [];
  lootSpots: LootSpot[] = [];
  startPos = { x: TILE * 2, y: TILE * 2 };
  preRendered: HTMLCanvasElement | null = null;
  preRenderedMinimap: HTMLCanvasElement | null = null;

  generate(seed = Date.now()) {
    let s = seed >>> 0;
    const rng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xFFFFFFFF;
    };

    this.tiles = new Array(MAP_W * MAP_H).fill(1);
    this.rooms = [];

    const roomCount = 8 + Math.floor(rng() * 4);
    const minSize = 5, maxSize = 9;
    let attempts = 0;
    while (this.rooms.length < roomCount && attempts < 400) {
      attempts++;
      const w = minSize + Math.floor(rng() * (maxSize - minSize + 1));
      const h = minSize + Math.floor(rng() * (maxSize - minSize + 1));
      const x = 2 + Math.floor(rng() * (MAP_W - w - 4));
      const y = 2 + Math.floor(rng() * (MAP_H - h - 4));
      const rect: Room = { x, y, w, h, cx: Math.floor(x + w / 2), cy: Math.floor(y + h / 2) };
      let overlap = false;
      for (const r of this.rooms) {
        if (x < r.x + r.w + 1 && x + w + 1 > r.x && y < r.y + r.h + 1 && y + h + 1 > r.y) {
          overlap = true; break;
        }
      }
      if (!overlap) this.rooms.push(rect);
    }

    for (const r of this.rooms) {
      for (let y = r.y; y < r.y + r.h; y++) {
        for (let x = r.x; x < r.x + r.w; x++) {
          this.tiles[y * MAP_W + x] = 0;
        }
      }
    }

    for (let i = 1; i < this.rooms.length; i++) {
      const a = this.rooms[i - 1];
      const b = this.rooms[i];
      this.carveCorridor(a.cx, a.cy, b.cx, b.cy, rng);
    }
    for (let i = 0; i < 3; i++) {
      const a = this.rooms[Math.floor(rng() * this.rooms.length)];
      const b = this.rooms[Math.floor(rng() * this.rooms.length)];
      if (a !== b) this.carveCorridor(a.cx, a.cy, b.cx, b.cy, rng);
    }

    this.exits = [];
    const exitRooms: Room[] = [];
    const picks = new Set<number>();
    while (exitRooms.length < 3 && picks.size < this.rooms.length) {
      const idx = Math.floor(rng() * this.rooms.length);
      if (picks.has(idx)) continue;
      picks.add(idx);
      exitRooms.push(this.rooms[idx]);
    }
    for (let i = 0; i < exitRooms.length; i++) {
      const r = exitRooms[i];
      this.exits.push({ tileX: r.cx, tileY: r.cy, active: false });
    }
    const activeCount = 1 + Math.floor(rng() * 2);
    const shuffled = [...this.exits].sort(() => rng() - 0.5);
    for (let i = 0; i < activeCount && i < shuffled.length; i++) shuffled[i].active = true;

    this.lootSpots = [];
    for (let i = 0; i < this.rooms.length; i++) {
      const r = this.rooms[i];
      const n = 2 + Math.floor(rng() * 3);
      for (let j = 0; j < n; j++) {
        const tx = r.x + 1 + Math.floor(rng() * (r.w - 2));
        const ty = r.y + 1 + Math.floor(rng() * (r.h - 2));
        if (this.tiles[ty * MAP_W + tx] !== 0) continue;
        const kinds: LootSpot['kind'][] = ['crate', 'cabinet', 'corpse'];
        const kind = kinds[Math.floor(rng() * kinds.length)];
        if (!this.lootSpots.find(s => s.tx === tx && s.ty === ty)) {
          this.lootSpots.push({ tx, ty, kind, roomIdx: i });
        }
      }
    }

    if (this.rooms.length > 0) {
      const start = this.rooms[0];
      this.startPos = {
        x: start.cx * TILE + TILE / 2,
        y: start.cy * TILE + TILE / 2,
      };
    }

    this.buildPreRender();
  }

  private carveCorridor(x1: number, y1: number, x2: number, y2: number, rng: () => number) {
    let x = x1, y = y1;
    const horizFirst = rng() < 0.5;
    const carve = (cx: number, cy: number) => {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const tx = cx + dx, ty = cy + dy;
          if (tx < 1 || tx >= MAP_W - 1 || ty < 1 || ty >= MAP_H - 1) continue;
          if (Math.abs(dx) === 1 && Math.abs(dy) === 1) continue;
          this.tiles[ty * MAP_W + tx] = 0;
        }
      }
    };
    const stepX = () => { while (x !== x2) { x += x < x2 ? 1 : -1; carve(x, y); } };
    const stepY = () => { while (y !== y2) { y += y < y2 ? 1 : -1; carve(x, y); } };
    if (horizFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
  }

  isWall(tx: number, ty: number): boolean {
    if (tx < 0 || tx >= MAP_W || ty < 0 || ty >= MAP_H) return true;
    return this.tiles[ty * MAP_W + tx] === 1;
  }

  circleHitsWall(px: number, py: number, radius: number): boolean {
    const txMin = Math.floor((px - radius) / TILE);
    const txMax = Math.floor((px + radius) / TILE);
    const tyMin = Math.floor((py - radius) / TILE);
    const tyMax = Math.floor((py + radius) / TILE);
    for (let ty = tyMin; ty <= tyMax; ty++) {
      for (let tx = txMin; tx <= txMax; tx++) {
        if (!this.isWall(tx, ty)) continue;
        const cx = tx * TILE + TILE / 2;
        const cy = ty * TILE + TILE / 2;
        const dx = Math.max(Math.abs(px - cx) - TILE / 2, 0);
        const dy = Math.max(Math.abs(py - cy) - TILE / 2, 0);
        if (dx * dx + dy * dy < radius * radius) return true;
      }
    }
    return false;
  }

  private buildPreRender() {
    const cvs = document.createElement('canvas');
    cvs.width = MAP_W * TILE;
    cvs.height = MAP_H * TILE;
    const ctx = cvs.getContext('2d')!;

    ctx.fillStyle = '#1a1d24';
    ctx.fillRect(0, 0, MAP_W * TILE, MAP_H * TILE);

    const floorA = '#6e7a8a';
    const floorB = '#626d7b';

    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const t = this.tiles[ty * MAP_W + tx];
        if (t === 1) continue;
        const x = tx * TILE, y = ty * TILE;
        ctx.fillStyle = (tx + ty) % 2 === 0 ? floorA : floorB;
        ctx.fillRect(x, y, TILE, TILE);
      }
    }

    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const t = this.tiles[ty * MAP_W + tx];
        if (t === 1) {
          this.drawWall(ctx, tx, ty);
        }
      }
    }

    this.preRendered = cvs;

    const mini = document.createElement('canvas');
    mini.width = MAP_W;
    mini.height = MAP_H;
    const mctx = mini.getContext('2d')!;
    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        mctx.fillStyle = this.tiles[ty * MAP_W + tx] === 1 ? '#1a1d24' : '#d0d4db';
        mctx.fillRect(tx, ty, 1, 1);
      }
    }
    this.preRenderedMinimap = mini;
  }

  private drawWall(ctx: CanvasRenderingContext2D, tx: number, ty: number) {
    const x = tx * TILE, y = ty * TILE;
    ctx.fillStyle = '#2a2f3a';
    ctx.fillRect(x, y, TILE, TILE);
  }
}
