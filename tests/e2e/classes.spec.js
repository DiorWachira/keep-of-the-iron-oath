// The three oaths: choosing one, and each class's moveset and special in play.
import { test, expect } from '@playwright/test';
import { openGame, state, advance } from './helpers.js';

const setup = (page, cls) => page.evaluate((c) => {
  const k = window.__keep;
  k.start(c); k.god(true); k.respawnEnemies();
  k.teleport(-6, 0, 25.6, Math.PI); k.camera(Math.PI, 0.25); k.hold({}); k.advance(0.3);
  k.press('lockPressed'); k.advance(0.1);
}, cls);

test('choose an oath on the select screen with the keyboard, then swear it', async ({ page }) => {
  await openGame(page);
  await page.locator('#start-btn').click();
  await expect(page.locator('#select')).toBeVisible();
  await expect(page.locator('.oath-card')).toHaveCount(3);
  await expect(page.locator('.oath-card[aria-checked="true"]')).toHaveCount(1);
  // Walk to the Vanguard and swear.
  for (let i = 0; i < 3 && (await state(page)).cls !== 'vanguard'; i++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('.oath-card[data-class="vanguard"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#special .special__name')).toHaveText('Earthsplitter');
  await page.keyboard.press('Enter');
  await expect(page.locator('#hud')).toBeVisible();
  const s = await state(page);
  expect(s.mode).toBe('playing');
  expect(s.cls).toBe('vanguard');
  expect(s.hpMax).toBe(140);
  // The choice persists.
  await page.reload();
  await page.waitForFunction(() => !!window.__keep);
  expect((await state(page)).cls).toBe('vanguard');
});

for (const cls of ['knight', 'vanguard', 'duelist']) {
  test(`${cls}: the light chain connects and chains into new strikes`, async ({ page }) => {
    await openGame(page);
    await setup(page, cls);
    const hp0 = (await state(page)).enemies[0].hp;
    const seen = [];
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => { const k = window.__keep; k.hold({ lmb: true }); k.press('lmbPressed'); k.advance(1 / 60); k.hold({}); k.press('lmbReleased'); });
      for (let k = 0; k < 40; k++) {
        await advance(page, 1 / 30);
        const a = (await state(page)).action;
        if (a && !seen.includes(a)) seen.push(a);
        if (seen.length > i) break;
      }
    }
    await advance(page, 1.2);
    expect(seen).toEqual(['light1', 'light2', 'light3']);
    expect((await state(page)).enemies[0].hp).toBeLessThan(hp0);
  });
}

test('knight special: Oath Flame-Strike spends half the Oath and lands hard', async ({ page }) => {
  await openGame(page);
  await setup(page, 'knight');
  await page.evaluate(() => { window.__keep._game.knight.oath.value = 100; });
  const hp0 = (await state(page)).enemies[0].hp;
  await page.evaluate(() => { const k = window.__keep; k.press('specialPressed'); k.advance(1 / 60); });
  let s = await state(page);
  expect(s.action).toBe('special');
  expect(s.oath).toBe(50);
  await advance(page, 1.0);
  s = await state(page);
  expect(hp0 - s.enemies[0].hp).toBeGreaterThanOrEqual(80);
});

test('special needs half an Oath', async ({ page }) => {
  await openGame(page);
  await setup(page, 'knight');
  await page.evaluate(() => { window.__keep._game.knight.oath.value = 30; window.__keep.press('specialPressed'); window.__keep.advance(1 / 60); });
  expect((await state(page)).action).toBeNull();
});

test('vanguard special: Earthsplitter strikes every foe in range', async ({ page }) => {
  await openGame(page);
  await setup(page, 'vanguard');
  // Gather two sentinels near the hammer.
  await page.evaluate(() => {
    const g = window.__keep._game;
    g.enemies[1].pos.set(-4.4, 0, 23.6);
    g.knight.oath.value = 100;
  });
  const before = (await state(page)).enemies.slice(0, 2).map((e) => e.hp);
  await page.evaluate(() => { const k = window.__keep; k.press('specialPressed'); k.advance(1.6); });
  const after = (await state(page)).enemies.slice(0, 2).map((e) => e.hp);
  expect(after[0]).toBeLessThan(before[0]);
  expect(after[1]).toBeLessThan(before[1]);
});

