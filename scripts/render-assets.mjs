/**
 * Rasterise SVG sources into PNG icons, the Open Graph cover and video poster frames.
 * Usage: node scripts/render-assets.mjs
 */
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_ICONS = path.join(ROOT, 'public', 'icons');
const OUT_FRAMES = path.join(ROOT, 'artifacts', 'posters');

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new Error('No Chromium-based browser found. Set CHROME_PATH.');
  return found;
}

async function main() {
  await mkdir(OUT_ICONS, { recursive: true });
  await mkdir(OUT_FRAMES, { recursive: true });

  const browser = await chromium.launch({ executablePath: findBrowser(), headless: true });
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 });

    const shot = async (svgRel, width, height, outAbs) => {
      await page.setViewportSize({ width, height });
      await page.goto(pathToFileURL(path.join(ROOT, svgRel)).href, { waitUntil: 'load' });
      await page.screenshot({ path: outAbs, type: 'png' });
      console.log(`rendered ${path.relative(ROOT, outAbs)} (${width}x${height})`);
    };

    await shot('public/og-cover.svg', 1200, 630, path.join(ROOT, 'public', 'og-cover.png'));
    await shot('public/favicon.svg', 192, 192, path.join(OUT_ICONS, 'icon-192.png'));
    await shot('public/favicon.svg', 512, 512, path.join(OUT_ICONS, 'icon-512.png'));
    await shot('public/favicon.svg', 180, 180, path.join(OUT_ICONS, 'apple-touch-icon.png'));

    await shot('public/assets/video-incense-poster.svg', 1280, 720, path.join(OUT_FRAMES, 'video-incense-poster.png'));
    await shot('public/assets/video-borders-poster.svg', 1280, 720, path.join(OUT_FRAMES, 'video-borders-poster.png'));
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
