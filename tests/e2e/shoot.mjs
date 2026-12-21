/**
 * Visual review helper (not part of the assertion suite).
 * Usage: node tests/e2e/shoot.mjs [baseUrl]
 */
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = process.argv[2] || 'http://localhost:4173/';
const OUT = path.join(ROOT, 'artifacts', 'shots');

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate));
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: findBrowser(), headless: true });
  const errors = [];

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') errors.push(`[${msg.type()}] ${msg.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`[pageerror] ${error.message}`));

  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.app.is-booted', { timeout: 8000 });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: path.join(OUT, 'd1-hero.png') });

  const sections = ['preface', 'works', 'honors', 'vitae', 'archive', 'contact'];
  for (const id of sections) {
    await page.evaluate((sectionId) => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'instant', block: 'start' });
    }, id);
    await page.waitForTimeout(1100);
    await page.screenshot({ path: path.join(OUT, `d-${id}.png`) });
  }

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, 'd-footer.png') });

  // After scrolling through, capture a full-page snapshot for layout rhythm.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, 'd-full.png'), fullPage: true });

  // Dark theme hero + works
  await page.click('.theme-toggle');
  await page.evaluate(() => document.getElementById('cover')?.scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, 'd-dark-hero.png') });
  await page.evaluate(() => document.getElementById('works')?.scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, 'd-dark-works.png') });
  await page.click('.theme-toggle');

  // English hero
  await page.click('.lang-toggle');
  await page.evaluate(() => document.getElementById('cover')?.scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, 'd-en-hero.png') });
  await page.click('.lang-toggle');

  // Mobile
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const mp = await mobile.newPage();
  mp.on('pageerror', (error) => errors.push(`[mobile pageerror] ${error.message}`));
  await mp.goto(BASE, { waitUntil: 'domcontentloaded' });
  await mp.waitForSelector('.app.is-booted', { timeout: 8000 });
  await mp.waitForTimeout(1500);
  await mp.screenshot({ path: path.join(OUT, 'm-hero.png') });
  for (const id of ['preface', 'works', 'honors', 'vitae', 'archive', 'contact']) {
    await mp.evaluate((sectionId) => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'instant', block: 'start' });
    }, id);
    await mp.waitForTimeout(900);
    await mp.screenshot({ path: path.join(OUT, `m-${id}.png`) });
  }
  await mp.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await mp.waitForTimeout(800);
  await mp.screenshot({ path: path.join(OUT, 'm-footer.png') });

  console.log(errors.length ? errors.join('\n') : 'NO CONSOLE ERRORS');
  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
