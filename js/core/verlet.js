// Verlet cloth after Thomas Jakobsen, "Advanced Character Physics" (Hitman: Codename 47).
// Position-based: integrate, then relax distance constraints a few times.
// Pure module (no Three.js).

export class VerletCloth {
  constructor(cols, rows, spacing) {
    this.cols = cols;
    this.rows = rows;
    this.n = cols * rows;
    this.pos = new Float32Array(this.n * 3);
    this.prev = new Float32Array(this.n * 3);
    this.pinned = new Uint8Array(this.n);
    this.constraints = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        this.pos[i * 3] = (c - (cols - 1) / 2) * spacing;
        this.pos[i * 3 + 1] = -r * spacing;
        this.pos[i * 3 + 2] = 0;
        if (c < cols - 1) this.constraints.push(i, i + 1, spacing);
        if (r < rows - 1) this.constraints.push(i, i + cols, spacing);
        // Shear constraints keep the cloak from collapsing into a rope.
        if (c < cols - 1 && r < rows - 1) {
          this.constraints.push(i, i + cols + 1, spacing * Math.SQRT2);
          this.constraints.push(i + 1, i + cols, spacing * Math.SQRT2);
        }
      }
    }
    this.constraints = Float32Array.from(this.constraints);
    this.prev.set(this.pos);
  }

  pin(i, x, y, z) {
    this.pinned[i] = 1;
    const o = i * 3;
    this.pos[o] = x; this.pos[o + 1] = y; this.pos[o + 2] = z;
    this.prev[o] = x; this.prev[o + 1] = y; this.prev[o + 2] = z;
  }

  /** Move a pinned particle (keeps its previous position so motion transfers to neighbours). */
  movePin(i, x, y, z) {
    const o = i * 3;
    this.prev[o] = this.pos[o]; this.prev[o + 1] = this.pos[o + 1]; this.prev[o + 2] = this.pos[o + 2];
    this.pos[o] = x; this.pos[o + 1] = y; this.pos[o + 2] = z;
  }

  /** Teleport the whole cloth by an offset (used on respawn and warps). */
  translate(dx, dy, dz) {
    for (let i = 0; i < this.n; i++) {
      const o = i * 3;
      this.pos[o] += dx; this.pos[o + 1] += dy; this.pos[o + 2] += dz;
      this.prev[o] += dx; this.prev[o + 1] += dy; this.prev[o + 2] += dz;
    }
  }

  step(dt, gx, gy, gz, damping = 0.985, iterations = 6) {
    const p = this.pos, q = this.prev;
    const dt2 = dt * dt;
    for (let i = 0; i < this.n; i++) {
      if (this.pinned[i]) continue;
      const o = i * 3;
      const x = p[o], y = p[o + 1], z = p[o + 2];
      p[o] = x + (x - q[o]) * damping + gx * dt2;
      p[o + 1] = y + (y - q[o + 1]) * damping + gy * dt2;
      p[o + 2] = z + (z - q[o + 2]) * damping + gz * dt2;
      q[o] = x; q[o + 1] = y; q[o + 2] = z;
    }
    this.relax(iterations);
  }

  relax(iterations) {
    const p = this.pos, c = this.constraints, pin = this.pinned;
    for (let k = 0; k < iterations; k++) {
      for (let j = 0; j < c.length; j += 3) {
        const a = c[j], b = c[j + 1], rest = c[j + 2];
        const ao = a * 3, bo = b * 3;
        const dx = p[bo] - p[ao], dy = p[bo + 1] - p[ao + 1], dz = p[bo + 2] - p[ao + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const diff = (d - rest) / d;
        const pa = pin[a], pb = pin[b];
        if (pa && pb) continue;
        const wa = pa ? 0 : pb ? 1 : 0.5;
        const wb = pb ? 0 : pa ? 1 : 0.5;
        p[ao] += dx * diff * wa; p[ao + 1] += dy * diff * wa; p[ao + 2] += dz * diff * wa;
        p[bo] -= dx * diff * wb; p[bo + 1] -= dy * diff * wb; p[bo + 2] -= dz * diff * wb;
      }
    }
  }

  /** Push free particles out of a sphere. */
  collideSphere(cx, cy, cz, r) {
    const p = this.pos;
    for (let i = 0; i < this.n; i++) {
      if (this.pinned[i]) continue;
      const o = i * 3;
      const dx = p[o] - cx, dy = p[o + 1] - cy, dz = p[o + 2] - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < r * r && d2 > 1e-10) {
        const d = Math.sqrt(d2);
        const s = r / d;
        p[o] = cx + dx * s; p[o + 1] = cy + dy * s; p[o + 2] = cz + dz * s;
      }
    }
  }

  floor(y) {
    const p = this.pos;
    for (let i = 0; i < this.n; i++) {
      const o = i * 3 + 1;
      if (p[o] < y) p[o] = y;
    }
  }

  maxStretch() {
    let worst = 0;
    const p = this.pos, c = this.constraints;
    for (let j = 0; j < c.length; j += 3) {
      const ao = c[j] * 3, bo = c[j + 1] * 3;
      const d = Math.hypot(p[bo] - p[ao], p[bo + 1] - p[ao + 1], p[bo + 2] - p[ao + 2]);
      worst = Math.max(worst, Math.abs(d - c[j + 2]) / c[j + 2]);
    }
    return worst;
  }
}
