import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BrazierGate, RuneLock, shuffledOrder, Progress } from '../../js/core/puzzles.js';

test('twin beacons open the gate once both are lit, in either order', () => {
  const g = new BrazierGate(['west', 'east']);
  assert.deepEqual(g.light('east'), { changed: true, opened: false });
  assert.deepEqual(g.light('east'), { changed: false, opened: false }, 'relighting does nothing');
  assert.deepEqual(g.light('west'), { changed: true, opened: true });
  assert.equal(g.open, true);
  assert.equal(g.light('north').changed, false, 'unknown brazier ignored');
});

test('rune lock advances on the right order and resets on a wrong rune', () => {
  const l = new RuneLock(['moon', 'tower', 'crown']);
  assert.equal(l.light('moon'), 'progress');
  assert.equal(l.light('crown'), 'wrong');
  assert.deepEqual(l.lit, []);
  assert.equal(l.light('moon'), 'progress');
  assert.equal(l.light('moon'), 'ignored');
  assert.equal(l.light('tower'), 'progress');
  assert.equal(l.light('crown'), 'solved');
  assert.equal(l.light('moon'), 'ignored');
});

test('seeded shuffle is deterministic and a permutation', () => {
  const a = shuffledOrder(42, ['moon', 'tower', 'crown']);
  const b = shuffledOrder(42, ['moon', 'tower', 'crown']);
  assert.deepEqual(a, b);
  assert.deepEqual(a.slice().sort(), ['crown', 'moon', 'tower']);
});

test('progress objectives unlock in order and wards fulfil', () => {
  const p = new Progress();
  assert.equal(p.objectives().find((o) => o.id === 'key').active, false);
  p.set('westBeacon'); p.set('eastBeacon'); p.set('portcullis');
  assert.equal(p.wardFulfilled('battlements'), true);
  assert.equal(p.objectives().find((o) => o.id === 'key').active, true);
  assert.throws(() => p.set('nope'));
  p.reset();
  assert.equal(p.flags.portcullis, false);
});
