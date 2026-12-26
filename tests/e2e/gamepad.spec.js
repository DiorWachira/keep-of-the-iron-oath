import { test, expect } from '@playwright/test';
import { openGame, state } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const pad = {
      connected: true, index: 1, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    navigator.getGamepads = () => [null, pad.connected ? pad : null];
    window.setPad = (buttons = [], axes = [0, 0, 0, 0]) => {
      pad.axes = axes;
      pad.connected = buttons !== null;
      pad.buttons.forEach((b, i) => { b.pressed = !!buttons?.includes(i); b.value = Number(b.pressed); });
    };
  });
  await openGame(page);
});

test('choose an oath, move, look and charge together, then lose and recover the pad', async ({ page }) => {
  await page.evaluate(() => { window.__keep._game.pollGamepad(); window.setPad([0]); });
  await expect(page.locator('#select')).toBeVisible();
  const result = await page.evaluate(() => {
    const k = window.__keep, g = k._game;
    const poll = (buttons) => { window.setPad(buttons); g.pollGamepad(); };
    poll(); poll([15]); poll(); poll([0]); poll();
    k.clearEnemies(); k.teleport(0, 0, 34, Math.PI); k.camera(Math.PI, 0.25);
    window.setPad([7], [0, -1, 0.8, -0.4]);
    g.frame(g.last + 80);
    k.advance(0.4);
    const moving = k.state(), { yaw, pitch } = g.camCtl;
    poll(null); k.advance(0.2);
    poll([7]); k.advance(0.5);
    poll(); k.advance(1 / 60);
    const recovered = k.state();
    poll([7]); k.advance(0.4);
    window.dispatchEvent(new Event('blur'));
    poll([7]); k.advance(0.3);
    window.dispatchEvent(new Event('focus'));
    poll([7]); k.advance(0.3);
    poll(); k.advance(1 / 60);
    const refocused = k.state();
    poll([7]); k.advance(1 / 60); poll(); k.advance(1 / 60);
    return { moving, yaw, pitch, recovered, refocused, action: k.state().action };
  });
  expect(result.moving).toMatchObject({ mode: 'playing', cls: 'vanguard', knightState: 'charge' });
  expect(result.moving.pos[2]).toBeLessThan(33);
  expect(result.yaw).toBeLessThan(Math.PI);
  expect(result.pitch).toBeLessThan(0.25);
  expect(result.recovered).toMatchObject({ knightState: 'move', action: null, charge: 0 });
  expect(result.refocused).toMatchObject({ knightState: 'move', action: null, charge: 0 });
  expect(result.action).toBe('light1');
  await page.evaluate(() => window.setPad([9]));
  await expect(page.locator('#pause')).toBeVisible();
  expect((await state(page)).paused).toBe(true);
  await page.evaluate(() => { window.setPad(); window.__keep._game.pollGamepad(); window.setPad([9]); });
  await expect(page.locator('#pause')).toBeHidden();
  await expect.poll(async () => (await state(page)).paused).toBe(false);
});

test('right stick click locks on, LT deflects the sentinel and RT lands a riposte', async ({ page }) => {
  const result = await page.evaluate(() => {
    const k = window.__keep, g = k._game;
    const tick = (buttons) => { window.setPad(buttons); g.pollGamepad(); k.advance(1 / 60); };
    k.start('knight'); k.teleport(-6, 0, 25.6, Math.PI); k.camera(Math.PI, 0.25);
    tick(); tick([11]);
    const locked = g.lockTarget === g.enemies[0], hp = k.state().enemies[0].hp;
    for (let i = 0; i < 300; i++) {
      const e = k.state().enemies[0];
      if (e.state === 'attack' && e.windup - e.t < 0.09 && e.windup > e.t) break;
      tick();
    }
    // Release RT on the same tick as the deflect. Only the parry should start.
    tick([7]); tick([6]); tick(); k.advance(0.12);
    const parry = k.state();
    tick([7]); tick();
    const action = k.state().action;
    k.advance(0.7);
    return { locked, parry, action, damage: hp - k.state().enemies[0].hp };
  });
  expect(result.locked).toBe(true);
  expect(result.parry.action).toBe('parry');
  expect(result.parry.riposteWindow).toBeGreaterThan(0);
  expect(result.parry.hp).toBe(100);
  expect(result.action).toBe('riposte');
  expect(result.damage).toBeGreaterThan(0);
});
