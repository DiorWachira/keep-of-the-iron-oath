// Combat rules: timing windows, hit resolution, posture and stamina.
// Pure module (no Three.js).

export const PARRY_WINDOW = 0.18;       // seconds after a guard tap that deflects
export const PARRY_COOLDOWN = 0.35;     // a new tap only opens a window if the last one is this old
export const HITSTOP_PARRY = 0.075;     // freeze frame on a parry
export const HITSTOP_HIT = 0.045;
export const HITSTOP_CRIT = 0.12;
export const FRONT_DOT = 0.25;          // guard / parry cone (cos ~75 deg)

/** Attack phase at time t (seconds since the attack began). */
export function phaseAt(atk, t) {
  if (t < atk.windup) return 'windup';
  if (t < atk.windup + atk.active) return 'active';
  if (t < atk.windup + atk.active + atk.recovery) return 'recovery';
  return 'done';
}

export function attackLength(atk) {
  return atk.windup + atk.active + atk.recovery;
}

/** Dot product between a unit facing vector and the direction to a point. */
export function facingDot(px, pz, fx, fz, tx, tz) {
  let dx = tx - px, dz = tz - pz;
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) return 1;
  dx /= d; dz /= d;
  return fx * dx + fz * dz;
}

/** Is target within range and inside the attacker's forward arc (cos threshold)? */
export function inArc(ax, az, fx, fz, tx, tz, range, arcCos, targetRadius = 0) {
  const d = Math.hypot(tx - ax, tz - az);
  if (d > range + targetRadius) return false;
  if (d < 0.6) return true;
  return facingDot(ax, az, fx, fz, tx, tz) >= arcCos;
}

/**
 * Resolve an incoming strike against a defender.
 * defender: { iframes, sinceParry, guarding, stamina, fx, fz, x, z }
 * attack:   { fromX, fromZ, damage, guardCost, parryable, unblockable }
 * Returns { result: 'dodged'|'parried'|'blocked'|'guardbreak'|'hit', damage, stamina }
 */
export function resolveIncoming(defender, attack) {
  if (defender.iframes) return { result: 'dodged', damage: 0, stamina: 0 };
  const front = facingDot(defender.x, defender.z, defender.fx, defender.fz, attack.fromX, attack.fromZ) >= FRONT_DOT;
  if (front && attack.parryable !== false && defender.sinceParry <= (defender.parryWindow ?? PARRY_WINDOW)) {
    return { result: 'parried', damage: 0, stamina: 0 };
  }
  if (front && defender.guarding && !attack.unblockable) {
    const cost = (attack.guardCost ?? attack.damage * 1.1) * (defender.blockCost ?? 1);
    if (defender.stamina - cost <= 0) {
      return { result: 'guardbreak', damage: Math.round(attack.damage * 0.5), stamina: defender.stamina };
    }
    return { result: 'blocked', damage: Math.round(attack.damage * 0.08), stamina: cost };
  }
  return { result: 'hit', damage: attack.damage, stamina: 0 };
}

/**
 * Shortest distance between segments p1-q1 and p2-q2 (arrays [x,y,z]).
 * Used for frame-accurate blade vs. body overlap.
 */
export function segmentDistance(p1, q1, p2, q2) {
  const d1 = [q1[0] - p1[0], q1[1] - p1[1], q1[2] - p1[2]];
  const d2 = [q2[0] - p2[0], q2[1] - p2[1], q2[2] - p2[2]];
  const r = [p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  let s, t;
  if (a <= 1e-12 && e <= 1e-12) return Math.sqrt(dot(r, r));
  if (a <= 1e-12) { s = 0; t = Math.min(1, Math.max(0, f / e)); }
  else {
    const c = dot(d1, r);
    if (e <= 1e-12) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
    else {
      const b = dot(d1, d2), denom = a * e - b * b;
      s = denom > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / denom)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
      else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  const cx = p1[0] + d1[0] * s - (p2[0] + d2[0] * t);
  const cy = p1[1] + d1[1] * s - (p2[1] + d2[1] * t);
  const cz = p1[2] + d1[2] * s - (p2[2] + d2[2] * t);
  return Math.sqrt(cx * cx + cy * cy + cz * cz);
}

export class Gauge {
  constructor(max, { regen = 0, delay = 0, value = max } = {}) {
    this.max = max;
    this.value = value;
    this.regen = regen;
    this.delay = delay;
    this.cooldown = 0;
  }
  get ratio() { return this.max > 0 ? this.value / this.max : 0; }
  fill() { this.value = this.max; this.cooldown = 0; }
  add(v) { this.value = Math.min(this.max, this.value + v); return this.value >= this.max; }
  sub(v) { this.value = Math.max(0, this.value - v); this.cooldown = this.delay; return this.value <= 0; }
  update(dt, regenScale = 1) {
    if (this.cooldown > 0) { this.cooldown -= dt; return; }
    if (this.regen > 0) this.value = Math.min(this.max, this.value + this.regen * regenScale * dt);
    else if (this.regen < 0) this.value = Math.max(0, this.value + this.regen * regenScale * dt);
  }
}

/** Stamina: any action is allowed while stamina > 0, then it goes negative-clamped to 0 (Souls-style). */
export class Stamina extends Gauge {
  constructor(max = 100) { super(max, { regen: 34, delay: 0.55 }); }
  canAct() { return this.value > 0.5; }
  spend(n) {
    if (!this.canAct()) return false;
    this.sub(n);
    return true;
  }
}

/** Posture fills when struck or parried; breaking it staggers. Decays after a delay. */
export class Posture extends Gauge {
  constructor(max, decay = 12, delay = 1.6) { super(max, { regen: -decay, delay, value: 0 }); }
  /** Returns true when this hit breaks posture. */
  hit(v) {
    this.value = Math.min(this.max, this.value + v);
    this.cooldown = this.delay;
    return this.value >= this.max;
  }
  reset() { this.value = 0; this.cooldown = 0; }
}

// Player attack table (seconds, damage, posture damage, stamina cost, reach, arc cos).
export const PLAYER_ATTACKS = {
  light1: { name: 'light1', windup: 0.15, active: 0.13, recovery: 0.28, damage: 26, posture: 12, stamina: 14, range: 2.5, arc: 0.3, lunge: 2.2 },
  light2: { name: 'light2', windup: 0.13, active: 0.13, recovery: 0.28, damage: 28, posture: 13, stamina: 14, range: 2.5, arc: 0.3, lunge: 2.2 },
  light3: { name: 'light3', windup: 0.24, active: 0.15, recovery: 0.42, damage: 40, posture: 22, stamina: 18, range: 2.7, arc: 0.2, lunge: 3.2 },
  heavy:  { name: 'heavy',  windup: 0.18, active: 0.17, recovery: 0.5,  damage: 52, posture: 36, stamina: 26, range: 2.8, arc: 0.25, lunge: 2.6 },
  flame:  { name: 'flame',  windup: 0.18, active: 0.2,  recovery: 0.55, damage: 90, posture: 80, stamina: 20, range: 3.4, arc: 0.0, lunge: 3.4 },
  riposte:{ name: 'riposte',windup: 0.32, active: 0.16, recovery: 0.6,  damage: 0,  posture: 0,  stamina: 0,  range: 3.2, arc: -0.2, lunge: 1.2 },
};

export const COMBO = ['light1', 'light2', 'light3'];
export const COMBO_BUFFER = 0.38;   // seconds before the end of an attack in which the next press chains
export const HEAVY_HOLD = 0.28;     // hold LMB this long for a heavy
export const RIPOSTE_DAMAGE = { sentinel: 999, wraith: 999, boss: 280 };
