import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveIncoming, phaseAt, inArc, Posture, Stamina, PARRY_WINDOW, PLAYER_ATTACKS, attackLength,
} from '../../js/core/combat.js';

// Defender at the origin facing +z; attacker in front at z=2.
const base = { iframes: false, sinceParry: Infinity, guarding: false, stamina: 100, fx: 0, fz: 1, x: 0, z: 0 };
const strike = { fromX: 0, fromZ: 2, damage: 30, guardCost: 25, parryable: true };

test('i-frames dodge everything', () => {
  assert.equal(resolveIncoming({ ...base, iframes: true }, strike).result, 'dodged');
});

test('a tap inside the 180 ms window parries', () => {
  assert.equal(PARRY_WINDOW, 0.18);
  assert.equal(resolveIncoming({ ...base, sinceParry: 0.17 }, strike).result, 'parried');
  assert.equal(resolveIncoming({ ...base, sinceParry: 0 }, strike).result, 'parried');
});

test('a late tap falls through to a guard', () => {
  const r = resolveIncoming({ ...base, sinceParry: 0.19, guarding: true }, strike);
  assert.equal(r.result, 'blocked');
  assert.equal(r.stamina, 25);
});

test('guarding with too little stamina breaks the guard', () => {
  assert.equal(resolveIncoming({ ...base, guarding: true, stamina: 20 }, strike).result, 'guardbreak');
});

test('unblockable attacks go through a guard but can still be parried', () => {
  const sweep = { ...strike, unblockable: true };
  assert.equal(resolveIncoming({ ...base, guarding: true }, sweep).result, 'hit');
  assert.equal(resolveIncoming({ ...base, sinceParry: 0.05 }, sweep).result, 'parried');
});

test('unparryable attacks (shockwave) cannot be parried', () => {
  const wave = { ...strike, parryable: false, unblockable: true };
  assert.equal(resolveIncoming({ ...base, sinceParry: 0.05, guarding: true }, wave).result, 'hit');
});

test('strikes from behind ignore guard and parry', () => {
  const behind = { ...strike, fromZ: -2 };
  assert.equal(resolveIncoming({ ...base, sinceParry: 0.05, guarding: true }, behind).result, 'hit');
});

test('attack phases follow windup, active, recovery', () => {
  const a = PLAYER_ATTACKS.light1;
  assert.equal(phaseAt(a, 0), 'windup');
  assert.equal(phaseAt(a, a.windup + 0.01), 'active');
  assert.equal(phaseAt(a, a.windup + a.active + 0.01), 'recovery');
  assert.equal(phaseAt(a, attackLength(a) + 0.01), 'done');
});

test('arc test respects range and facing', () => {
  assert.equal(inArc(0, 0, 0, 1, 0, 2, 2.5, 0.3), true);
  assert.equal(inArc(0, 0, 0, 1, 0, 3, 2.5, 0.3), false);
  assert.equal(inArc(0, 0, 0, 1, 2, 0.1, 2.5, 0.3), false, 'off to the side');
  assert.equal(inArc(0, 0, 0, 1, 0, -2, 2.5, 0.3), false, 'behind');
});

test('posture breaks at max and decays after its delay', () => {
  const p = new Posture(100, 20, 1);
  assert.equal(p.hit(60), false);
  assert.equal(p.hit(40), true);
  p.reset();
  p.hit(50);
  p.update(0.5);
  assert.equal(p.value, 50, 'no decay during delay');
  p.update(0.6); // finishes the delay
  p.update(1);
  assert.equal(p.value, 30);
});

test('stamina allows an action while above zero, then regenerates after a delay', () => {
  const s = new Stamina(100);
  assert.equal(s.spend(90), true);
  assert.equal(s.spend(30), true, 'Souls-style overdraft to zero');
  assert.equal(s.value, 0);
  assert.equal(s.spend(10), false);
  s.update(0.6);
  s.update(1);
  assert.ok(s.value > 30);
});
