import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGamepad } from '../../js/core/gamepad.js';

function controller() {
  return {
    connected: true, index: 1, mapping: 'standard', axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  };
}

test('both sticks have radial dead zones, proportional travel and bounded diagonals', () => {
  const pad = controller();
  pad.axes = [0.12, -0.12, -0.1, 0.1];
  const rest = readGamepad([null, pad]);
  assert.equal(rest.active, false);
  pad.axes = [1, -1, -0.5, 0.5];
  const p = readGamepad([null, pad], rest);
  assert.ok(Math.abs(Math.hypot(p.x, p.y) - 1) < 1e-9);
  assert.ok(p.x > 0 && p.y > 0 && p.lookX < 0 && p.lookY > 0);
  assert.ok(Math.hypot(p.lookX, p.lookY) < 0.71);
});

test('LT and RT press once, hold through jitter and release independently', () => {
  const pad = controller();
  let prev;
  const sample = (lt, rt) => {
    pad.buttons[6].value = lt; pad.buttons[7].value = rt;
    return prev = readGamepad([pad], prev);
  };
  sample(0, 0);
  assert.deepEqual(sample(0.8, 1).edges, { rmbPressed: true, lmbPressed: true });
  assert.deepEqual(sample(0.45, 0.45).edges, {});
  assert.ok(prev.guard && prev.attack);
  assert.deepEqual(sample(1, 0.2).edges, { lmbReleased: true });
  assert.ok(prev.guard && !prev.attack);
  assert.deepEqual(sample(0, 0).edges, {});
});

test('a held button never repeats a move or a menu choice', () => {
  const pad = controller();
  const rest = readGamepad([pad]);
  for (const i of [0, 1, 2, 3, 4, 8, 9, 11, 15]) pad.buttons[i].pressed = true;
  const p = readGamepad([pad], rest);
  assert.deepEqual(p.edges, { interactPressed: true, dodgePressed: true, healPressed: true, specialPressed: true, lockPressed: true });
  assert.ok(p.sprint && p.confirm && p.back && p.guide && p.pause && p.direction === 1);
  const next = readGamepad([pad], p);
  assert.deepEqual(next.edges, {});
  assert.ok(next.sprint && !next.confirm && !next.back && !next.guide && !next.pause && !next.direction);
});

test('missing, disconnected and unmapped pads are ignored; a replacement must return to neutral', () => {
  const pad = controller();
  assert.equal(readGamepad(), null);
  assert.equal(readGamepad([null, { ...pad, connected: false }, { ...pad, mapping: '' }]), null);
  const rest = readGamepad([pad]);
  pad.index++;
  pad.axes[0] = 1;
  pad.buttons[7].value = 1;
  const blocked = readGamepad([pad], rest);
  assert.ok(blocked.waiting);
  pad.axes[0] = pad.buttons[7].value = 0;
  assert.deepEqual(readGamepad([pad], blocked).edges, {});
});
