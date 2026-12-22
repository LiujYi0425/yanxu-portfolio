/**
 * Clean visual QA screenshots for v3 (separate contexts so no toast/test residue).
 * Requires: npm run preview. Output: artifacts/e2e/shoot-*.png
 */
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'artifacts', 'e2e');
mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL ?? 'http://localhost:4173/';
const candidates = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].filter(Boolean);
const exe = candidates.find((c) => existsSync(c));
if (!exe) throw new Error('No Chrome/Edge found');

const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const scrollTo = async (page, id, offset = 70) => {
  await page.evaluate(([target, off]) => {
    const el = document.getElementById(target);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - off, behavior: 'instant' });
  }, [id, offset]);
  await page.waitForTimeout(800);
};
const boot = async (page) => {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.app.is-booted', { timeout: 20000 });
  await page.waitForTimeout(900);
};
const skipCookie = async (page) => {
  await page.evaluate(() => window.scrollTo(0, window.innerHeight * 0.55));
  await page.waitForTimeout(900);
  const accept = page.locator('.cookie-note .btn-primary');
  if (await accept.count()) {
    await accept.click();
    await page.waitForTimeout(500);
  }
};

/* Desktop */
const dctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const dp = await dctx.newPage();
await boot(dp);
await dp.screenshot({ path: path.join(OUT, 'shoot-hero.png') });
await skipCookie(dp);
for (const id of ['work', 'honors', 'about', 'journey', 'vault', 'contact']) {
  await scrollTo(dp, id);
  if (id === 'work') await dp.mouse.move(1200, 120);
  await dp.screenshot({ path: path.join(OUT, `shoot-${id}.png`) });
}
// Overview
await dp.evaluate(() => window.scrollTo(0, 0));
await dp.waitForTimeout(400);
await dp.locator('.overview-btn').click();
await dp.waitForSelector('dialog.overview-dialog[open]');
await dp.waitForTimeout(650);
await dp.screenshot({ path: path.join(OUT, 'shoot-overview.png') });
await dp.locator('.overview__close').click();
await dp.waitForFunction(() => !document.querySelector('dialog.overview-dialog[open]'));
// Work drawer
await scrollTo(dp, 'work');
await dp.locator('.work-card__open').first().click();
await dp.waitForSelector('dialog.work-dialog[open]');
await dp.waitForTimeout(650);
await dp.screenshot({ path: path.join(OUT, 'shoot-work-drawer.png') });
await dp.keyboard.press('Escape');
await dp.waitForFunction(() => !document.querySelector('dialog.work-dialog[open]'));
// Asset drawer
await scrollTo(dp, 'vault');
await dp.locator('.asset-card').nth(4).click();
await dp.waitForSelector('dialog.asset-dialog[open]');
await dp.waitForTimeout(1000);
await dp.screenshot({ path: path.join(OUT, 'shoot-asset-drawer.png') });
await dp.keyboard.press('Escape');
await dp.waitForFunction(() => !document.querySelector('dialog.asset-dialog[open]'));
// Moods
await dp.evaluate(() => window.scrollTo(0, 0));
await dp.waitForTimeout(400);
await dp.locator('.site-header .mood-dot--porcelain').click();
await dp.waitForTimeout(800);
await dp.screenshot({ path: path.join(OUT, 'shoot-mood-porcelain.png') });
await dp.locator('.site-header .mood-dot--clay').click();
await dp.waitForTimeout(800);
await dp.screenshot({ path: path.join(OUT, 'shoot-mood-clay.png') });
await dp.locator('.site-header .mood-dot--oat').click();
await dp.mouse.move(1380, 880);
await dp.waitForTimeout(600);
await dp.screenshot({ path: path.join(OUT, 'shoot-hero-oat.png') });
await dctx.close();

/* Cookie & form in fresh pages */
const c2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const p2 = await c2.newPage();
await boot(p2);
await scrollTo(p2, 'work');
await p2.waitForTimeout(800);
await p2.locator('.cookie-note .btn-glass').click();
await p2.waitForTimeout(650);
await p2.screenshot({ path: path.join(OUT, 'shoot-cookie.png') });
const p3 = await c2.newPage();
await p3.goto(BASE, { waitUntil: 'domcontentloaded' });
await p3.waitForSelector('.app.is-booted', { timeout: 20000 });
await p3.waitForTimeout(500);
await scrollTo(p3, 'contact');
await p3.locator('.contact-form button[type="submit"]').click();
await p3.waitForTimeout(500);
await p3.screenshot({ path: path.join(OUT, 'shoot-contact-errors.png') });
await c2.close();

/* Mobile */
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const mp = await mctx.newPage();
await boot(mp);
await mp.screenshot({ path: path.join(OUT, 'shoot-mobile-hero.png') });
await skipCookie(mp);
await mp.evaluate(() => window.scrollTo(0, 0));
await mp.waitForTimeout(300);
await mp.locator('.menu-btn').click();
await mp.waitForSelector('dialog.mobile-menu[open]');
await mp.waitForTimeout(550);
await mp.screenshot({ path: path.join(OUT, 'shoot-mobile-menu.png') });
await mp.keyboard.press('Escape');
await mp.waitForFunction(() => !document.querySelector('dialog.mobile-menu[open]'));
await scrollTo(mp, 'work', 80);
await mp.waitForTimeout(400);
await mp.screenshot({ path: path.join(OUT, 'shoot-mobile-work.png') });
await mp.locator('.work-card__open').first().click();
await mp.waitForSelector('dialog.work-dialog[open]');
await mp.waitForTimeout(650);
await mp.screenshot({ path: path.join(OUT, 'shoot-mobile-work-drawer.png') });
await mp.locator('dialog.work-dialog .drawer-close').click();
await mp.waitForFunction(() => !document.querySelector('dialog.work-dialog[open]'));
await mp.evaluate(() => window.scrollTo(0, 0));
await mp.waitForTimeout(300);
await mp.locator('.overview-btn').click();
await mp.waitForSelector('dialog.overview-dialog[open]');
await mp.waitForTimeout(650);
await mp.screenshot({ path: path.join(OUT, 'shoot-mobile-overview.png') });
await mctx.close();

await browser.close();
console.log('clean QA screenshots written: shoot-* in artifacts/e2e');
