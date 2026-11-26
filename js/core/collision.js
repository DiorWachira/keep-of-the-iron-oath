// Collision world for characters vs. static stone architecture.
// Pure module (no Three.js) so it can be unit-tested in Node.
//
// - Boxes: axis-aligned walls with a vertical range. Characters are vertical
//   capsules, treated as circles in XZ. Push-out uses the closest point on the
//   box, so corners act round and characters slide instead of snagging.
// - Floors: flat patches and ramps. Ground height is the highest patch at or
//   below feet + step, which supports stacked floors.
// - Rings: keep characters inside a round hall, with angular door gaps.

const CELL = 6;
const WALL_IGNORE_BELOW = 0.35; // boxes whose top is this close to the feet are steps, not walls

export const STEP_HEIGHT = 0.6;

export class CollisionWorld {
  constructor() {
    this.boxes = [];
    this.floors = [];
    this.rings = [];
    this._grid = new Map();
    this._stamp = 0;
  }

  addBox(minX, minY, minZ, maxX, maxY, maxZ, opts = {}) {
    const b = {
      minX: Math.min(minX, maxX), minY: Math.min(minY, maxY), minZ: Math.min(minZ, maxZ),
      maxX: Math.max(minX, maxX), maxY: Math.max(minY, maxY), maxZ: Math.max(minZ, maxZ),
      enabled: opts.enabled !== false,
      camera: opts.camera !== false,
      tag: opts.tag || 'wall',
      _s: 0,
    };
    this.boxes.push(b);
    this._insert(b);
    return b;
  }

  /** Box from a centre and full size. */
  addBoxCentered(cx, cy, cz, sx, sy, sz, opts) {
    return this.addBox(cx - sx / 2, cy - sy / 2, cz - sz / 2, cx + sx / 2, cy + sy / 2, cz + sz / 2, opts);
  }

