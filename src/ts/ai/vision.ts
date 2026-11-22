import { GameMap, TILE } from '../map/Map';

export function lineOfSight(map: GameMap, x1: number, y1: number, x2: number, y2: number): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const steps = Math.ceil(dist / 8);
  if (steps === 0) return true;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = x1 + dx * t;
    const y = y1 + dy * t;
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (map.isWall(tx, ty)) return false;
  }
  return true;
}

export function fireBullet(
  x1: number, y1: number, x2: number, y2: number,
): { hit: boolean; hitX: number; hitY: number; wallTile?: { tx: number; ty: number } } {
  const dx = x2 - x1, dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const steps = Math.ceil(dist / 2);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = x1 + dx * t;
    const y = y1 + dy * t;
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (mapCache && mapCache.isWall(tx, ty)) {
      return { hit: true, hitX: x, hitY: y, wallTile: { tx, ty } };
    }
  }
  return { hit: false, hitX: x2, hitY: y2 };
}

let mapCache: GameMap | null = null;
export function setAIMap(m: GameMap) { mapCache = m; }

export function hasLOS(map: GameMap, x1: number, y1: number, x2: number, y2: number): boolean {
  return lineOfSight(map, x1, y1, x2, y2);
}
