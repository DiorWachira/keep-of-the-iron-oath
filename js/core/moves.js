// Move timing helpers. Every move runs on four phases in normalised
// time u ∈ [0, 1]:
//   A  anticipation   [0, a)     wind-up, counter-rotation, centre of gravity dips
//   B  strike         [a, b)     hips lead, arm whips through, root-motion lunge, hit window
//   C  impact         (event)    hit-stop freeze when the blade overlaps a body
//   D  follow-through [b, 1]     blade carries past the strike plane, then recovers
// Inputs buffered during the move fire once the final 35% of recovery begins.
// Pure module (no Three.js).

import { CLASSES } from './classes.js';

/** The knight's moveset (kept as the default export point; other classes live in classes.js). */
export const MOVES = CLASSES.knight.moves;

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
