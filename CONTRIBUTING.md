# Contributing

1. `npm install`, then `npm start` and open http://localhost:5173.
2. Keep the zero-asset rule: textures, meshes and sounds are generated in code.
3. Pure logic goes in `js/core/` with a `node:test` unit test. Gameplay flows get a Playwright test in `tests/e2e/`; the `window.__keep` hooks drive the game deterministically.
4. Run `npm test` and `npm run test:e2e` before opening a pull request.
5. Colour follows the tincture rules in `docs/DESIGN.md`: one meaning per colour, with hatching as a second cue.
