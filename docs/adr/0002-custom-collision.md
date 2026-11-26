# ADR 0002: Hand-written collision instead of a physics engine

**Status:** accepted

## Context
Players must slide smoothly along walls, through doorways and up stairs with zero snagging. The level is axis-aligned stone architecture with one round hall.

## Decision
`js/core/collision.js` holds a small, tested collision world:
- **Walls** are AABBs with a vertical range. Characters are vertical capsules, treated as circles on the ground plane. Push-out uses the closest point on each box, so box corners behave like rounded corners and the character slides past them.
- **Floors** are flat patches and ramps. Ground height is the highest patch at or below `feet + stepHeight`, which supports stacked floors (the stair landing above its own entrance).
- **Rings** keep characters inside the round sanctum, with angular gaps for doors.
- **Raycasts** (slab method, plus ring exit) give the camera its push-in.
- A uniform grid keeps queries cheap.

## Consequences
No dependency, deterministic, and testable in Node. It does not do rigid-body dynamics; debris and sparks use their own simple integrators.

## Alternatives considered
cannon-es or Rapier (WASM). Both are capable but add a dependency and a load step for what is a character-vs-static-level problem.
