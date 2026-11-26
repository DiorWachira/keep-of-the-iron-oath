// The whole quest, driven through real movement (an autopilot feeding WASD-style
// input into the same physics the player uses). Every walk must arrive without
// getting stuck: that is the doorway/stair "zero snagging" check.
import { test, expect } from '@playwright/test';
import { openGame, state, advance, walk, interact } from './helpers.js';

test('beacons open the portcullis; crypt key, drawbridge, Warden\'s Gate, runes, stair, Vaelen, victory', async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__keep.start(); window.__keep.god(true); window.__keep.clearEnemies(); });
  await advance(page, 0.5);
  let s = await state(page);
  expect(s.mode).toBe('playing');
  expect(s.zone).toBe('battlements');

  // --- Zone 1: twin beacons -------------------------------------------------
  let r = await walk(page, [[-15.75, 30], [-15.75, 27.5], [-15.75, 21.6], [-16.4, 19.2], [-16.8, 18.3]]);
  expect(r, 'climb the west watchtower ramp ' + JSON.stringify(r)).toMatchObject({ reached: true });
  s = await state(page);
  expect(s.pos[1]).toBeCloseTo(4, 1);
  expect(s.prompt).toContain('West Oath Beacon');
  await interact(page);
  s = await state(page);
  expect(s.flags.westBeacon).toBe(true);
  expect(s.portcullisLift).toBe(0);

  r = await walk(page, [[-15.75, 21.6], [-15.75, 29], [15.75, 29], [15.75, 21.6], [16.4, 19.2], [16.8, 18.3]]);
  expect(r, 'down, across, up the east watchtower ' + JSON.stringify(r)).toMatchObject({ reached: true });
  await interact(page);
  s = await state(page);
  expect(s.flags.eastBeacon).toBe(true);
  expect(s.flags.portcullis).toBe(true);
  await advance(page, 4.5);
  s = await state(page);
  expect(s.portcullisOpen).toBe(true);
  expect(s.portcullisLift).toBeGreaterThan(4.5);

  // --- Through the portcullis into the gatehouse ------------------------------
  r = await walk(page, [[15.75, 28.5], [12.5, 29.5], [0, 14], [0, 6], [0, 2]]);
  expect(r, 'through the raised portcullis ' + JSON.stringify(r)).toMatchObject({ reached: true });

  // Warden's Gate is locked without the key.
  r = await walk(page, [[10.2, -4]]);
  expect(r).toMatchObject({ reached: true });
  expect((await state(page)).prompt).toContain("Try the Warden's Gate");

  // --- Zone 2: the Flooded Crypts -------------------------------------------
  r = await walk(page, [[0, -4], [-12, -4], [-25, -4], [-30, -4], [-35, -3], [-46.5, -3], [-46.5, 15.8]], 60);
  expect(r, 'down the corridor and through the crypt nave ' + JSON.stringify(r)).toMatchObject({ reached: true });
  s = await state(page);
  expect(s.zone).toBe('crypt');
  expect(s.pos[1]).toBeCloseTo(-6, 1);
  expect(s.prompt).toContain("Warden's Gate Key");
  await interact(page, 0.3);
  expect((await state(page)).flags.key).toBe(true);

  r = await walk(page, [[-42, 18.5], [-33, 18.5], [-33, 22.5], [-33, 33.5], [-33, 37], [-30.4, 37]], 50);
  expect(r, 'up the exit stair to the landing ' + JSON.stringify(r)).toMatchObject({ reached: true });
  expect((await state(page)).prompt).toContain('Kick down the drawbridge');
  await interact(page, 2.5);
  expect((await state(page)).flags.bridge).toBe(true);
  r = await walk(page, [[-27, 37], [-22, 37], [-12, 32]]);
  expect(r, 'across the lowered drawbridge ' + JSON.stringify(r)).toMatchObject({ reached: true });
  expect((await state(page)).zone).toBe('battlements');

  // --- Zone 3: Warden's Gate and the Armory -----------------------------------
  r = await walk(page, [[-4, 28], [0, 14], [0, 2], [10.2, -4]], 50);
  expect(r).toMatchObject({ reached: true });
  expect((await state(page)).prompt).toContain("Unlock the Warden's Gate");
  await interact(page, 2.5);
  expect((await state(page)).flags.wardenGate).toBe(true);
  r = await walk(page, [[14, -4], [16, -4], [15.5, -6], [15.5, -13]]);
  expect(r, 'through the Warden\'s Gate').toMatchObject({ reached: true });
  expect((await state(page)).zone).toBe('armory');

  // Rune lock: a wrong first rune resets, then the carved order solves it.
  const order = (await state(page)).runeOrder;
  // Which rune sits on which brazier is part of the seeded world: read it from each prompt.
  const runeAt = {};
  for (const x of [19, 26.5, 34]) {
    await walk(page, [[x, -15.4]]);
    const p = (await state(page)).prompt || '';
    const m = /rune of the (\w+)/i.exec(p);
    runeAt[m[1].toLowerCase()] = x;
  }
  expect(Object.keys(runeAt).sort()).toEqual(['crown', 'moon', 'tower']);
  await walk(page, [[runeAt[order[1]], -15.4]]);
  await interact(page);
  await advance(page, 1);
  s = await state(page);
  expect(s.flags.runes).toBe(false);
  for (const rune of order) {
    r = await walk(page, [[runeAt[rune], -15.4]]);
    expect(r).toMatchObject({ reached: true });
    await interact(page);
  }
  s = await state(page);
  expect(s.flags.runes).toBe(true);
  await advance(page, 3);

  // --- The square newel stair to y = 6 ----------------------------------------
  r = await walk(page, [[36.75, -20], [36.75, -24.5], [36.75, -26.4], [36.75, -29], [36.75, -31.75], [34, -31.75], [31.25, -31.75], [31.25, -29], [31.25, -26.25], [34, -26.25], [36.75, -26.25], [39.5, -26.25], [41.5, -26.25]], 60);
  expect(r, 'up the spiral stair without snagging ' + JSON.stringify(r)).toMatchObject({ reached: true });
  s = await state(page);
  expect(s.pos[1]).toBeCloseTo(6, 1);

  // --- Zone 4: the High Sanctum ----------------------------------------------
  r = await walk(page, [[41.6, -28.9], [45.4, -28.9], [45.9, -26.25], [50, -26.25], [55, -31]], 40);
  expect(r, 'across the terrace into the sanctum ' + JSON.stringify(r)).toMatchObject({ reached: true });
  s = await state(page);
  expect(s.zone).toBe('sanctum');
  expect(s.flags.bossAwake).toBe(true);
  await expect(page.locator('#boss')).toBeVisible();

  await page.evaluate(() => window.__keep.damageBoss(800));
  await advance(page, 3);
  s = await state(page);
  expect(s.boss.phase).toBe(2);
  await page.evaluate(() => window.__keep.damageBoss(2000));
  await advance(page, 5);
  s = await state(page);
  expect(s.boss.dead).toBe(true);
  expect(s.flags.bossDefeated).toBe(true);

  await expect(page.locator('#victory')).toBeVisible();
  await expect(page.locator('#victory-title')).toHaveText('Oath Fulfilled');
  await expect(page.locator('#stat-time')).toHaveText(/\d+:\d\d/);
  await expect(page.locator('#stat-parries')).toHaveText(/\d+/);
  await expect(page.locator('#stat-deaths')).toHaveText('0');

  await page.locator('#again-btn').click();
  s = await state(page);
  expect(s.mode).toBe('playing');
  expect(s.flags.portcullis).toBe(false);
  expect(errors, 'no page errors').toEqual([]);
});

test('timed parry deflects a sentinel blow and fills the oath', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => { window.__keep.start(); window.__keep.teleport(-6, 0, 27, Math.PI); });
  // Hold guard and tap parry repeatedly while the sentinel attacks; at least one blow must be parried.
  let parried = false;
  for (let i = 0; i < 400 && !parried; i++) {
    const s = await state(page);
    const sen = s.enemies[0];
    // Tap just before the blow lands: inside the 180 ms window.
    if (sen.state === 'attack' && sen.windup !== null && sen.windup - sen.t < 0.09 && sen.windup - sen.t > 0) {
      await page.evaluate(() => window.__keep.press('rmbPressed'));
    }
    await advance(page, 1 / 30);
    parried = (await state(page)).stats.parries > 0;
    if ((await state(page)).hp < 40) await page.evaluate(() => window.__keep.teleport(-6, 0, 27, Math.PI));
  }
  const s = await state(page);
  expect(s.stats.parries).toBeGreaterThan(0);
  expect(s.oath).toBeGreaterThan(0);
});
