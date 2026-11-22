import { ENEMIES, EnemyDef, WEAPONS } from '../data/index';
import { GameMap, MAP_W, MAP_H, TILE } from '../map/Map';

export type EnemyState = 'patrol' | 'alert' | 'engage' | 'retreat';

export class Enemy {
  x: number; y: number;
  r = 12;
  hp: number;
  maxHp: number;
  alive = true;
  facing = 0;
  def: EnemyDef;
  state: EnemyState = 'patrol';
  path: { x: number; y: number }[] = [];
  pathCooldown = 0;
  alertTimer = 0;
  engageTimer = 0;
  fireCooldown = 0;
  strafeDir = 1;
  strafeTimer = 0;
  lastKnownPlayer: { x: number; y: number; t: number } | null = null;
  hearingCooldown = 0;
  footstepTimer = 0;
  muzzleFlash = 0;

  constructor(x: number, y: number, defId: string) {
    this.x = x; this.y = y;
    this.def = ENEMIES[defId];
    this.hp = this.def.hp;
    this.maxHp = this.def.hp;
  }

  takeDamage(dmg: number, hitPos: { x: number; y: number }) {
    const distFromHead = Math.hypot(hitPos.x - this.x, hitPos.y - this.y);
    let mult = 1;
    if (distFromHead < this.r * 0.6) mult = 1.8;
    this.hp -= dmg * mult;
    this.lastKnownPlayer = { x: hitPos.x, y: hitPos.y, t: 3 };
    if (this.hp <= 0) { this.hp = 0; this.alive = false; }
  }

  updateStats() {
    return this.def;
  }
}

// === A* Pathfinding ===
export class AStar {
  private static heuristic(a: { x: number; y: number }, b: { x: number; y: number }) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }

  static findPath(map: GameMap, sx: number, sy: number, tx: number, ty: number, maxIter = 800): { x: number; y: number }[] {
    const startTx = Math.max(1, Math.min(MAP_W - 2, Math.floor(sx / TILE)));
    const startTy = Math.max(1, Math.min(MAP_H - 2, Math.floor(sy / TILE)));
    const endTx = Math.max(1, Math.min(MAP_W - 2, Math.floor(tx / TILE)));
    const endTy = Math.max(1, Math.min(MAP_H - 2, Math.floor(ty / TILE)));
    if (map.isWall(endTx, endTy)) return [];

    interface Node {
      x: number; y: number; g: number; f: number;
      parent: Node | null;
    }
    const open: Node[] = [];
    const closed = new Set<number>();
    const makeKey = (x: number, y: number) => y * MAP_W + x;
    const all: Node[] = [];

    const startNode: Node = { x: startTx, y: startTy, g: 0, f: this.heuristic({ x: startTx, y: startTy }, { x: endTx, y: endTy }), parent: null };
    open.push(startNode);
    all.push(startNode);
    let iter = 0;

    while (open.length > 0 && iter < maxIter) {
      iter++;
      let minIdx = 0;
      for (let i = 1; i < open.length; i++) if (open[i].f < open[minIdx].f) minIdx = i;
      const current = open.splice(minIdx, 1)[0];
      closed.add(makeKey(current.x, current.y));
      if (current.x === endTx && current.y === endTy) {
        const path: { x: number; y: number }[] = [];
        let c: Node | null = current;
        while (c) { path.unshift({ x: c.x * TILE + TILE / 2, y: c.y * TILE + TILE / 2 }); c = c.parent; }
        return path;
      }
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
      for (const [dx, dy] of dirs) {
        const nx = current.x + dx, ny = current.y + dy;
        if (nx < 1 || nx >= MAP_W - 1 || ny < 1 || ny >= MAP_H - 1) continue;
        if (closed.has(makeKey(nx, ny))) continue;
        if (map.isWall(nx, ny)) continue;
        if (dx !== 0 && dy !== 0) {
          if (map.isWall(current.x + dx, current.y) || map.isWall(current.x, current.y + dy)) continue;
        }
        const g = current.g + (dx !== 0 && dy !== 0 ? 1.414 : 1);
        const f = g + this.heuristic({ x: nx, y: ny }, { x: endTx, y: endTy });
        let existing = open.find(n => n.x === nx && n.y === ny);
        if (!existing) {
          const node: Node = { x: nx, y: ny, g, f, parent: current };
          open.push(node);
          all.push(node);
        } else if (g < existing.g) {
          existing.g = g;
          existing.f = f;
          existing.parent = current;
        }
      }
    }
    return [];
  }
}
