// The knight's moveset as data. Every move runs on four phases in normalised
// time u ∈ [0, 1]:
//   A  anticipation   [0, a)     wind-up, counter-rotation, centre of gravity dips
//   B  strike         [a, b)     hips lead, arm whips through, root-motion lunge, hit window
//   C  impact         (event)    hit-stop freeze when the blade overlaps a body
//   D  follow-through [b, 1]     blade carries past the strike plane, then recovers
// Inputs buffered during the move fire once the final 35% of recovery begins.
// Pure module (no Three.js).

export const MOVES = {
  // 3-hit light chain.
  light1: { kind: 'attack', label: 'Forehand cleave', dur: 0.64, a: 0.30, b: 0.45, stamina: 14, damage: 26, posture: 12, lunge: 1.5, hitstop: 0.055, chain: 'light2', swing: 1 },
  light2: { kind: 'attack', label: 'Rising backhand', dur: 0.6, a: 0.26, b: 0.42, stamina: 14, damage: 28, posture: 14, lunge: 1.3, hitstop: 0.055, chain: 'light3', swing: -1 },
  light3: { kind: 'attack', label: 'Overhand crush', dur: 1.0, a: 0.36, b: 0.5, stamina: 20, damage: 44, posture: 28, lunge: 2.0, hitstop: 0.085, heavy: true, leap: 0.38, chain: 'light1', swing: 0, slam: true },
  // Charged heavy thrust (hold LMB, or Shift + LMB). Damage and reach grow with charge.
  thrust: { kind: 'attack', label: 'Charged thrust', dur: 0.78, a: 0.12, b: 0.32, stamina: 24, damage: 46, posture: 34, lunge: 2.4, lungePerCharge: 1.4, damagePerCharge: 0.6, hitstop: 0.085, heavy: true, swing: 0 },
  // Oath Flame-Strike: the thrust, ignited, when the Oath is full.
  flame: { kind: 'attack', label: 'Oath Flame-Strike', dur: 0.86, a: 0.14, b: 0.36, stamina: 20, damage: 92, posture: 80, lunge: 3.0, hitstop: 0.085, heavy: true, swing: 0, flame: true },
  // Rising slash out of a roll or a sprint.
  rising: { kind: 'attack', label: 'Rising counter', dur: 0.7, a: 0.18, b: 0.38, stamina: 16, damage: 32, posture: 22, lunge: 2.2, hitstop: 0.055, swing: -1, chain: 'light2' },
  // Riposte execution thrust after a parry, or on a posture-broken foe.
  riposte: { kind: 'attack', label: 'Riposte', dur: 0.92, a: 0.3, b: 0.44, stamina: 0, damage: 70, posture: 60, lunge: 1.7, hitstop: 0.085, heavy: true, crit: true, swing: 0 },
  // Shield bash / deflect snap: the parry window opens on the press.
  parry: { kind: 'guard', label: 'Deflect', dur: 0.36, a: 0.1, b: 0.4, stamina: 0, lunge: 0.35 },
  kindle: { kind: 'util', label: 'Kindle', dur: 0.82, a: 0.4, b: 0.5, fireAt: 0.48 },
  heal: { kind: 'util', label: 'Drink', dur: 1.15, a: 0.45, b: 0.52, fireAt: 0.52 },
};

export const CHAIN_FROM = 0.65;    // fraction of recovery after which a buffered input fires (final 35%)
export const DODGE_CANCEL_FROM = 0.3;
export const HEAVY_HOLD = 0.26;    // seconds of LMB hold before charging begins
export const CHARGE_FULL = 0.9;    // seconds of charge for full power
export const CHARGE_MAX = 1.6;     // auto-release
export const RIPOSTE_WINDOW = 0.9; // seconds after a parry in which LMB becomes a riposte
export const RISING_WINDOW = 0.35; // seconds after a roll in which LMB becomes a rising slash

/** Normalised time and phase for a move at time t (seconds). */
export function phaseOf(move, t) {
  const u = Math.max(0, t / move.dur);
  let phase = 'recovery';
  if (u < move.a) phase = 'anticipation';
  else if (u < move.b) phase = 'strike';
  else if (u >= 1) phase = 'done';
  return { u, phase };
}

/** Seconds at which the strike (hit window) opens and closes. */
export function strikeWindow(move) {
  return [move.a * move.dur, move.b * move.dur];
}

export function canChain(move, t) {
  const u = t / move.dur;
  return u >= move.b + (1 - move.b) * CHAIN_FROM;
}

export function canDodgeCancel(move, t) {
  const u = t / move.dur;
  return move.kind !== 'attack' ? u >= move.b : u >= move.b + (1 - move.b) * DODGE_CANCEL_FROM;
}

/** Bell-shaped root-motion speed so that the lunge covers `dist` across late anticipation + strike. */
export function lungeSpeed(move, t, dist) {
  const start = move.a * 0.55 * move.dur, end = move.b * move.dur;
  if (t < start || t > end || dist <= 0) return 0;
  const k = (t - start) / (end - start);
  // ∫ sin(πk) dk over [0,1] = 2/π, so peak = dist·π / (2·span).
  return Math.sin(k * Math.PI) * dist * Math.PI / (2 * (end - start));
}

/** Damage, posture and lunge for an attack, scaled by charge (0..1) where relevant. */
export function attackStats(move, charge = 0) {
  const c = Math.max(0, Math.min(1, charge));
  return {
    damage: Math.round((move.damage || 0) * (1 + (move.damagePerCharge || 0) * c)),
    posture: Math.round((move.posture || 0) * (1 + (move.damagePerCharge || 0) * c)),
    lunge: (move.lunge || 0) + (move.lungePerCharge || 0) * c,
  };
}
