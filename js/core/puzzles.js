// Puzzle and progression state. Pure module (no Three.js).

/** Deterministic PRNG (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates with a seeded RNG. Returns a new array. */
export function shuffledOrder(seed, items) {
  const r = rng(seed);
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    const t = out[i]; out[i] = out[j]; out[j] = t;
  }
  return out;
}

/** Opens once every listed brazier is lit (order does not matter). */
export class BrazierGate {
  constructor(ids) {
    this.ids = ids.slice();
    this.lit = new Set();
    this.open = false;
  }
  light(id) {
    if (!this.ids.includes(id) || this.lit.has(id)) return { changed: false, opened: false };
    this.lit.add(id);
    const opened = !this.open && this.lit.size === this.ids.length;
    if (opened) this.open = true;
    return { changed: true, opened };
  }
  get count() { return this.lit.size; }
}

/**
 * Ordered rune lock. Lighting the right next rune advances; a wrong one
 * snuffs every brazier and starts over.
 */
export class RuneLock {
  constructor(order) {
    this.order = order.slice();
    this.lit = [];
    this.solved = false;
  }
  light(rune) {
    if (this.solved) return 'ignored';
    if (this.lit.includes(rune)) return 'ignored';
    if (this.order[this.lit.length] !== rune) {
      this.lit = [];
      return 'wrong';
    }
    this.lit.push(rune);
    if (this.lit.length === this.order.length) { this.solved = true; return 'solved'; }
    return 'progress';
  }
  isLit(rune) { return this.lit.includes(rune); }
}

/** Permanent world progress. Survives death; reset only by a new game. */
export class Progress {
  constructor() { this.reset(); }
  reset() {
    this.flags = {
      westBeacon: false, eastBeacon: false, portcullis: false,
      key: false, bridge: false, wardenGate: false,
      runes: false, bossAwake: false, bossDefeated: false,
    };
    this.shrines = new Set(['battlements']);
    this.checkpoint = 'battlements';
    this.visited = new Set(['battlements']);
  }
  set(flag, v = true) {
    if (!(flag in this.flags)) throw new Error(`Unknown progress flag: ${flag}`);
    this.flags[flag] = v;
  }
  /** A ward is "fulfilled" when its main objective is done. */
  wardFulfilled(ward) {
    const f = this.flags;
    switch (ward) {
      case 'battlements': return f.portcullis;
      case 'crypt': return f.key && f.bridge;
      case 'armory': return f.runes;
      case 'sanctum': return f.bossDefeated;
      default: return false;
    }
  }
  /** Ordered objective list for the HUD. */
  objectives() {
    const f = this.flags;
    const beacons = (f.westBeacon ? 1 : 0) + (f.eastBeacon ? 1 : 0);
    return [
      { id: 'beacons', ward: 'battlements', text: `Kindle the twin Oath Beacons (${beacons}/2)`, done: f.portcullis, active: true },
      { id: 'key', ward: 'crypt', text: "Claim the Warden's Gate Key in the Flooded Crypts", done: f.key, active: f.portcullis },
      { id: 'bridge', ward: 'crypt', text: 'Drop the drawbridge back to the Battlements', done: f.bridge, active: f.key, optional: true },
      { id: 'gate', ward: 'armory', text: "Unlock the Warden's Gate", done: f.wardenGate, active: f.key },
      { id: 'runes', ward: 'armory', text: 'Kindle the three rune braziers in the carved order', done: f.runes, active: f.wardenGate },
      { id: 'warden', ward: 'sanctum', text: 'Ascend to the High Sanctum and end Vaelen', done: f.bossDefeated, active: f.runes },
    ];
  }
}
