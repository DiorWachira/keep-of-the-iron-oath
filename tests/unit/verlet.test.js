import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VerletCloth } from '../../js/core/verlet.js';

test('a 10x10 cloak pinned along its top hangs and keeps its length', () => {
  const c = new VerletCloth(10, 10, 0.1);
  assert.equal(c.n, 100);
  for (let i = 0; i < 10; i++) c.pin(i, (i - 4.5) * 0.1, 2, 0);
  // Push the cloth out sideways, then let it settle.
  for (let i = 10; i < c.n; i++) c.pos[i * 3 + 2] += 0.5;
  for (let s = 0; s < 600; s++) c.step(1 / 60, 0, -9.8, 0, 0.98, 8);
  const bottom = c.pos[(95) * 3 + 1];
  assert.ok(bottom < 2 - 0.8, `bottom row hangs down, y=${bottom}`);
  assert.ok(c.maxStretch() < 0.06, `constraints hold, stretch=${c.maxStretch()}`);
  for (let i = 0; i < 10; i++) assert.equal(c.pos[i * 3 + 1], 2, 'pins stay put');
});

test('sphere collision keeps particles outside the body', () => {
  const c = new VerletCloth(4, 4, 0.1);
  c.collideSphere(0, -0.15, 0, 0.3);
  for (let i = 0; i < c.n; i++) {
    const d = Math.hypot(c.pos[i * 3], c.pos[i * 3 + 1] + 0.15, c.pos[i * 3 + 2]);
    assert.ok(d >= 0.2999, `particle ${i} outside, d=${d}`);
  }
});

test('translate moves the cloth without adding velocity', () => {
  const c = new VerletCloth(3, 3, 0.1);
  c.translate(5, 0, 0);
  c.step(1 / 60, 0, 0, 0, 1, 1);
  assert.ok(Math.abs(c.pos[0] - (5 - 0.1)) < 1e-5);
});
