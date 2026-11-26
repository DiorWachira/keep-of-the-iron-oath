import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOVES, phaseOf, canChain, canDodgeCancel, lungeSpeed, attackStats, strikeWindow } from '../../js/core/moves.js';
import { segmentDistance } from '../../js/core/combat.js';

test('light attacks follow the 30 / 15 / 55 phase split', () => {
  const m = MOVES.light1;
  assert.equal(m.a, 0.30);
  assert.ok(Math.abs((m.b - m.a) - 0.15) < 1e-9);
  assert.equal(phaseOf(m, 0).phase, 'anticipation');
  assert.equal(phaseOf(m, m.dur * 0.35).phase, 'strike');
  assert.equal(phaseOf(m, m.dur * 0.6).phase, 'recovery');
  assert.equal(phaseOf(m, m.dur).phase, 'done');
});

test('every move has ordered phases and a positive duration', () => {
  for (const [name, m] of Object.entries(MOVES)) {
    assert.ok(m.dur > 0, name);
    assert.ok(m.a > 0 && m.a < m.b && m.b < 1, `${name} phases`);
    if (m.chain) assert.ok(MOVES[m.chain], `${name} chains to a real move`);
  }
});

test('buffered inputs chain only in the final 35% of recovery', () => {
  const m = MOVES.light1;
  const recStart = m.b * m.dur;
  const recLen = (1 - m.b) * m.dur;
  assert.equal(canChain(m, recStart + recLen * 0.6), false);
  assert.equal(canChain(m, recStart + recLen * 0.66), true);
});

test('dodge can cancel attack recovery after 30%, never the strike', () => {
  const m = MOVES.light3;
  assert.equal(canDodgeCancel(m, m.a * m.dur + 0.01), false);
  assert.equal(canDodgeCancel(m, m.dur * 0.95), true);
});

test('root-motion lunge integrates to the requested distance', () => {
  const m = MOVES.light1;
  let d = 0;
  const dt = 1 / 600;
  for (let t = 0; t < m.dur; t += dt) d += lungeSpeed(m, t, 1.5) * dt;
  assert.ok(Math.abs(d - 1.5) < 0.02, `covered ${d}`);
  assert.equal(lungeSpeed(m, m.dur * 0.9, 1.5), 0, 'no drift in recovery');
});

test('charge scales the heavy thrust', () => {
  const lo = attackStats(MOVES.thrust, 0), hi = attackStats(MOVES.thrust, 1);
  assert.ok(hi.damage > lo.damage && hi.lunge > lo.lunge);
  assert.deepEqual(attackStats(MOVES.light1, 1), { damage: 26, posture: 12, lunge: 1.5 });
});

test('strike window is inside the move', () => {
  const [s, e] = strikeWindow(MOVES.riposte);
  assert.ok(s > 0 && e > s && e < MOVES.riposte.dur);
});

test('segment distance: crossing, parallel and separated segments', () => {
  assert.ok(Math.abs(segmentDistance([-1, 0, 0], [1, 0, 0], [0, -1, 1], [0, 1, 1]) - 1) < 1e-9);
  assert.ok(Math.abs(segmentDistance([0, 0, 0], [0, 2, 0], [1, 0, 0], [1, 2, 0]) - 1) < 1e-9);
  assert.ok(Math.abs(segmentDistance([0, 0, 0], [1, 0, 0], [3, 0, 0], [4, 0, 0]) - 2) < 1e-9);
  assert.ok(segmentDistance([0, 0, 0], [1, 1, 1], [1, 1, 1], [2, 0, 0]) < 1e-9);
});

test('utility moves have finite stats (no NaN root motion)', () => {
  for (const name of ['kindle', 'heal', 'parry']) {
    const st = attackStats(MOVES[name], 0);
    for (const v of Object.values(st)) assert.ok(Number.isFinite(v), name);
    for (let t = 0; t < MOVES[name].dur; t += 0.05) assert.ok(Number.isFinite(lungeSpeed(MOVES[name], t, st.lunge)), name);
  }
});
