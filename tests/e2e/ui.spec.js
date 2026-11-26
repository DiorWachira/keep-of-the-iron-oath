import { test, expect } from '@playwright/test';
import { openGame, state } from './helpers.js';

test('guide: invite → tour across title and game → Esc → never shown again', async ({ page }) => {
  await openGame(page, { guideSeen: false });
  const invite = page.locator('#guide-invite');
  await expect(invite).toBeVisible({ timeout: 10_000 });
  await page.locator('[data-invite="start"]').click();
  const card = page.locator('.coach__card');
  await expect(card).toBeVisible();
  await expect(page.locator('#coach-count')).toHaveText('1 / 12');
  await expect(page.locator('#coach-title')).toHaveText('The Four Wards');
  await expect(page.locator('[data-coach="next"]')).toBeFocused();
  await page.locator('[data-coach="next"]').click();
  await expect(page.locator('#coach-count')).toHaveText('2 / 12');
  await page.keyboard.press('ArrowRight');
  // Step 3 lives in the game: the tour started it and pinned the Life bar.
  await expect(page.locator('#coach-count')).toHaveText('3 / 12');
  await expect(page.locator('#coach-title')).toHaveText('Life');
  await expect(page.locator('#hud')).toBeVisible();
  expect((await state(page)).paused).toBe(true);
  // The title-screen steps are behind us now, so Back is withheld on the first in-game step.
  await expect(page.locator('[data-coach="back"]')).toBeHidden();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#coach-count')).toHaveText('3 / 12');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#coach-title')).toHaveText('Stamina');
  await expect(page.locator('#coach-live')).toContainText('Step 4 of 12');
  await page.keyboard.press('Escape');
  await expect(page.locator('#coach')).toBeHidden();
  expect((await state(page)).paused).toBe(false);
  expect((await state(page)).mode).toBe('playing');
  await page.reload();
  await page.waitForFunction(() => !!window.__keep);
  await page.waitForTimeout(1500);
  await expect(page.locator('#guide-invite')).toBeHidden();
});

test('guide: "Not now" dismisses the invitation for good', async ({ page }) => {
  await openGame(page, { guideSeen: false });
  await expect(page.locator('#guide-invite')).toBeVisible({ timeout: 10_000 });
  await page.locator('[data-invite="later"]').click();
  await expect(page.locator('#guide-invite')).toBeHidden();
  await page.reload();
  await page.waitForFunction(() => !!window.__keep);
  await page.waitForTimeout(1500);
  await expect(page.locator('#guide-invite')).toBeHidden();
});

test('help drawer opens with ? from the title and the game, and pauses play', async ({ page }) => {
  await openGame(page);
  await page.keyboard.press('Shift+Slash');
  const help = page.locator('#help');
  await expect(help).toBeVisible();
  await expect(help.getByRole('heading', { name: 'Controls' })).toBeVisible();
  await expect(help.getByRole('heading', { name: 'Glossary' })).toBeVisible();
  await expect(help.getByRole('heading', { name: 'How the Keep opens' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
  await page.locator('#start-btn').click();
  await page.locator('#swear-btn').click();
  await page.keyboard.press('Shift+Slash');
  await expect(help).toBeVisible();
  expect((await state(page)).paused).toBe(true);
  await page.locator('[data-help="close"]').click();
  await expect(help).toBeHidden();
  await expect.poll(async () => (await state(page)).pauseReasons).toEqual([]);
  // "Tour this screen" in the game only tours in-game steps.
  await page.locator('#help-key').click();
  await page.locator('[data-help="tour-screen"]').click();
  await expect(page.locator('#coach-title')).toHaveText('Life');
  await expect(page.locator('#coach-count')).toHaveText('1 / 10');
  await page.keyboard.press('Escape');
});

test('escutcheon hero: hover reads the blazon, sealed wards stay sealed, click begins', async ({ page }) => {
  await openGame(page);
  const readout = page.locator('#shield-readout');
  await page.locator('#title-shield .ward[data-ward="crypt"]').hover();
  await expect(readout).toContainText('The Flooded Crypts');
  await expect(readout).toContainText('three bars wavy');
  await expect(readout).toContainText('Sealed');
  await page.locator('#title-shield .ward[data-ward="crypt"]').click();
  expect((await state(page)).mode).toBe('title');
  await page.locator('#title-shield .ward[data-ward="battlements"]').focus();
  await expect(readout).toContainText('Storm-Lashed Battlements');
  await page.keyboard.press('Enter');
  await expect(page.locator('#hud')).toBeVisible();
  expect((await state(page)).mode).toBe('playing');
});

test('pause, inspector warp, time scale and overlay', async ({ page }) => {
  await openGame(page);
  await page.locator('#start-btn').click();
  await page.locator('#swear-btn').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).toBeVisible();
  await page.locator('[data-pause="resume"]').click();
  await expect(page.locator('#pause')).toBeHidden();
  await page.locator('#inspector-toggle').click();
  await expect(page.locator('#inspector-panel')).toBeVisible();
  await page.locator('[data-warp="armory"]').click();
  await page.evaluate(() => window.__keep.advance(0.2));
  expect((await state(page)).zone).toBe('armory');
  await page.locator('input[name="timescale"][value="0.25"]').check();
  await page.locator('#opt-hitbox').check();
  await page.locator('#opt-mute').check();
  await page.waitForTimeout(500);
  await expect(page.locator('#ins-zone')).toHaveText('The Torch-Lit Armory');
});

test('no horizontal overflow on the title at 375 px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openGame(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.locator('#start-btn')).toBeVisible();
});
