# Design: "Tinctures"

## Concept
The knight is sworn to an order, and an order speaks in heraldry. The interface is a **blazon**: every colour is a heraldic tincture with exactly one job, and every bar also carries that tincture's engraver's hatching (the Petra Sancta system, 1638), so state never depends on colour alone.

| Tincture | Hex | One meaning | Hatching (redundant cue) |
|---|---|---|---|
| Sable | `#0d0c10` | Ground, night, the unknown | Cross-hatch (backgrounds) |
| Argent | `#dcd8cf` | Text, steel, neutral information | Plain |
| Gules | `#b8323a` | Life: health, flasks, damage taken, and the crimson glint of a blow that will take life whatever you do (no deflect, no block) | Vertical lines |
| Vert | `#4f9a66` | Stamina | Diagonal, dexter |
| Or | `#d8a640` | The Oath: parry, posture, oath meter, the attack-glint that says "parry now", fulfilled wards | Dots |
| Azure | `#5a86c8` | The spectral: wraiths, soul bolts | Horizontal lines |
| Purpure | `#8c4bb5` | Abyssal corruption: Vaelen's second phase, ground cracks, the fog gate | Diagonal, sinister |

## Type
Two faces by Hermann Zapf, both drawn from Roman stone lettering, used from system stacks because the brief forbids font files:
- **Display:** Palatino (`"Palatino Linotype", Palatino, "Book Antiqua", "URW Palladio L", P052, serif`), small caps, tracked wide, for names, titles and banners.
- **Interface:** Optima's flared-stroke humanist (`Optima, Candara, "Noto Sans", "Segoe UI", sans-serif`) for prompts, numbers (tabular) and help text.
No monospace: serif plus mono is a retired signature in the design ledger.

## Signature components
1. **The Escutcheon of the Four Wards.** A quartered shield is the map and the progress record: tower (Battlements), barry-wavy (Crypts), crossed swords (Armory), lantern (Sanctum). Quarters start hatched sable, the current ward is outlined argent, and a cleared ward is emblazoned Or. It is the title-screen hero (hover for blazon and status, click to begin), the HUD minimap and the victory record.
2. **Tincture fesses.** Health, stamina and oath are horizontal "fess" bars in forged-iron frames with notched ends and hatching inside the fill.
3. **Pennon coach marks.** The guide's bubbles are swallowtail pennons hung from a lance-line leader with a lozenge tip.
4. **The lozenge reticle.** The lock-on marker is a heraldic lozenge that closes in on the target.

## In-world (diegetic) cues
- The visor slit burns brighter as the oath meter fills.
- Remaining Oath Flasks hang as vials on the knight's belt.
- Enemy glints are Or (deflect it) or crimson Gules (roll through it).

## Motion
Four-phase strikes (anticipation 30%, strike 15%, impact, follow-through 55%) with a kinetic-chain lag from hips to sword arm. Hit-stop 55 ms on light hits, 85 ms on heavies and ripostes, 80 ms on a deflect with a golden ring; directional sparks and camera kicks follow the blade; FoV widens with lunge speed. HUD motion is under 250 ms and stops under `prefers-reduced-motion` (shake and flashes are also reduced).

## Light and dark
The game is dark-only by design: it is a night storm, and a light theme would fight the world. UI sets `color-scheme: dark`.
