export interface Vec2 {
  x: number;
  z: number;
}

export interface WalkableGridData {
  cols: number;
  rows: number;
  cellSize: number;
  originX: number;
  originZ: number;
  /** 0 = blocked, 1 = walkable meadow/earth, 2 = road/plaza (preferred for vehicles) */
  cells: Uint8Array;
}

interface HeapNode {
  idx: number;
  f: number;
}

/**
 * Deterministic 8-way octile A* pathfinder over REBOOT's 4m playable grid.
 * Pure TypeScript — zero React or Three.js dependencies.
 */
export class GridPathfinder {
  readonly grid: WalkableGridData;
  private readonly gScore: Float32Array;
  private readonly cameFrom: Int32Array;
  private readonly closed: Uint8Array;
  private readonly stamp: Uint32Array;
  private searchId = 0;

  constructor(grid: WalkableGridData) {
    this.grid = grid;
    const total = grid.cols * grid.rows;
    this.gScore = new Float32Array(total);
    this.cameFrom = new Int32Array(total);
    this.closed = new Uint8Array(total);
    this.stamp = new Uint32Array(total);
  }

  worldToCell(x: number, z: number): { gx: number; gz: number } {
    const gx = Math.max(
      0,
      Math.min(this.grid.cols - 1, Math.floor((x - this.grid.originX) / this.grid.cellSize)),
    );
    const gz = Math.max(
      0,
      Math.min(this.grid.rows - 1, Math.floor((z - this.grid.originZ) / this.grid.cellSize)),
    );
    return { gx, gz };
  }

  cellToWorld(gx: number, gz: number): Vec2 {
    return {
      x: this.grid.originX + (gx + 0.5) * this.grid.cellSize,
      z: this.grid.originZ + (gz + 0.5) * this.grid.cellSize,
    };
  }

  isCellWalkable(gx: number, gz: number): boolean {
    if (gx < 0 || gz < 0 || gx >= this.grid.cols || gz >= this.grid.rows) return false;
    return this.grid.cells[gz * this.grid.cols + gx] > 0;
  }

