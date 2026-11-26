// Shared helpers for the e2e suites.
export const GAME_URL = '/?lowfx=1&seed=5';

/** Open the game with the guide already marked as seen (for every suite except the guide's own). */
export async function openGame(page, { guideSeen = true, url = GAME_URL } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  if (guideSeen) await page.addInitScript(() => { try { localStorage.setItem('keep.guide.seen', '1'); } catch { /* */ } });
  await page.goto(url);
  await page.waitForFunction(() => !!window.__keep, null, { timeout: 90_000 });
  return errors;
}

export const state = (page) => page.evaluate(() => window.__keep.state());
export const advance = (page, s) => page.evaluate((x) => window.__keep.advance(x), s);
export const walk = (page, points, max = 40) => page.evaluate(([p, m]) => window.__keep.walk(p, m), [points, max]);

/** Press the interact key through the real input path, then let the kindle animation play. */
export async function interact(page, seconds = 1.0) {
  await page.evaluate(() => window.__keep.press('interactPressed'));
  await advance(page, seconds);
}