  _insert(b) {
    const x0 = Math.floor(b.minX / CELL), x1 = Math.floor(b.maxX / CELL);
    const z0 = Math.floor(b.minZ / CELL), z1 = Math.floor(b.maxZ / CELL);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const k = ix * 73856093 ^ iz * 19349663;
        let cell = this._grid.get(k);
        if (!cell) { cell = []; this._grid.set(k, cell); }
        cell.push(b);
      }
    }
  }

  _forBoxesNear(minX, minZ, maxX, maxZ, fn) {
    const stamp = ++this._stamp;
    const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
    const z0 = Math.floor(minZ / CELL), z1 = Math.floor(maxZ / CELL);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const cell = this._grid.get(ix * 73856093 ^ iz * 19349663);
        if (!cell) continue;
        for (let i = 0; i < cell.length; i++) {
          const b = cell[i];
          if (b._s === stamp) continue;
          b._s = stamp;
          if (b.enabled) fn(b);
        }
      }
    }
  }

  addFloor(minX, maxX, minZ, maxZ, y, opts = {}) {
    const f = { type: 'flat', minX, maxX, minZ, maxZ, y0: y, y1: y, axis: 'x', enabled: opts.enabled !== false, surface: opts.surface || 'stone', tag: opts.tag || '' };
    this.floors.push(f);
    return f;
  }

  /** Ramp: height goes from yAtMin to yAtMax along `axis` ('x' or 'z'). */
  addRamp(minX, maxX, minZ, maxZ, axis, yAtMin, yAtMax, opts = {}) {
    const f = { type: 'ramp', minX, maxX, minZ, maxZ, y0: yAtMin, y1: yAtMax, axis, enabled: opts.enabled !== false, surface: opts.surface || 'stone', tag: opts.tag || '' };
    this.floors.push(f);
    return f;
  }

  addRing(cx, cz, r, minY, maxY, gaps = [], opts = {}) {
    const ring = { cx, cz, r, minY, maxY, gaps, enabled: opts.enabled !== false };
    this.rings.push(ring);
    return ring;
  }

  static floorHeight(f, x, z) {
    if (x < f.minX || x > f.maxX || z < f.minZ || z > f.maxZ) return NaN;
    if (f.type === 'flat') return f.y0;
    const t = f.axis === 'x' ? (x - f.minX) / (f.maxX - f.minX) : (z - f.minZ) / (f.maxZ - f.minZ);
    return f.y0 + (f.y1 - f.y0) * Math.min(1, Math.max(0, t));
  }

  /** Highest walkable floor at or below y + step. Returns { y, surface } or null. */
  ground(x, z, y, step = STEP_HEIGHT, out = { y: 0, surface: 'stone', floor: null }) {
    let best = -Infinity, bestF = null;
    for (let i = 0; i < this.floors.length; i++) {
      const f = this.floors[i];
      if (!f.enabled) continue;
      const h = CollisionWorld.floorHeight(f, x, z);
      if (h !== h) continue; // NaN
      if (h <= y + step && h > best) { best = h; bestF = f; }
    }
    if (!bestF) return null;
    out.y = best; out.surface = bestF.surface; out.floor = bestF;
    return out;
  }

  groundHeight(x, z, y, step = STEP_HEIGHT) {
    const g = this.ground(x, z, y, step, _g);
    return g ? g.y : -Infinity;
  }

  /**
   * Push a character capsule out of walls. Mutates pos {x,y,z}.
   * Returns true if any contact happened.
   */
  resolve(pos, radius, height = 1.8, iterations = 3) {
    let hit = false;
    for (let it = 0; it < iterations; it++) {
      let moved = false;
      const feet = pos.y;
      this._forBoxesNear(pos.x - radius, pos.z - radius, pos.x + radius, pos.z + radius, (b) => {
        if (b.maxY <= feet + WALL_IGNORE_BELOW || b.minY >= feet + height) return;
        const cx = pos.x < b.minX ? b.minX : pos.x > b.maxX ? b.maxX : pos.x;
        const cz = pos.z < b.minZ ? b.minZ : pos.z > b.maxZ ? b.maxZ : pos.z;
        const dx = pos.x - cx, dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= radius * radius) return;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2);
          const push = radius - d;
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
        } else {
          // Centre is inside the box: leave by the shallowest side.
          const l = pos.x - b.minX, r = b.maxX - pos.x, n = pos.z - b.minZ, s = b.maxZ - pos.z;
          const m = Math.min(l, r, n, s);
          if (m === l) pos.x = b.minX - radius;
          else if (m === r) pos.x = b.maxX + radius;
          else if (m === n) pos.z = b.minZ - radius;
          else pos.z = b.maxZ + radius;
        }
        moved = true;
      });
      for (let i = 0; i < this.rings.length; i++) {
        const ring = this.rings[i];
        if (!ring.enabled || pos.y + height < ring.minY || pos.y > ring.maxY) continue;
        const dx = pos.x - ring.cx, dz = pos.z - ring.cz;
        const d = Math.sqrt(dx * dx + dz * dz);
        const lim = ring.r - radius;
        if (d <= lim || d > ring.r + 0.5) continue;
        if (inGap(ring, Math.atan2(dz, dx))) continue;
        pos.x = ring.cx + (dx / d) * lim;
        pos.z = ring.cz + (dz / d) * lim;
        moved = true;
      }
      if (!moved) break;
      hit = true;
    }
    return hit;
  }

  /** True if a point sits inside any enabled blocking box (used for projectiles). */
  pointBlocked(x, y, z) {
    let blocked = false;
    this._forBoxesNear(x, z, x, z, (b) => {
      if (!blocked && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && y >= b.minY && y <= b.maxY) blocked = true;
    });
    if (blocked) return true;
    for (const ring of this.rings) {
      if (!ring.enabled || y < ring.minY || y > ring.maxY) continue;
      const dx = x - ring.cx, dz = z - ring.cz;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > ring.r && d < ring.r + 1.2 && !inGap(ring, Math.atan2(dz, dx))) return true;
    }
    return false;
  }

  /**
   * Ray vs. camera-blocking geometry. Direction must be normalised.
   * Returns the hit distance, or maxDist if nothing is hit.
   */
  raycast(ox, oy, oz, dx, dy, dz, maxDist) {
    let best = maxDist;
    const ex = ox + dx * maxDist, ez = oz + dz * maxDist;
    this._forBoxesNear(Math.min(ox, ex), Math.min(oz, ez), Math.max(ox, ex), Math.max(oz, ez), (b) => {
      if (!b.camera) return;
      const t = raySlab(ox, oy, oz, dx, dy, dz, b);
      if (t >= 0 && t < best) best = t;
    });
    for (const ring of this.rings) {
      if (!ring.enabled) continue;
      const px = ox - ring.cx, pz = oz - ring.cz;
      const c = px * px + pz * pz - ring.r * ring.r;
      if (c > 0) continue; // only from inside
      const a = dx * dx + dz * dz;
      if (a < 1e-8) continue;
      const bq = 2 * (px * dx + pz * dz);
      const t = (-bq + Math.sqrt(bq * bq - 4 * a * c)) / (2 * a);
      if (t < 0 || t >= best) continue;
      const hy = oy + dy * t;
      if (hy < ring.minY || hy > ring.maxY) continue;
      if (inGap(ring, Math.atan2(pz + dz * t, px + dx * t))) continue;
      best = t;
    }
    return best;
  }
}

const _g = { y: 0, surface: 'stone', floor: null };

function inGap(ring, a) {
  for (let i = 0; i < ring.gaps.length; i++) {
    const g = ring.gaps[i];
    let lo = g[0], hi = g[1];
    let ang = a;
    while (ang < lo) ang += Math.PI * 2;
    while (ang > lo + Math.PI * 2) ang -= Math.PI * 2;
    if (ang <= hi) return true;
  }
  return false;
}

function raySlab(ox, oy, oz, dx, dy, dz, b) {
  let tmin = -Infinity, tmax = Infinity;
  if (Math.abs(dx) < 1e-9) { if (ox < b.minX || ox > b.maxX) return -1; }
  else {
    let t1 = (b.minX - ox) / dx, t2 = (b.maxX - ox) / dx;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
  }
  if (Math.abs(dy) < 1e-9) { if (oy < b.minY || oy > b.maxY) return -1; }
  else {
    let t1 = (b.minY - oy) / dy, t2 = (b.maxY - oy) / dy;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
  }
  if (Math.abs(dz) < 1e-9) { if (oz < b.minZ || oz > b.maxZ) return -1; }
  else {
    let t1 = (b.minZ - oz) / dz, t2 = (b.maxZ - oz) / dz;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
  }
  if (tmax < tmin || tmax < 0) return -1;
  if (tmin < 0) return -1; // origin inside: ignore (camera starts inside the character's own space)
  return tmin;
}

export { inGap };