  findNearestWalkableCell(gx: number, gz: number, maxRadius = 8): { gx: number; gz: number } | null {
    if (this.isCellWalkable(gx, gz)) return { gx, gz };
    for (let r = 1; r <= maxRadius; r++) {
      let best: { gx: number; gz: number; d2: number } | null = null;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const nx = gx + dx;
          const nz = gz + dz;
          if (!this.isCellWalkable(nx, nz)) continue;
          const d2 = dx * dx + dz * dz;
          if (!best || d2 < best.d2) best = { gx: nx, gz: nz, d2 };
        }
      }
      if (best) return { gx: best.gx, gz: best.gz };
    }
    return null;
  }

  hasLineOfSight(ax: number, az: number, bx: number, bz: number): boolean {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.ceil(dist / (this.grid.cellSize * 0.45)));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const { gx, gz } = this.worldToCell(ax + (bx - ax) * t, az + (bz - az) * t);
      if (!this.isCellWalkable(gx, gz)) return false;
    }
    return true;
  }

  findPath(startX: number, startZ: number, goalX: number, goalZ: number, preferRoads = false): Vec2[] {
    const sRaw = this.worldToCell(startX, startZ);
    const gRaw = this.worldToCell(goalX, goalZ);
    const startCell = this.findNearestWalkableCell(sRaw.gx, sRaw.gz, 6);
    const goalCell = this.findNearestWalkableCell(gRaw.gx, gRaw.gz, 8);
    if (!startCell || !goalCell) return [];

    const startIdx = startCell.gz * this.grid.cols + startCell.gx;
    const goalIdx = goalCell.gz * this.grid.cols + goalCell.gx;
    const endPos = this.isCellWalkable(gRaw.gx, gRaw.gz)
      ? { x: goalX, z: goalZ }
      : this.cellToWorld(goalCell.gx, goalCell.gz);

    if (startIdx === goalIdx) return [endPos];

    if (this.hasLineOfSight(startX, startZ, endPos.x, endPos.z)) {
      return [endPos];
    }

    this.searchId += 1;
    const sid = this.searchId;
    const cols = this.grid.cols;
    const rows = this.grid.rows;
    const heap: HeapNode[] = [];

    const push = (node: HeapNode) => {
      heap.push(node);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p].f <= heap[i].f) break;
        const tmp = heap[p];
        heap[p] = heap[i];
        heap[i] = tmp;
        i = p;
      }
    };

    const pop = (): HeapNode => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length > 0) {
        heap[0] = last;
        let i = 0;
        while (true) {
          const l = i * 2 + 1;
          const r = l + 1;
          let smallest = i;
          if (l < heap.length && heap[l].f < heap[smallest].f) smallest = l;
          if (r < heap.length && heap[r].f < heap[smallest].f) smallest = r;
          if (smallest === i) break;
          const tmp = heap[i];
          heap[i] = heap[smallest];
          heap[smallest] = tmp;
          i = smallest;
        }
      }
      return top;
    };

    const octile = (ax: number, az: number, bx: number, bz: number) => {
      const dx = Math.abs(ax - bx);
      const dz = Math.abs(az - bz);
      return Math.max(dx, dz) + 0.41421356 * Math.min(dx, dz);
    };

    this.stamp[startIdx] = sid;
    this.gScore[startIdx] = 0;
    this.cameFrom[startIdx] = -1;
    this.closed[startIdx] = 0;
    push({ idx: startIdx, f: octile(startCell.gx, startCell.gz, goalCell.gx, goalCell.gz) });

    const dirs = [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, 1.4142],
      [1, -1, 1.4142],
      [-1, 1, 1.4142],
      [-1, -1, 1.4142],
    ];

    let found = false;
    let guard = 0;
    while (heap.length > 0 && guard < 4096) {
      guard += 1;
      const cur = pop();
      if (cur.idx === goalIdx) {
        found = true;
        break;
      }
      if (this.closed[cur.idx] === 1 && this.stamp[cur.idx] === sid) continue;
      this.closed[cur.idx] = 1;

      const cx = cur.idx % cols;
      const cz = (cur.idx / cols) | 0;
      const baseG = this.gScore[cur.idx];

      for (let d = 0; d < 8; d++) {
        const dx = dirs[d][0];
        const dz = dirs[d][1];
        const stepLen = dirs[d][2];
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
        const nIdx = nz * cols + nx;
        const cellType = this.grid.cells[nIdx];
        if (cellType === 0) continue;

        // Prevent corner clipping past blocked tiles
        if (dx !== 0 && dz !== 0) {
          if (!this.isCellWalkable(cx + dx, cz) || !this.isCellWalkable(cx, cz + dz)) continue;
        }
        if (this.stamp[nIdx] === sid && this.closed[nIdx] === 1) continue;

        const terrainWeight = preferRoads && cellType === 1 ? 1.35 : 1.0;
        const tentativeG = baseG + stepLen * terrainWeight;

        if (this.stamp[nIdx] !== sid || tentativeG < this.gScore[nIdx]) {
          this.stamp[nIdx] = sid;
          this.closed[nIdx] = 0;
          this.cameFrom[nIdx] = cur.idx;
          this.gScore[nIdx] = tentativeG;
          const h = octile(nx, nz, goalCell.gx, goalCell.gz) * (preferRoads ? 0.9 : 1.0);
          push({ idx: nIdx, f: tentativeG + h });
        }
      }
    }

    if (!found) return [];

    const raw: Vec2[] = [];
    let walkIdx = goalIdx;
    while (walkIdx !== -1 && walkIdx !== startIdx) {
      const gx = walkIdx % cols;
      const gz = (walkIdx / cols) | 0;
      raw.push(walkIdx === goalIdx ? endPos : this.cellToWorld(gx, gz));
      walkIdx = this.cameFrom[walkIdx];
    }
    raw.reverse();

    // Smooth zig-zags with greedy line-of-sight pruning
    if (raw.length <= 2) return raw;
    const smoothed: Vec2[] = [];
    let anchorX = startX;
    let anchorZ = startZ;
    let i = 0;
    while (i < raw.length) {
      let furthest = i;
      for (let j = raw.length - 1; j > i; j--) {
        if (this.hasLineOfSight(anchorX, anchorZ, raw[j].x, raw[j].z)) {
          furthest = j;
          break;
        }
      }
      smoothed.push(raw[furthest]);
      anchorX = raw[furthest].x;
      anchorZ = raw[furthest].z;
      i = furthest + 1;
    }
    return smoothed;
  }
}
