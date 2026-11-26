# ADR 0001: Zero-build ES modules with an import map

**Status:** accepted

## Context
The game must deploy to GitHub Pages as static files and load nothing but code: no models, images, audio or fonts.

## Decision
Plain ES modules, no bundler. `index.html` declares an import map that maps `three` to `https://esm.sh/three@0.187.0`, pinned. All textures are drawn on canvases, all sound is synthesised with Web Audio, and fonts come from system stacks.

## Consequences
- Deploys by copying the folder; no build step can break.
- The game needs network access to esm.sh on first load (the browser cache covers later loads).
- Logic that must be unit-tested in Node lives in `js/core/` and does not import Three.js.

## Alternatives considered
Vite with a bundled Three.js (faster first load, adds a build step), vendoring `three.module.js` (works offline but is a 1 MB file the brief rules out as an "external asset").
