/**
 * Generate compact Open Graph JPEGs for PRISM v4 (default + one per case study).
 * Uses the locally installed Chrome/Edge via playwright-core and embeds existing SVG covers.
 * Usage: node scripts/render-assets.mjs
 */
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_OG = path.join(ROOT, 'public', 'og');
const TMP = path.join(ROOT, 'artifacts', 'og-build');
const works = JSON.parse(readFileSync(path.join(ROOT, 'src/content/works.json'), 'utf8'));

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  const found = candidates.find((c) => existsSync(c));
  if (!found) throw new Error('No Chromium browser found; set CHROME_PATH');
  return found;
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const wrap = (text, perLine = 24, maxLines = 3) => {
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > perLine && cur) { lines.push(cur.trim()); cur = w; } else cur = (cur + ' ' + w).trim();
    if (lines.length === maxLines) break;
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
};
const CATEGORY_LABEL = { product: 'Product & UI', web: 'Web & Apps', brand: 'Brand & Visual', motion: 'Motion & Lab' };
const PAPER = '#FBF8F2', INK = '#2C2925', MUTED = '#665D52', ACCENT = '#D9956F', SAGE = '#8FA98C';

function coverDataUrl(srcRel) {
  const file = path.join(ROOT, 'public', srcRel.replace(/^\//, ''));
  return `data:image/svg+xml;base64,${readFileSync(file).toString('base64')}`;
}

function ogSvg({ title, eyebrow, meta, cover }) {
  const lines = wrap(title, 24, 3);
  const titleSvg = lines.map((line, i) => `<text x="76" y="${252 + i * 72}" font-family="Georgia, 'Times New Roman', serif" font-size="62" fill="${INK}">${esc(line)}</text>`).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${PAPER}"/><stop offset="1" stop-color="#F1E8DA"/></linearGradient>
    <filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .25 0 0 0 0 .2 0 0 0 0 .15 0 0 0 .18 0"/></filter>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="110" cy="80" r="150" fill="${SAGE}" opacity=".22"/>
  <circle cx="1010" cy="590" r="190" fill="${ACCENT}" opacity=".24"/>
  <g>
    <rect x="76" y="64" width="44" height="44" rx="14" fill="${PAPER}" stroke="${INK}" stroke-width="1.5"/>
    <path d="M98 72 112 86 98 100 84 86Z" fill="#F1E2B8" stroke="${INK}" stroke-width="1.5"/>
    <circle cx="98" cy="86" r="3" fill="${INK}"/>
    <text x="136" y="94" font-family="Georgia, serif" font-size="28" fill="${INK}" letter-spacing="4">PRISM</text>
    <text x="76" y="176" font-family="Arial, Helvetica, sans-serif" font-size="13" fill="${MUTED}" letter-spacing="4">${esc(eyebrow)}</text>
    ${titleSvg}
    <text x="76" y="520" font-family="Arial, Helvetica, sans-serif" font-size="17" fill="${MUTED}" letter-spacing="2">${esc(meta)}</text>
    <text x="76" y="566" font-family="Arial, Helvetica, sans-serif" font-size="14" fill="${MUTED}">Placeholder template · replace in src/content</text>
  </g>
  <g transform="rotate(2 900 315)">
    <rect x="652" y="122" width="486" height="386" rx="28" fill="#fffdfa" stroke="#FFFFFF" stroke-width="1.5" opacity=".92"/>
    ${cover ? `<image href="${cover}" x="668" y="138" width="454" height="340" preserveAspectRatio="xMidYMid slice"/>` : ''}
    <rect x="668" y="138" width="454" height="340" rx="18" fill="none" stroke="${INK}" stroke-opacity=".1"/>
  </g>
  <rect width="1200" height="630" filter="url(#g)" opacity=".55"/>
</svg>`;
}

async function main() {
  mkdirSync(OUT_OG, { recursive: true });
  mkdirSync(TMP, { recursive: true });
  const browser = await chromium.launch({ executablePath: findBrowser(), headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    const render = async (name, svg) => {
      const svgFile = path.join(TMP, `${name}.svg`);
      writeFileSync(svgFile, svg, 'utf8');
      await page.goto(pathToFileURL(svgFile).href, { waitUntil: 'load' });
      const out = path.join(OUT_OG, `${name}.jpg`);
      await page.screenshot({ path: out, type: 'jpeg', quality: 82 });
      console.log(`og ${path.relative(ROOT, out)} ${Math.round(statSync(out).size / 1024)} KB`);
    };
    await render('og-default', ogSvg({
      title: 'Design engineer turning ambiguous products into calm interfaces.',
      eyebrow: 'PORTFOLIO TEMPLATE · 2026',
      meta: 'Selected work · About · Archive · Contact',
      cover: coverDataUrl('/works/slot-01.svg'),
    }));
    for (const work of works.items) {
      const name = path.basename(work.seo.ogImage, '.jpg');
      await render(name, ogSvg({
        title: work.title.en,
        eyebrow: `CASE STUDY · ${CATEGORY_LABEL[work.category] || 'PROJECT'} · ${work.tier.toUpperCase()}`,
        meta: `${work.role.en} · ${work.year}`,
        cover: coverDataUrl(work.cover.src),
      }));
    }
    if (existsSync(TMP)) rmSync(TMP, { recursive: true, force: true });
  } finally {
    await browser.close();
  }
}
main().catch((error) => { console.error(error); process.exit(1); });
