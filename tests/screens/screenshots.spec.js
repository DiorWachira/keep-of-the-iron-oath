// Captures the README screenshots into docs/screenshots/. Run with `npm run screenshots`.
import { test, expect } from '@playwright/test';

const OUT = 'docs/screenshots';
const URL = '/?seed=5';

async function boot(page, guideSeen = true) {
  if (guideSeen) await page.addInitScript(() => { try { localStorage.setItem('keep.guide.seen', '1'); } catch { /* */ } });
  await page.goto(URL);
  await page.waitForFunction(() => !!window.__keep, null, { timeout: 90_000 });
  await page.waitForTimeout(1200);
}
const js = (page, f, arg) => page.evaluate(f, arg);
const settle = (page, ms = 900) => page.waitForTimeout(ms);

test('title', async ({ page }) => {
  await boot(page);
  await page.locator('#title-shield .ward[data-ward="battlements"]').hover();
  await settle(page, 1500);
  await page.screenshot({ path: `${OUT}/title.png` });
});

test('class select', async ({ page }) => {
  await boot(page);
  await page.locator('#start-btn').click();
  await settle(page, 1800);
  await page.screenshot({ path: `${OUT}/select.png` });
});

for (const cls of ['vanguard', 'duelist']) {
  test(`${cls} portrait`, async ({ page }) => {
    await boot(page);
    await js(page, (c) => { const k = window.__keep; k.start(c); k.god(true); k.clearEnemies(); k.teleport(2, 0, 30, Math.PI); k.advance(0.5); document.getElementById('hud').style.visibility = 'hidden'; k.camera(0.35, 0.12, 2.6); k.pose('light1', 0); }, cls);
    await settle(page, 1200);
    await page.screenshot({ path: `${OUT}/${cls}.png` });
  });
}

test('knight portrait', async ({ page }) => {
  await boot(page);
  await js(page, () => { const k = window.__keep; k.start(); k.god(true); k.clearEnemies(); k.teleport(2, 0, 30, Math.PI); k.advance(0.5); document.getElementById('hud').style.visibility = 'hidden'; k.camera(0.35, 0.12, 2.4); k.pose('guard'); });
  await settle(page, 1200);
  await page.screenshot({ path: `${OUT}/knight.png` });
});

test('battlements combat: forehand cleave ribbon', async ({ page }) => {
  await boot(page);
  await js(page, () => { const k = window.__keep; k.start(); k.god(true); k.teleport(-6, 0, 26.2, Math.PI); k.advance(0.4); k.press('lockPressed'); k.advance(0.3); k.act('light1'); k.advance(0.33); });
  await settle(page, 150);
  await page.screenshot({ path: `${OUT}/combat.png` });
});

test('charged thrust', async ({ page }) => {
  await boot(page);
  await js(page, () => { const k = window.__keep; k.start(); k.god(true); k.teleport(-6, 0, 26.6, Math.PI); k.advance(0.4); k.press('lockPressed'); k.advance(0.2); k.camera(Math.PI + 1.1, 0.2); k.act('thrust', 1); k.advance(0.24); });
  await settle(page, 150);
  await page.screenshot({ path: `${OUT}/thrust.png` });
});

test('parry sparks', async ({ page }) => {
  await boot(page);
  await js(page, () => { const k = window.__keep; k.start(); k.teleport(-6, 0, 26.2, Math.PI); k.advance(0.6); k.press('lockPressed'); k.advance(0.2); });
  for (let i = 0; i < 400; i++) {
    const s = await js(page, () => window.__keep.state());
    const e = s.enemies[0];
    if (s.stats.parries > 0) break;
    if (e.state === 'attack' && e.windup !== null && e.windup - e.t < 0.09 && e.windup - e.t > 0) await js(page, () => window.__keep.press('rmbPressed'));
    await js(page, () => window.__keep.advance(1 / 30));
  }
  await js(page, () => window.__keep.advance(0.05));
  await page.screenshot({ path: `${OUT}/parry.png` });
});

test('flooded crypts', async ({ page }) => {
  await boot(page);
  await js(page, () => { const k = window.__keep; k.start(); k.god(true); k.teleport(-35, -6, -6.5, -Math.PI / 2 - 0.5); k.advance(2.0); k.camera(-Math.PI / 2 - 0.35, 0.22); k.advance(0.2); });
  await settle(page, 1500);
  await page.screenshot({ path: `${OUT}/crypt.png` });
});

test('armory rune puzzle', async ({ page }) => {
  await boot(page);
  await js(page, () => { const k = window.__keep; k.start(); k.god(true); k.clearEnemies(); k.teleport(26.5, 0, 5, Math.PI); k.advance(0.6); k.camera(Math.PI, 0.2); k.advance(0.1); });
  await settle(page, 1500);
  await page.screenshot({ path: `${OUT}/armory.png` });
});

test('vaelen phase two', async ({ page }) => {
  await boot(page);
  await js(page, () => { const k = window.__keep; k.start(); k.god(true); k.warp('sanctum'); k.advance(0.2); k.walk([[45.4, -28.9], [45.9, -26.25], [50, -26.25], [53, -29]], 20); k.advance(3); k.damageBoss(760); k.advance(3.2); k.press('lockPressed'); k.advance(1.2); });
  await settle(page, 1200);
  await page.screenshot({ path: `${OUT}/boss.png` });
});

test('guide pennon', async ({ page }) => {
  await boot(page, false);
  await expect(page.locator('#guide-invite')).toBeVisible({ timeout: 10_000 });
  await page.screenshot({ path: `${OUT}/guide-invite.png` });
  await page.locator('[data-invite="start"]').click();
  await settle(page, 600);
  await page.screenshot({ path: `${OUT}/guide-title.png` });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#coach-title')).toHaveText('Life');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#coach-title')).toHaveText('The Oath');
  await settle(page, 600);
  await page.screenshot({ path: `${OUT}/guide-game.png` });
});

test('help drawer', async ({ page }) => {
  await boot(page);
  await page.locator('#start-btn').click();
  await page.locator('#swear-btn').click();
  await settle(page, 800);
  await page.keyboard.press('Shift+Slash');
  await settle(page, 500);
  await page.screenshot({ path: `${OUT}/help.png` });
});

test('victory', async ({ page }) => {
  await boot(page);
  await js(page, () => { const k = window.__keep; k.start(); k.god(true); k.warp('sanctum'); k.advance(0.2); k.walk([[45.4, -28.9], [45.9, -26.25], [50, -26.25], [53, -29]], 20); k.damageBoss(3000); k.advance(5); });
  await expect(page.locator('#victory')).toBeVisible();
  await settle(page, 1500);
  await page.screenshot({ path: `${OUT}/victory.png` });
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('title at 390 px', async ({ page }) => {
    await boot(page);
    await page.screenshot({ path: `${OUT}/mobile-title.png` });
  });
});
