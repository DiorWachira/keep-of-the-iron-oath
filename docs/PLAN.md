# Keep of the Iron Oath: build plan

## Goal
A complete, zero-build, browser-native third-person action-adventure: one oath-bound knight, one storm-lashed citadel in four connected wards, timed-parry combat, and a two-phase boss. It runs from static files on GitHub Pages with no external assets beyond the Three.js ES module.

**Players:** desktop players with a keyboard and mouse. **Done means:** a new player can go from the title screen to the "Oath Fulfilled" screen with no dead ends, the unit and e2e suites pass in CI, and Pages serves the build.

**Out of scope (v1):** gamepad, touch controls, save files across reloads, key remapping, localisation. These are filed as follow-up issues.

## Milestones (each is a GitHub milestone)
| # | Milestone | Exit criteria |
|---|---|---|
| M0 | Foundations | Renderer (r187, PCFShadowMap, ACES), fixed 60 Hz loop, hit-stop controller, collision core with unit tests, ADRs |
| M1 | Storm-Lashed Battlements | Ramparts, instanced torches + light pool, rain and lightning, twin beacons open the portcullis with chains and counterweights |
| M2 | The Flooded Crypts | Vaulted crypt, ripple water shader, wraiths and soul bolts, Warden's Gate key, one-way drawbridge shortcut |
| M3 | The Torch-Lit Armory | Racks, anvils, swinging censers, 3-brazier rune lock with carved clue pillars, square newel stair |
| M4 | The High Sanctum | Round hall, rose window beams, destructible pillars, Vaelen with two phases, posture break and critical strike |
| M5 | Feel and UX | Knight rig, 10x10 Verlet cloak, combo/parry/dodge, camera, Web Audio, HUD, guide, help drawer, inspector |
| M6 | Release | e2e suite, screenshots, README, CI, Pages deploy |

## Risks
| Risk | Mitigation |
|---|---|
| Collision snagging on doorways and stairs | Circle-vs-AABB push-out (corners are round for a circle), layered floor patches with a step height, ramps under visual steps; unit tests for corners, doorways and stairs |
| Frame time with many lights | Fixed pool of 8 point lights reassigned to the nearest sources, so shader light count never changes; merged static geometry per material |
| GC spikes | Scratch vectors at module scope, pooled particles and projectiles, no per-frame allocation in hot loops |
| WebGL in headless CI | Chromium with SwiftShader; e2e tests drive state through `window.__keep` and wait on DOM state rather than frame timing |
| Scope (one person, one pass) | Pure logic (collision, combat, puzzles, cloth) lives in `js/core/` with node tests; visuals are verified by screenshots |

## Status
All milestones M0–M6 implemented in the first release. Follow-ups live in GitHub issues under the "Backlog" milestone.
