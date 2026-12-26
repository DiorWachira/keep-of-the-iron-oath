# Keep of the Iron Oath

A third-person castle-siege and dungeon-crawling action game that runs in the browser with **zero build steps and zero external assets**. Every stone, plate of armour, rain streak, shader, cloak fold and sound is generated in code on top of [Three.js r187](https://threejs.org).

**Play:** https://diorwachira.github.io/keep-of-the-iron-oath/

![The Oath-Bound Knight in the storm](docs/screenshots/knight.png)

## The oath

Vaelen swore to keep this citadel. Somewhere along the way the corruption in his lantern started keeping him instead. You are the last knight of his order. You climb the storm-lashed walls alone, through four wards, sworn to end him.

## The four wards

| Ward | What happens there |
|---|---|
| **I. The Storm-Lashed Battlements** | Rain-slick ramparts under lightning. Climb the west and east watchtowers and kindle the **twin Oath Beacons**. Chains, pulleys and counterweights then winch the iron portcullis open. |
| **II. The Flooded Crypts** | Rib-vaulted tombs under ankle-deep black water. A ripple shader rings out from every footstep. Spectral wraiths phase-dash and fire soul bolts you can deflect back. Claim the **Warden's Gate Key**, then kick down a **one-way drawbridge** back to the first shrine. |
| **III. The Torch-Lit Armory** | Weapon racks, anvils, a live forge and swinging censers whose light swings with them. Three **rune braziers** must burn in the order carved on the pillars (count the notches). Then the stair barrier sinks. |
| **IV. The High Sanctum** | A square newel stair and an open flying bridge lead to a round hall under a shattered rose window, with moonlight shafts and pillars that break. Vaelen wakes when you cross the threshold. |

```
 Crypts (y −6) ◄── descending corridor ── Gatehouse ──► Warden's Gate ──► Armory ──► newel stair ──► Terrace ──► Sanctum (y +6)
      │ exit stair                         ▲ portcullis                                                          (Vaelen)
 Landing ══ drawbridge (one-way) ══► Battlements (shrine, twin beacons on the watchtowers)
```

## The three oaths

Choose a class on the select screen after **Take the Oath**. Each has its own look, weapon, moveset, feel and special move (`F`, costs half the Oath meter).

| | Knight of the Oath | Ironbound Vanguard | Ashen Duelist |
|---|---|---|---|
| Look | Crowned great helm, blued plate, kite shield, long oxblood cape | Horned bucket helm, blackened heavy plate, fur mantle | Hood and ember-eyed mask, leather and mail, long ash cape |
| Weapon | Longsword and kite shield | Two-handed greathammer | Twin curved sabres |
| Feel | Balanced; 3-hit chain | Slow, hyper-armoured swings that crush posture | Fast and fragile; 4-cut chain, longest roll |
| Deflect | 180 ms shield snap | 140 ms haft deflect, efficient block | 220 ms dagger catch, weak block |
| Special | **Oath Flame-Strike**: a burning 3 m lunge | **Earthsplitter**: leaping slam, a 5 m shockwave hits every foe | **Ember Step**: an untouchable 7 m dash that cuts all it passes |

![Choose your oath](docs/screenshots/select.png)

| Knight | Vanguard | Duelist |
|---|---|---|
| ![Knight](docs/screenshots/knight.png) | ![Vanguard](docs/screenshots/vanguard.png) | ![Duelist](docs/screenshots/duelist.png) |

## Combat

Every melee strike is a timeline in four phases (`js/core/moves.js`):

1. **Anticipation (30%).** The blade goes back behind the shoulder, hips and torso counter-rotate away from the target, the centre of gravity dips, and the shield tucks in.
2. **Strike (15%).** The hips snap first, then spine and chest, and the sword arm whips through last. That kinetic chain is a per-joint-group time lag on the same keyframes. A root-motion lunge (1.2 to 3 m) slides you toward the locked target and respects walls, and a steel-to-amber ribbon traces the blade tip.
3. **Impact.** A hit only counts when the blade's swept segment overlaps the enemy's body capsule. Then the world freezes for **55 ms** (light) or **85 ms** (heavy or riposte), sparks fly along the blade's path, the foe flinches toward the side you struck and is knocked back, and the camera kicks the same way.
4. **Follow-through (55%).** The blade carries past the strike plane before settling back into guard. Inputs buffered during a move fire in the last 35% of recovery, so combos chain fluidly. A roll can cancel recovery.

| Move | Input |
|---|---|
| Forehand cleave → rising backhand → overhand crush (with a leap) | `LMB` × 3 |
| Charged thrust: deep coil, blade glint at full charge, piercing lunge | hold `LMB`, release |
| Quick thrust | `Shift` + `LMB` |
| Rising counter-slash | attack out of a sprint or a roll |
| Class special | `F` when the Oath meter is at least half full |
| Shield deflect (180 ms window) | tap `RMB` as the blow lands |
| Riposte: a lunging stab through the guard | `LMB` within 0.9 s of a deflect, or on a kneeling foe |
| Braced guard | hold `RMB` |
| Dodge roll with i-frames / backstep | `Space` (moving / standing) |

**Reading the enemy.** Enemies raise their weapon, hold the pose for 0.45 to 0.7 s, and glint just before the strike snaps forward. A **gold** glint means you can deflect it. A **crimson** glint means you can't deflect or block it, so roll. A deflect fills the foe's **posture** (the gold bar). Break it and they drop to one knee with head and arms drooping, open to a critical.

**Vaelen, the Corrupted Warden** has measured three-swing combos, a lunging thrust, a guard-breaking sweep, a **delayed overhead slam** that punishes panic rolls, and a **spinning wide sweep**. Below half health comes **Abyssal Ignition**: his blade burns crimson-violet, he speeds up, the music changes, and he gains a shockwave ground slam that destroys pillars, plus a **lunging abyssal thrust** that cracks the floor behind him.

Shrines (an altar with a planted sword) restore life and flasks, set your return point and bring foes back. Opened gates and shortcuts stay open.

## Controls

| | |
|---|---|
| `W A S D` | Move (`Shift` to sprint). The run cycle is stride-locked: knees fold on the swing leg, hips bob and counter-rotate against the shoulders, and legs swing sideways when you strafe while locked on |
| Mouse, or arrow keys | Camera (click the game to capture the mouse) |
| `LMB` / `J` | Attack (tap, hold, `Shift` +) |
| `RMB` / `K` | Guard / deflect |
| `Space` | Roll / backstep |
| `Q` / middle click | Lock on |
| `E` | Kindle, rest, take, kick, unlock |
| `F` | Class special (half the Oath) |
| `R` | Drink an Oath Flask |
| `Esc` | Pause |
| `?` | Guide: controls, glossary, tour |

### Standard gamepad

In a secure context, press and release a button to let the browser detect the pad. Centre both sticks and release the buttons after reconnecting, resuming or returning to the tab. The first connected pad with the browser's standard mapping uses these controls:

| Input | Action |
|---|---|
| Left stick / right stick | Move / turn the camera. Click the right stick to toggle lock-on |
| `RT` | Tap to strike or chain attacks. Hold to charge and release to lunge |
| `LT` | Hold to guard or tap to deflect. Follow a deflect with `RT` to riposte |
| `LB` | Hold to sprint. `LB` + `RT` at rest makes a quick thrust. Attack from a sprint or roll for a rising counter |
| `B` | Roll while moving or backstep at rest |
| `A` / `X` / `Y` | Interact / drink an Oath Flask / use the class special |
| `Menu` / `View` | Pause or resume / open or close the guide |
| D-pad | Choose a class or menu item, or scroll the guide. `A` starts and confirms, `B` goes back |

The **Citadel Inspector** (top right) slows time to 0.25×, draws every collider and floor patch, warps between wards and mutes audio.

## Design: "Tinctures"

The interface is a heraldic blazon. Every colour is a tincture with **one job**, and every bar also carries that tincture's engraver's hatching, so no state depends on colour alone: Gules (vertical lines) is life, Vert (diagonal) is stamina, Or (dots) is the Oath and anything you can deflect, Azure (horizontal) is the spectral, and Purpure is abyssal corruption. The ward map is a quartered **escutcheon**. It is the title-screen hero (hover any ward to read its blazon), the HUD minimap and the victory record. The first-run guide hangs **swallowtail pennons** from lance-line leaders. Type pairs two Hermann Zapf faces drawn from Roman stone lettering (Palatino for display, Optima for the interface), loaded from system stacks because the brief forbids font files. Full notes: [docs/DESIGN.md](docs/DESIGN.md).

### References and what each became

| Reference | Became |
|---|---|
| Heraldic tinctures and the [rule of tincture](https://en.wikipedia.org/wiki/Rule_of_tincture); [hatching](https://en.wikipedia.org/wiki/Tincture_(heraldry)) | One-meaning colour system; hatched bars; argent-on-sable and sable-on-Or escutcheon charges |
| Hermann Zapf's [Optima](https://en.wikipedia.org/wiki/Optima), drawn from the Santa Croce tomb lettering, and Palatino | The two type roles |
| Thomas Jakobsen, [Advanced Character Physics](https://www.gamedeveloper.com/programming/advanced-character-physics) (Hitman) | The 10×10 Verlet cloak and Vaelen's 8×8 mantle |
| Fagerholt and Lorentzon's diegetic/meta UI framework, as used in [Dead Space's spine bar](https://www.gamedeveloper.com/design/user-interface-design-in-video-games) | The visor that burns with the Oath, flask vials on the belt, the low-health meta veil |
| [Sekiro's posture and deflect loop](https://www.superjumpmagazine.com/the-art-and-science-of-sekiros-combat/) | Posture gauges, a deflect that becomes a riposte, criticals on a knee |
| NN/g on [tutorials lowering task success](https://www.nngroup.com/articles/mobile-tutorials/) and [pull vs. push help](https://www.nngroup.com/articles/onboarding-tutorials/) | An opt-in guide (invite once, Not now, `?` anytime) instead of a forced tutorial |

## Screenshots

| | |
|---|---|
| ![Title](docs/screenshots/title.png) | ![Forehand cleave](docs/screenshots/combat.png) |
| ![Deflect and riposte](docs/screenshots/parry.png) | ![Flooded Crypts](docs/screenshots/crypt.png) |
| ![Armory rune puzzle](docs/screenshots/armory.png) | ![Vaelen, phase two](docs/screenshots/boss.png) |
| ![Guide](docs/screenshots/guide-game.png) | ![Help drawer](docs/screenshots/help.png) |
| ![Oath Fulfilled](docs/screenshots/victory.png) | ![Mobile title](docs/screenshots/mobile-title.png) |

## Run it locally

ES modules need a server (opening `index.html` from disk won't work):

```bash
npm install          # only needed for the tests
npm start            # serves on http://localhost:5173
```

Any static server works, for example `python -m http.server`.

## Tests

```bash
npm test                 # unit: collision, combat rules, moves, puzzles, cloth (node:test)
npx playwright install chromium
npm run test:e2e         # e2e in headless Chromium (SwiftShader WebGL)
npm run screenshots      # refresh docs/screenshots
```

The e2e suite plays the **whole quest through real movement**: an autopilot feeds stick input into the same physics the player uses, so every doorway, ramp, stair flight and the drawbridge must be crossed without snagging. It also covers every attack connecting through blade overlap, the charged thrust, the rising counter, a real timed deflect into a riposte, 45 s of random input spam with no stuck states, the guide (invite → tour across title and game → Esc → never again), the help drawer, the escutcheon hero, pause and inspector, and 375 px overflow.

## Deploy to GitHub Pages

The repository ships `.github/workflows/pages.yml`, which publishes the repo root on every push to `main`. To do it by hand: **Settings → Pages → Build and deployment → Source: GitHub Actions**, then push. The game is plain static files, so any static host works.

## Project layout

```
index.html                 HUD, title, guide, drawer, inspector (import map pins three@0.187.0)
css/styles.css             "Tinctures" tokens and components
js/main.js                 boot, fixed 60 Hz loop, hit-stop, state machine, combat director, inspector, test hooks
js/core/                   pure logic with unit tests: collision, combat, moves, puzzles, verlet
js/world/citadelBuilder.js the four wards, gates, braziers, drawbridge, newel stair, water shader, colliders
js/world/textures.js       procedural canvas textures (ashlar, blued plate, mail, cloak, runes, glass, heraldry)
js/world/weather.js        storm sky, rain, lightning, moon
js/entities/knightPlayer.js the knight rig, four-phase moveset, blade-sweep hits, Verlet cloak
js/entities/enemies.js     sentinels, wraiths, soul bolts, Vaelen, shockwaves, glints
js/camera/combatCamera.js  spring arm, push-in, lock-on framing, FoV punch and lunge widening, shake
js/audio/medievalAudio.js  Web Audio storm, foley, bell-ring deflects and boss choir
docs/                      PLAN, DESIGN, ADRs, screenshots
```

## Known gaps

- No touch controls yet. Use a keyboard and mouse or a standard gamepad.
- No save between sessions. A reload starts a new vigil (and reshuffles the rune order).
- The game is dark-only by design. A light theme would fight a night storm.
- WebGL is required. Without it the page shows a themed fault screen.
- The first load fetches Three.js from esm.sh, so you need to be online once.

## License

[MIT](LICENSE)
