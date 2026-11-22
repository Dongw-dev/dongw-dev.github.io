export interface SpatialItem {
  x: number; y: number; r: number;
}

export class SpatialGrid<T extends SpatialItem> {
  private cells: Map<number, T[]> = new Map();
  private cellSize: number;

  constructor(cellSize = 128) {
    this.cellSize = cellSize;
  }

  private key(cx: number, cy: number) { return cy * 100000 + cx; }

  clear() { this.cells.clear(); }

  insert(obj: T) {
    const cs = this.cellSize;
    const cxMin = Math.floor((obj.x - obj.r) / cs);
    const cxMax = Math.floor((obj.x + obj.r) / cs);
    const cyMin = Math.floor((obj.y - obj.r) / cs);
    const cyMax = Math.floor((obj.y + obj.r) / cs);
    for (let cy = cyMin; cy <= cyMax; cy++) {
      for (let cx = cxMin; cx <= cxMax; cx++) {
        const k = this.key(cx, cy);
        let arr = this.cells.get(k);
        if (!arr) { arr = []; this.cells.set(k, arr); }
        arr.push(obj);
      }
    }
  }

  queryCircle(x: number, y: number, r: number): T[] {
    const result = new Set<T>();
    const cs = this.cellSize;
    const cxMin = Math.floor((x - r) / cs);
    const cxMax = Math.floor((x + r) / cs);
    const cyMin = Math.floor((y - r) / cs);
    const cyMax = Math.floor((y + r) / cs);
    for (let cy = cyMin; cy <= cyMax; cy++) {
      for (let cx = cxMin; cx <= cxMax; cx++) {
        const arr = this.cells.get(this.key(cx, cy));
        if (!arr) continue;
        for (const o of arr) {
          const dx = o.x - x, dy = o.y - y;
          if (dx * dx + dy * dy <= (r + o.r) * (r + o.r)) result.add(o);
        }
      }
    }
    return [...result];
  }
}
