// The moveset, driven through real input edges and holds, against a live sentinel.
// Hits only count when the swept blade segment overlaps the enemy's body.
import { test, expect } from '@playwright/test';
import { openGame, state, advance } from './helpers.js';

async function faceSentinel(page, god = true) {
  await page.evaluate((g) => {
    const k = window.__keep;
    k.start(); k.god(g);
    k.teleport(-6, 0, 25.6, Math.PI);
    k.camera(Math.PI, 0.25);
    k.hold({});
    k.advance(0.3);
    k.press('lockPressed');
    k.advance(0.1);
  }, god);
}
const sentinelHp = async (page) => (await state(page)).enemies[0].hp;
const tap = async (page, edge) => page.evaluate((e) => window.__keep.press(e), edge);

test('light combo chains three different strikes and each one connects', async ({ page }) => {
  await openGame(page);
  await faceSentinel(page);
  const seen = [];
  const hp0 = await sentinelHp(page);
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => { window.__keep.hold({ lmb: true }); window.__keep.press('lmbPressed'); window.__keep.advance(1 / 60); window.__keep.hold({}); window.__keep.press('lmbReleased'); });
    for (let k = 0; k < 40; k++) {
      await advance(page, 1 / 30);
      const a = (await state(page)).action;
      if (a && !seen.includes(a)) seen.push(a);
      if (seen.length > i) break;
    }
  }
  await advance(page, 1.2);
  expect(seen).toEqual(['light1', 'light2', 'light3']);
  expect(await sentinelHp(page)).toBeLessThan(hp0 - 60);
});

test('holding attack charges a thrust; releasing lunges and hits harder', async ({ page }) => {
  await openGame(page);
  await faceSentinel(page);
  const hp0 = await sentinelHp(page);
  await page.evaluate(() => { const k = window.__keep; k.hold({ lmb: true }); k.press('lmbPressed'); k.advance(0.5); });
  let s = await state(page);
  expect(s.knightState).toBe('charge');
  await advance(page, 0.8);
  expect((await state(page)).charge).toBeGreaterThan(0.9);
  await page.evaluate(() => { const k = window.__keep; k.hold({}); k.press('lmbReleased'); k.advance(1.0); });
  s = await state(page);
  expect(hp0 - s.enemies[0].hp).toBeGreaterThanOrEqual(60);
});

test('every attack move connects through blade overlap', async ({ page }) => {
  await openGame(page);
  for (const move of ['light1', 'light2', 'light3', 'thrust', 'rising']) {
    await page.evaluate(() => window.__keep.respawnEnemies());
    await faceSentinel(page);
    const before = await sentinelHp(page);
    await page.evaluate((m) => { window.__keep.act(m, 0.5); window.__keep.advance(1.1); }, move);
    const after = await sentinelHp(page);
    expect(after, `${move} should land`).toBeLessThan(before);
    await page.evaluate(() => window.__keep.advance(1.5));
  }
});

test('sprint then attack becomes the rising counter; roll then attack too', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => { const k = window.__keep; k.start(); k.god(true); k.clearEnemies(); k.teleport(0, 0, 30, Math.PI); k.camera(Math.PI, 0.25); });
  await page.evaluate(() => { const k = window.__keep; k.hold({ keys: ['KeyW', 'ShiftLeft'] }); k.advance(0.8); k.press('lmbPressed'); k.advance(1 / 60); });
  expect((await state(page)).action).toBe('rising');
  await page.evaluate(() => { const k = window.__keep; k.hold({}); k.advance(1.2); k.hold({ keys: ['KeyW'] }); k.press('dodgePressed'); k.advance(0.45); k.press('lmbPressed'); k.advance(1 / 60); k.hold({}); });
  expect((await state(page)).action).toBe('rising');
});

test('a parry opens a riposte window and LMB executes the riposte', async ({ page }) => {
  await openGame(page);
  await faceSentinel(page, false);
  let opened = false;
  for (let i = 0; i < 400 && !opened; i++) {
    const s = await state(page);
    const e = s.enemies[0];
    if (e.state === 'attack' && e.windup !== null && e.windup - e.t < 0.09 && e.windup - e.t > 0) await tap(page, 'rmbPressed');
    await advance(page, 1 / 30);
    opened = (await state(page)).riposteWindow > 0;
  }
  expect(opened).toBe(true);
  await tap(page, 'lmbPressed');
  await advance(page, 1 / 60);
  expect((await state(page)).action).toBe('riposte');
});

test('spamming attacks, dodges, parries and heals never leaves the knight stuck', async ({ page }) => {
  const errors = await openGame(page);
  await faceSentinel(page);
  const result = await page.evaluate(() => {
    const k = window.__keep;
    const edges = ['lmbPressed', 'lmbReleased', 'rmbPressed', 'dodgePressed', 'healPressed', 'lockPressed', 'interactPressed'];
    const keys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft'];
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    let longest = 0, since = 0, bad = null;
    for (let i = 0; i < 60 * 45; i++) {
      if (rnd() < 0.25) k.press(edges[Math.floor(rnd() * edges.length)]);
      if (rnd() < 0.05) k.hold({ lmb: rnd() < 0.4, rmb: rnd() < 0.3, keys: keys.filter(() => rnd() < 0.35) });
      k.advance(1 / 60);
      const s = k.state();
      if (!s.pos.every(Number.isFinite)) { bad = 'non-finite position'; break; }
      since = s.knightState === 'move' ? 0 : since + 1 / 60;
      longest = Math.max(longest, since);
      if (s.hp <= 0) break;
      if (i === 600) k.teleport(-10, 0, 32.5, Math.PI * 0.8);
    }
    k.hold({});
    k.advance(3);
    return { longest, bad, final: k.state().knightState };
  });
  expect(result.bad).toBeNull();
  expect(result.final).toBe('move');
  expect(result.longest).toBeLessThan(4);
  expect(errors).toEqual([]);
});