test('vanguard hyper-armour: an armoured swing is not interrupted by a hit', async ({ page }) => {
  await openGame(page);
  await setup(page, 'vanguard');
  await page.evaluate(() => { window.__keep.god(false); window.__keep.act('light1'); window.__keep.advance(0.1); });
  const res = await page.evaluate(() => {
    const g = window.__keep._game;
    g.strikePlayer(g.enemies[0], { damage: 20, guardCost: 10, parryable: true });
    return { state: g.knight.state, hp: g.knight.hp.value };
  });
  expect(res.state).toBe('action');
  expect(res.hp).toBe(125);
});

test('duelist special: Ember Step dashes through the foe untouchable and cuts it', async ({ page }) => {
  await openGame(page);
  await setup(page, 'duelist');
  await page.evaluate(() => { const g = window.__keep._game; g.knight.oath.value = 100; g.lockTarget = null; });
  const s0 = await state(page);
  await page.evaluate(() => { const k = window.__keep; k.press('specialPressed'); k.advance(0.2); });
  const mid = await page.evaluate(() => window.__keep._game.knight.iframes);
  expect(mid).toBe(true);
  await advance(page, 0.6);
  const s1 = await state(page);
  expect(s1.enemies[0].hp).toBeLessThan(s0.enemies[0].hp);
  // Passed through: now on the far side of the sentinel (smaller z than it).
  expect(s1.pos[2]).toBeLessThan(s1.enemies[0].pos[2]);
});

test('duelist: four-cut chain and the widest deflect window', async ({ page }) => {
  await openGame(page);
  await setup(page, 'duelist');
  const seen = [];
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => { const k = window.__keep; k.hold({ lmb: true }); k.press('lmbPressed'); k.advance(1 / 60); k.hold({}); k.press('lmbReleased'); });
    for (let k = 0; k < 40; k++) {
      await advance(page, 1 / 30);
      const a = (await state(page)).action;
      if (a && !seen.includes(a)) seen.push(a);
      if (seen.length > i) break;
    }
  }
  expect(seen).toEqual(['light1', 'light2', 'light3', 'light4']);
  const parried = await page.evaluate(() => {
    const g = window.__keep._game;
    window.__keep.god(false);
    g.knight.setState('move'); g.knight.action = null;
    g.knight.sinceParry = 0.21;
    return g.strikePlayer(g.enemies[0], { damage: 20, guardCost: 10, parryable: true });
  });
  expect(parried).toBe('parried');
});

test('running: the gait cycle advances with distance and steps alternate', async ({ page }) => {
  await openGame(page);
  const r = await page.evaluate(() => {
    const k = window.__keep; const g = k._game;
    k.start('knight'); k.god(true); k.clearEnemies(); k.teleport(0, 0, 34, Math.PI); k.camera(Math.PI, 0.25);
    k.hold({ keys: ['KeyW'] });
    const p0 = g.knight.walkPhase, z0 = g.knight.pos.z;
    let maxAmp = 0, minHip = 9, maxHip = -9;
    for (let i = 0; i < 90; i++) {
      k.advance(1 / 60);
      maxAmp = Math.max(maxAmp, g.knight.locoAmp);
      minHip = Math.min(minHip, g.knight.hips.position.y); maxHip = Math.max(maxHip, g.knight.hips.position.y);
    }
    k.hold({});
    return { dPhase: g.knight.walkPhase - p0, dz: z0 - g.knight.pos.z, maxAmp, bob: maxHip - minHip };
  });
  expect(r.dz).toBeGreaterThan(5);
  expect(r.dPhase / r.dz).toBeGreaterThan(1.5);   // about π per stride of ~1.3 m
  expect(r.dPhase / r.dz).toBeLessThan(4);
  expect(r.maxAmp).toBeGreaterThan(0.8);
  expect(r.bob).toBeGreaterThan(0.02);            // hips rise and fall
});
