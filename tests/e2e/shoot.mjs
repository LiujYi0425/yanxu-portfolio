/**
 * Clean visual QA screenshots for PRISM v4 (separate contexts, no test residue).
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
const join = (logical) => new URL(logical.replace(/^\//, ''), BASE).toString();
const candidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].filter(Boolean);
const exe = candidates.find((candidate) => existsSync(candidate));
if (!exe) throw new Error('No Chrome/Edge found; set CHROME_PATH');

const browser = await chromium.launch({ executablePath: exe, headless: true });
const settle = (page, ms = 700) => page.waitForTimeout(ms);
const shot = (page, name, options = {}) => page.screenshot({ path: path.join(OUT, name), ...options });
const go = async (page, logical) => {
  await page.goto(join(logical), { waitUntil: 'networkidle' });
  await settle(page, 900);
};
const top = async (page) => {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await settle(page, 320);
};
const scrollThrough = async (page) => {
  await page.evaluate(async () => {
    const step = Math.max(320, Math.round(window.innerHeight * 0.8));
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await new Promise((resolve) => setTimeout(resolve, 110));
    }
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
    await new Promise((resolve) => setTimeout(resolve, 650));
  });
  await page.waitForLoadState('networkidle').catch(() => {});
};
const full = async (page, name, options = {}) => {
  await scrollThrough(page);
  await top(page);
  const compact = page.viewportSize().width < 600 ? { scale: 'css' } : {};
  await shot(page, name, { fullPage: true, ...compact, ...options });
};
const at = async (page, selector, name, offset = 78) => {
  await page.evaluate(([target, off]) => {
    const el = document.querySelector(target);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - off, behavior: 'instant' });
  }, [selector, offset]);
  await settle(page, 800);
  await shot(page, name);
};

try {
  /* Desktop */
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const dp = await desktop.newPage();
  await go(dp, '/');
  await shot(dp, 'shoot-home-hero.png');
  await dp.evaluate(() => window.scrollTo({ top: 620, behavior: 'instant' }));
  await settle(dp, 650);
  await shot(dp, 'shoot-home-scrolled.png');
  await dp.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await settle(dp, 320);
  await full(dp, 'shoot-home-full.png');
  await at(dp, '#selected-title', 'shoot-home-selected.png');
  await at(dp, '#recent-archive-title', 'shoot-home-archive.png');
  await at(dp, '#capabilities-title', 'shoot-home-capabilities.png');
  await at(dp, '#about-title', 'shoot-home-about.png');
  await at(dp, '#evidence-title', 'shoot-home-evidence.png');
  await at(dp, '#contact-cta-title', 'shoot-home-contact.png');

  await go(dp, '/work/');
  await full(dp, 'shoot-work-full.png');
  await dp.locator('[data-filter="product"]').click();
  await dp.locator('[data-format-filter="note"]').click();
  await settle(dp);
  await top(dp);
  await shot(dp, 'shoot-work-dual-filter.png');

  await go(dp, '/collaborate/');
  await full(dp, 'shoot-collaborate-full.png');
  await go(dp, '/collections/product/');
  await full(dp, 'shoot-collection-product.png');
  await go(dp, '/collections/motion/');
  await shot(dp, 'shoot-collection-motion.png');

  await go(dp, '/work/project-01/');
  await full(dp, 'shoot-case-full.png');
  await go(dp, '/work/project-04/');
  await full(dp, 'shoot-case-compact-full.png');

  await go(dp, '/archive/');
  await full(dp, 'shoot-archive-full.png');
  await dp.locator('[data-collection-filter="brand"]').click();
  await settle(dp);
  await top(dp);
  await shot(dp, 'shoot-archive-collection-filter.png');
  await go(dp, '/archive/');
  await dp.locator('.archive-tile[data-asset-id="image-01"]').click();
  await dp.waitForSelector('#archive-dialog[open]');
  await settle(dp, 650);
  await shot(dp, 'shoot-archive-lightbox.png');
  await dp.keyboard.press('Escape');
  await dp.waitForFunction(() => !document.querySelector('#archive-dialog[open]'));
  await dp.locator('.archive-tile[data-asset-kind="video"]').first().click();
  await dp.waitForSelector('#archive-dialog[open]');
  await settle(dp, 900);
  await shot(dp, 'shoot-archive-video.png');
  await dp.keyboard.press('Escape');

  await go(dp, '/about/');
  await full(dp, 'shoot-about-full.png');
  await at(dp, '#story', 'shoot-about-story.png');
  await at(dp, '#capabilities', 'shoot-about-capabilities.png');
  await at(dp, '#collaboration', 'shoot-about-collaboration.png');
  await at(dp, '#recognition', 'shoot-about-recognition.png');

  await go(dp, '/contact/');
  await dp.waitForSelector('.contact-form');
  await settle(dp, 700);
  await full(dp, 'shoot-contact-full.png');
  await dp.locator('.contact-form button[type="submit"]').click();
  await settle(dp, 400);
  await top(dp);
  await shot(dp, 'shoot-contact-errors.png', { fullPage: true });

  await go(dp, '/privacy/');
  await full(dp, 'shoot-privacy.png');

  await dp.goto(new URL('404.html', BASE).toString(), { waitUntil: 'networkidle' });
  await settle(dp);
  await shot(dp, 'shoot-404.png');

  await go(dp, '/zh/');
  await full(dp, 'shoot-zh-home-full.png');
  await go(dp, '/zh/work/project-01/');
  await full(dp, 'shoot-zh-case-full.png');

  await go(dp, '/');
  for (const mood of ['porcelain', 'clay']) {
    await dp.evaluate((value) => document.querySelector(`[data-mood-option="${value}"]`)?.click(), mood);
    await top(dp);
    await settle(dp, 700);
    await shot(dp, `shoot-mood-${mood}.png`);
  }
  await desktop.close();

  /* Mobile */
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const mp = await mobile.newPage();
  await go(mp, '/');
  await shot(mp, 'shoot-mobile-home.png');
  await scrollThrough(mp);
  await top(mp);
  await shot(mp, 'shoot-mobile-home-full.png', { fullPage: true, scale: 'css' });
  await mp.locator('[data-menu-open]').click();
  await mp.waitForSelector('#mobile-menu[open]');
  await settle(mp, 450);
  await shot(mp, 'shoot-mobile-menu.png');
  await mp.keyboard.press('Escape');
  await mp.waitForFunction(() => !document.querySelector('#mobile-menu[open]'));

  await go(mp, '/work/');
  await full(mp, 'shoot-mobile-work-full.png');
  await go(mp, '/work/project-01/');
  await shot(mp, 'shoot-mobile-case.png');
  await go(mp, '/collaborate/');
  await shot(mp, 'shoot-mobile-collaborate.png');
  await go(mp, '/collections/product/');
  await shot(mp, 'shoot-mobile-collection.png');
  await go(mp, '/archive/');
  await full(mp, 'shoot-mobile-archive-full.png');
  await mp.locator('.archive-tile').first().click();
  await mp.waitForSelector('#archive-dialog[open]');
  await settle(mp, 650);
  await shot(mp, 'shoot-mobile-lightbox.png');
  await mp.locator('[data-lightbox-close]').click();
  await go(mp, '/about/');
  await full(mp, 'shoot-mobile-about-full.png');
  await go(mp, '/contact/');
  await mp.waitForSelector('.contact-form');
  await settle(mp, 650);
  await full(mp, 'shoot-mobile-contact-full.png');
  await mp.locator('.contact-form button[type="submit"]').click();
  await settle(mp, 400);
  await top(mp);
  await shot(mp, 'shoot-mobile-contact-errors.png', { fullPage: true, scale: 'css' });
  await mobile.close();

  console.log(`QA screenshots written to ${OUT}`);
} finally {
  await browser.close();
}
