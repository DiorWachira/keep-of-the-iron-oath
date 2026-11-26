import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from '../../js/core/collision.js';

const R = 0.4;

function walk(world, pos, vx, vz, steps, dt = 1 / 60) {
  for (let i = 0; i < steps; i++) {
    pos.x += vx * dt;
    pos.z += vz * dt;
    world.resolve(pos, R, 1.8);
  }
  return pos;
}

test('pushes a capsule out of a wall along the normal', () => {
  const w = new CollisionWorld();
  w.addBox(0, 0, -5, 1, 4, 5);
  const p = { x: -0.2, y: 0, z: 0 };
  w.resolve(p, R);
  assert.ok(Math.abs(p.x - -0.4) < 1e-6, `x=${p.x}`);
  assert.equal(p.z, 0);
});

test('slides along a wall when walking diagonally into it', () => {
  const w = new CollisionWorld();
  w.addBox(0, 0, -50, 1, 4, 50);
  const p = walk(w, { x: -1, y: 0, z: 0 }, 4, 4, 120);
  assert.ok(p.x <= -0.399 && p.x > -0.41, `stays against the wall, x=${p.x}`);
  assert.ok(p.z > 7.9, `keeps tangential motion, z=${p.z}`);
});

test('does not snag on a box corner', () => {
  const w = new CollisionWorld();
  w.addBox(0, 0, 0, 2, 4, 2);
  // Walk along -z past the corner at (0,0) while hugging it.
  const p = walk(w, { x: -0.3, y: 0, z: 3 }, 0, -4, 120);
  assert.ok(p.z < -4, `passes the corner, z=${p.z}`);
});

test('passes cleanly through a doorway, even off-centre', () => {
  const w = new CollisionWorld();
  // Wall along x at z in [-0.5,0.5], with a 1.4 m door at x in [-0.7, 0.7].
  w.addBox(-10, 0, -0.5, -0.7, 4, 0.5);
  w.addBox(0.7, 0, -0.5, 10, 4, 0.5);
  for (const startX of [0, 0.25, -0.28]) {
    const p = walk(w, { x: startX, y: 0, z: 3 }, 0, -4, 90);
    assert.ok(p.z < -2, `got through from x=${startX}, z=${p.z}`);
  }
});

test('a door frame corner deflects a slightly misaligned walker instead of stopping it', () => {
  const w = new CollisionWorld();
  w.addBox(-10, 0, -0.5, -0.7, 4, 0.5);
  w.addBox(0.7, 0, -0.5, 10, 4, 0.5);
  // Aim a bit too far right with a small lateral component toward the door centre.
  const p = walk(w, { x: 0.45, y: 0, z: 3 }, -0.4, -4, 90);
  assert.ok(p.z < -2, `z=${p.z}`);
});

test('low boxes below step height do not block', () => {
  const w = new CollisionWorld();
  w.addBox(-1, 0, -1, 1, 0.3, 1);
  const p = { x: 0, y: 0, z: 0 };
  assert.equal(w.resolve(p, R), false);
});

test('boxes above the head do not block', () => {
  const w = new CollisionWorld();
  w.addBox(-1, 2.5, -1, 1, 3, 1);
  const p = { x: 0, y: 0, z: 0 };
  assert.equal(w.resolve(p, R, 1.8), false);
});

test('ramp height interpolates and clamps', () => {
  const w = new CollisionWorld();
  const f = w.addRamp(0, 2, 0, 10, 'z', 0, 5);
  assert.equal(CollisionWorld.floorHeight(f, 1, 0), 0);
  assert.equal(CollisionWorld.floorHeight(f, 1, 5), 2.5);
  assert.equal(CollisionWorld.floorHeight(f, 1, 10), 5);
  assert.ok(Number.isNaN(CollisionWorld.floorHeight(f, 3, 5)));
});

test('stacked floors: picks the floor you are standing on, not the one overhead', () => {
  const w = new CollisionWorld();
  w.addFloor(0, 4, 0, 4, 0);
  w.addFloor(0, 4, 0, 4, 6);
  assert.equal(w.groundHeight(2, 2, 0), 0);
  assert.equal(w.groundHeight(2, 2, 6), 6);
  assert.equal(w.groundHeight(2, 2, 5.6), 6, 'within step height of the upper floor');
});

test('walking up a ramp keeps feet on the ramp', () => {
  const w = new CollisionWorld();
  w.addFloor(-2, 2, 8, 12, 0);
  w.addRamp(-2, 2, 0, 8, 'z', 3, 0); // rises toward -z
  let y = 0, z = 11;
  for (let i = 0; i < 200; i++) {
    z -= 4 / 60;
    const g = w.groundHeight(0, Math.max(z, 0), y);
    if (g > -Infinity) y = g;
  }
  assert.ok(Math.abs(y - 3) < 0.05, `reached the top, y=${y}`);
});

test('disabled boxes and floors are ignored', () => {
  const w = new CollisionWorld();
  const b = w.addBox(-1, 0, -1, 1, 4, 1);
  b.enabled = false;
  assert.equal(w.resolve({ x: 0, y: 0, z: 0 }, R), false);
  const f = w.addFloor(-1, 1, -1, 1, 2);
  f.enabled = false;
  assert.equal(w.groundHeight(0, 0, 2), -Infinity);
});

test('raycast hits a box at the right distance and skips non-camera boxes', () => {
  const w = new CollisionWorld();
  w.addBox(5, -1, -1, 6, 1, 1);
  assert.ok(Math.abs(w.raycast(0, 0, 0, 1, 0, 0, 20) - 5) < 1e-6);
  const w2 = new CollisionWorld();
  w2.addBox(5, -1, -1, 6, 1, 1, { camera: false });
  assert.equal(w2.raycast(0, 0, 0, 1, 0, 0, 20), 20);
});

test('ring keeps characters inside and lets them through the gap', () => {
  const w = new CollisionWorld();
  w.addRing(0, 0, 10, -1, 10, [[-0.2, 0.2]]); // gap facing +x
  const blocked = walk(w, { x: 0, y: 0, z: 0 }, 0, 6, 200);
  assert.ok(Math.hypot(blocked.x, blocked.z) <= 9.61, 'stopped at the wall');
  const through = walk(w, { x: 0, y: 0, z: 0 }, 6, 0, 200);
  assert.ok(through.x > 11, 'walked out through the gap');
});

test('camera ray from inside a ring hits the ring wall', () => {
  const w = new CollisionWorld();
  w.addRing(0, 0, 10, -1, 10);
  assert.ok(Math.abs(w.raycast(0, 1, 0, 0, 0, 1, 30) - 10) < 1e-6);
});
