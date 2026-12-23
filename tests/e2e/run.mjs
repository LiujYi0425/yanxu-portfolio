/**
 * PRISM v4 end-to-end regression (real Chrome via playwright-core + axe-core).
 * Run: npm run preview (another terminal), then npm run test:e2e
 * Env: E2E_URL (default http://localhost:4173/), CHROME_PATH
 */
import { chromium } from 'playwright-core';
import AxeBuilder from '@axe-core/playwright';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'artifacts', 'e2e');
mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL ?? 'http://localhost:4173/';
const url = (logical = '') => new URL(String(logical).replace(/^\//, ''), BASE).toString();

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new Error('No Chrome/Edge found; set CHROME_PATH');
  return found;
}

let passed = 0;
let failed = 0;
const failures = [];
function check(ok, label, detail) {
  if (ok) {
    passed += 1;
    console.log(`PASS  ${label}${detail !== undefined ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
  } else {
    failed += 1;
    failures.push(label);
    console.log(`FAIL  ${label}${detail !== undefined ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
  }
}

const consoleErrors = [];
const pageErrors = [];
const ignoreConsole = (text) =>
  /Not allowed to launch|external protocol|mailto|net::ERR_ABORTED|Failed to load resource: the server responded with a status of (?:400|404|429|503)/i.test(text);
function attach(page, tag) {
  page.setDefaultTimeout(9000);
  page.on('console', (message) => {
    if (message.type() === 'error' && !ignoreConsole(message.text())) consoleErrors.push(`[${tag}] ${message.text()}`);
  });
  page.on('pageerror', (error) => pageErrors.push(`[${tag}] ${error.message}`));
}
const settle = (page, ms = 350) => page.waitForTimeout(ms);
const go = async (page, logical) => {
  await page.goto(logical.startsWith('http') ? logical : url(logical), { waitUntil: 'networkidle' });
  await settle(page, 250);
};
const freshGo = async (page, logical) => {
  await page.goto('about:blank');
  await go(page, logical);
};
const scrollThrough = async (page) => {
  await page.evaluate(async () => {
    const step = Math.max(320, Math.round(window.innerHeight * 0.8));
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await new Promise((resolve) => setTimeout(resolve, 110));
    }
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
    await new Promise((resolve) => setTimeout(resolve, 700));
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await page.waitForLoadState('networkidle').catch(() => {});
};
const allImagesLoaded = async (page) => {
  await page.waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 6000 }).catch(() => {});
  const pending = await page.evaluate(() => [...document.images].map((img, index) => ({ index, complete: img.complete, loading: img.loading })).filter((item) => !item.complete && item.loading === 'lazy').map((item) => item.index));
  for (const index of pending) {
    await page.evaluate((i) => {
      const img = document.images[i];
      if (img) img.scrollIntoView({ block: 'center', behavior: 'instant' });
    }, index);
    await page.waitForTimeout(200);
  }
  if (pending.length) {
    await page.waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 8000 }).catch(() => {});
  }
  return page.evaluate(() => [...document.images].map((img) => ({ src: img.getAttribute('src'), ok: img.complete && img.naturalWidth > 0 })));
};
const noHorizontalOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const waitForIsland = (page) => page.waitForFunction(() => {
  const form = document.querySelector('.contact-form');
  return form && Object.keys(form).some((key) => key.startsWith('__reactProps'));
}, null, { timeout: 10000 });

const browser = await chromium.launch({
  executablePath: findChrome(),
  headless: true,
  args: ['--autoplay-policy=user-gesture-required'],
});

async function group(name, fn) {
  try {
    await fn();
  } catch (error) {
    failed += 1;
    const message = error.message.split('\n')[0].slice(0, 180);
    failures.push(`${name}: crashed — ${message}`);
    console.log(`FAIL  ${name} crashed — ${message}`);
  }
}

try {
  /* =====================================================================
     A. DESKTOP — static pages, no hydration outside contact
     ===================================================================== */
  const desktop = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await desktop.newPage();
  attach(page, 'desktop');

  await group('home', async () => {
    await go(page, '/');
    check((await page.getAttribute('html', 'lang')) === 'en', 'home: English is the default language');
    check((await page.title()).includes('[ YOUR NAME ]'), 'home: title is the English placeholder');
    check((await page.locator('h1').count()) === 1 && (await page.locator('h1').innerText()).includes('[ YOUR NAME ]'), 'home: exactly one H1 with placeholder name');
    check((await page.locator('.site-nav .nav-link').count()) === 3, 'home: three primary navigation chapters');
    check((await page.locator('.site-nav .nav-link').allInnerTexts()).join('|') === 'Work|Archive|About', 'home: nav labels are Work / Archive / About');
    check((await page.locator('.proof__item').count()) === 4, 'home: four proof stats are visible');
    check((await page.locator('.featured-row').count()) === 3, 'home: three flagship case studies on the home page');
    check((await page.locator('.cap-teaser').count()) === 3, 'home: three capability teasers visible');
    check((await page.locator('.principle-list li').count()) === 4, 'home: four working principles visible in About teaser');
    check((await page.locator('.recog-mini li').count()) === 4, 'home: four recognition preview rows visible');
    check((await page.locator('.archive-strip__card').count()) === 4, 'home: recent archive strip shows four assets');
    check((await page.locator('.archive-strip__card').first().getAttribute('href')) === '/archive/#image-01', 'home: archive strip links to archive hash viewer');
    check((await page.locator('.contact-cta').count()) === 1, 'home: closing contact CTA is present');
    check((await page.locator('.hero__fields a').count()) === 4, 'home: hero exposes four field collection shortcuts');
    const fieldHrefs = await page.locator('.hero__fields a').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    check(fieldHrefs.join('|') === '/collections/product/|/collections/web/|/collections/brand/|/collections/motion/', 'home: hero field links target the four collection routes', fieldHrefs);
    const homeOrder = await page.evaluate(() => ['hero-title', 'selected-title', 'recent-archive-title', 'capabilities-title', 'about-title', 'evidence-title', 'contact-cta-title'].map((id) => {
      const el = document.getElementById(id);
      return el ? Math.round(el.getBoundingClientRect().top + window.scrollY) : -1;
    }));
    check(homeOrder.every((top, i) => top >= 0 && (i === 0 || top > homeOrder[i - 1])), 'home: module order is Hero → Selected Work → Recent Archive → Capabilities → About → Evidence → Contact', homeOrder);
    check((await page.locator('.contact-cta .btn--primary').getAttribute('href')) === '/collaborate/', 'home: closing CTA leads to the collaboration page');
    check((await page.locator('details').count()) === 0, 'home: no <details> accordions hide content');
    check((await page.locator('astro-island').count()) === 0, 'home: no React island mounted on the home page');
    const hiddenMain = await page.locator('main [hidden]').count();
    check(hiddenMain === 0, 'home: nothing hidden inside main before interaction', { hiddenMain });
    const heroStyle = await page.evaluate(() => {
      const body = getComputedStyle(document.body);
      const header = getComputedStyle(document.querySelector('.site-header'));
      const headerInner = getComputedStyle(document.querySelector('.header-inner'));
      const orb = getComputedStyle(document.querySelector('.ambient__orb--1'));
      const beam = getComputedStyle(document.querySelector('.ambient__beam'));
      const grain = getComputedStyle(document.querySelector('.ambient__grain'));
      const stage = getComputedStyle(document.querySelector('.home-hero__grid'));
      const card = getComputedStyle(document.querySelector('.featured-row'));
      return {
        bg: body.backgroundColor,
        bgImage: body.backgroundImage,
        headerPosition: header.position,
        headerBackdrop: headerInner.backdropFilter || headerInner.webkitBackdropFilter,
        headerRadius: parseFloat(headerInner.borderTopLeftRadius),
        bodyColor: getComputedStyle(document.querySelector('.hero__lead')).color,
        ambient: Boolean(document.querySelector('.ambient')),
        orbCount: document.querySelectorAll('.ambient__orb').length,
        orbAnimation: orb.animationName,
        orbDuration: orb.animationDuration,
        beamAnimation: beam.animationName,
        grain: grain.backgroundImage,
        spotlight: getComputedStyle(document.querySelector('.ambient__spotlight')).display,
        stageBackdrop: stage.backdropFilter || stage.webkitBackdropFilter,
        stageBg: stage.backgroundImage,
        prism: Boolean(document.querySelector('.hero-prism .hero-prism__core')),
        cardBackdrop: card.backdropFilter || card.webkitBackdropFilter,
        cardBg: card.backgroundImage,
        cardShadow: card.boxShadow,
      };
    });
    check(heroStyle.bg === 'rgb(244, 246, 255)', 'home: default Prism Halo luminous canvas is active', heroStyle.bg);
    check(heroStyle.bgImage.includes('radial-gradient') && heroStyle.bgImage.includes('linear-gradient'), 'home: high-chroma canvas radial and linear gradients are applied', heroStyle.bgImage.slice(0, 90));
    check(heroStyle.headerPosition === 'sticky' && /blur\(30px\)/.test(heroStyle.headerBackdrop) && heroStyle.headerRadius >= 20, 'home: header is a sticky floating thick-glass capsule', { backdrop: heroStyle.headerBackdrop, radius: heroStyle.headerRadius });
    check(heroStyle.bodyColor === 'rgb(38, 53, 86)', 'home: lead copy keeps secondary ink colour', heroStyle.bodyColor);
    check(heroStyle.ambient && heroStyle.orbCount === 5 && heroStyle.orbAnimation.includes('auroraDrift') && parseFloat(heroStyle.orbDuration) >= 20 && heroStyle.beamAnimation.includes('beamDrift'), 'home: five aurora orbs and a drifting light beam animate slowly behind the page', { animation: heroStyle.orbAnimation, duration: heroStyle.orbDuration, beam: heroStyle.beamAnimation, orbs: heroStyle.orbCount });
    check(heroStyle.grain.includes('grain-160') && heroStyle.spotlight !== 'none', 'home: ambient grain and pointer spotlight layers are present', heroStyle.grain.slice(0, 80));
    check(/blur\(30px\)/.test(heroStyle.stageBackdrop) && /linear-gradient/.test(heroStyle.stageBg), 'home: hero stage is a thick frosted-glass panel with a specular rim', { backdrop: heroStyle.stageBackdrop });
    check(heroStyle.prism, 'home: hero prism lens decoration is mounted');
    check(/blur\(22px\)/.test(heroStyle.cardBackdrop) && /linear-gradient/.test(heroStyle.cardBg) && /255, 255, 255/.test(heroStyle.cardBg) && /inset/.test(heroStyle.cardShadow), 'home: flagship cards use thick frosted glass material', { backdrop: heroStyle.cardBackdrop });
    check(await noHorizontalOverflow(page), 'home: no horizontal overflow at 1440px');

    const firstCardHref = await page.locator('.featured-media').first().getAttribute('href');
    check(firstCardHref === '/work/project-01/', 'home: first flagship links to /work/project-01/', firstCardHref);

    await scrollThrough(page);
    const images = await allImagesLoaded(page);
    check(images.length >= 8 && images.every((image) => image.ok), 'home: every lazy cover, archive strip and avatar image loads', images.filter((image) => !image.ok).map((image) => image.src));
    const jsonLd = await page.evaluate(() => {
      const node = document.querySelector('script[type="application/ld+json"]');
      try { return JSON.parse(node?.textContent ?? '[]'); } catch { return null; }
    });
    check(Array.isArray(jsonLd) && jsonLd.length >= 2, 'home: Person and WebSite JSON-LD are valid');
  });

  await group('work-index', async () => {
    await go(page, '/work/');
    check((await page.locator('h1').innerText()) === 'Case studies, not thumbnails.', 'work: H1 matches editorial title');
    check((await page.locator('.work-card').count()) === 6, 'work: six project cards render');
    check((await page.locator('[data-filter]').count()) === 5, 'work: five category filter chips (All + 4 categories)');
    check((await page.locator('[data-format-filter]').count()) === 3, 'work: three format filter chips (All / case / note)');
    check((await page.locator('[data-filter][aria-pressed="true"]').count()) === 1 && (await page.locator('[data-format-filter][aria-pressed="true"]').count()) === 1, 'work: exactly one category and one format chip are pressed initially');
    check((await page.locator('.collection-index .collection-card').count()) === 4, 'work: four field collection cards appear above the filters');
    check((await page.locator('.collection-index .collection-card').first().getAttribute('href')) === '/collections/product/', 'work: first collection card links to /collections/product/');
    await scrollThrough(page);
    const images = await allImagesLoaded(page);
    check(images.length === 6 && images.every((image) => image.ok), 'work: all six covers load');
    await page.locator('[data-filter="product"]').click();
    await settle(page);
    const productCards = await page.locator('.work-card:visible').count();
    check(productCards === 2, 'work: Product & UI filter shows 2 projects', productCards);
    check(new URL(page.url()).searchParams.get('category') === 'product', 'work: filter writes ?category=product');
    const countText = (await page.locator('[data-work-count]').innerText()).replace(/\s+/g, ' ').toLowerCase();
    check(countText.includes('02 / 06 projects'), 'work: live count reflects 02 / 06 projects', countText);
    await page.locator('[data-filter="brand"]').click();
    await settle(page);
    const brandVisible = await page.locator('.work-card:visible').count();
    const brandSlug = await page.locator('.work-card:visible').first().getAttribute('data-slug');
    check(brandVisible === 1 && brandSlug === 'project-03', 'work: Brand filter isolates project-03', { brandVisible, brandSlug });
    check((await page.locator('[data-filter][aria-pressed="true"]').innerText()).replace(/\s+/g, ' ').startsWith('Brand & Visual'), 'work: active category chip reflects Brand & Visual');
    await go(page, '/work/?category=brand');
    const reloadedVisible = await page.locator('.work-card:visible').count();
    const reloadedPill = await page.locator('[data-filter="brand"]').getAttribute('aria-pressed');
    check(reloadedVisible === 1 && reloadedPill === 'true', 'work: ?category=brand restores the filtered view on reload', { reloadedVisible, reloadedPill });
    await page.locator('[data-filter="all"]').click();
    await settle(page);
    check((await page.locator('.work-card:visible').count()) === 6 && !new URL(page.url()).searchParams.has('category'), 'work: All restores six cards and clears the category query');

    await go(page, '/work/');
    await page.locator('[data-format-filter="note"]').click();
    await settle(page);
    check((await page.locator('.work-card:visible').count()) === 3 && new URL(page.url()).searchParams.get('format') === 'note', 'work: Project notes filter shows 3 cards and syncs ?format=note');
    await page.locator('[data-filter="product"]').click();
    await settle(page);
    const productNote = await page.locator('.work-card:visible').count();
    check(productNote === 1 && (await page.locator('.work-card:visible').getAttribute('data-slug')) === 'project-06', 'work: category + format combine (product + note → project-06)', productNote);
    check(new URL(page.url()).searchParams.get('category') === 'product' && new URL(page.url()).searchParams.get('format') === 'note', 'work: combined filters keep both URL params');
    await page.locator('[data-filter="brand"]').click();
    await settle(page);
    check((await page.locator('.work-card:visible').count()) === 0 && (await page.locator('[data-work-empty]').isVisible()), 'work: empty combination shows the empty state', await page.locator('[data-work-empty]').innerText());
    check((await page.locator('[data-work-count]').innerText()).replace(/\s+/g, ' ').toLowerCase() === '00 / 06 projects', 'work: empty combination count reads 00 / 06 projects');
    check(new URL(page.url()).searchParams.get('category') === 'brand' && new URL(page.url()).searchParams.get('format') === 'note', 'work: empty combination keeps both URL params');
    await page.locator('[data-format-filter="all"]').click();
    await settle(page);
    check((await page.locator('.work-card:visible').count()) === 1 && !new URL(page.url()).searchParams.has('format'), 'work: All formats clears format while keeping brand filter');
    await go(page, '/work/?category=brand&format=case');
    check((await page.locator('.work-card:visible').count()) === 1 && (await page.locator('[data-filter="brand"]').getAttribute('aria-pressed')) === 'true' && (await page.locator('[data-format-filter="case"]').getAttribute('aria-pressed')) === 'true', 'work: combined URL restores both filter groups on reload');
    await page.locator('[data-filter="all"]').click();
    await page.locator('[data-format-filter="all"]').click();
    await settle(page);
    check((await page.locator('.work-card:visible').count()) === 6 && new URL(page.url()).search === '', 'work: resetting both groups restores six cards and clears the query');
  });

  await group('case-pages', async () => {
    await go(page, '/work/project-01/');
    check((await page.locator('h1').innerText()) === '[ Project 01 name ]', 'case: H1 is the project title');
    check((await page.title()).includes('Case study'), 'case: title includes Case study');
    check((await page.locator('.breadcrumbs a').count()) === 2, 'case: breadcrumbs expose Home and Work links');
    check((await page.locator('.case-metric').count()) === 3, 'case: three outcome metrics render');
    check((await page.locator('.case-meta > div').count()) === 4, 'case: meta lists role, team, timeline and stack');
    check((await page.locator('.case-meta ul li').count()) === 3, 'case: stack shows three items');
    const metaLabels = (await page.locator('.case-meta dt').allInnerTexts()).map((text) => text.trim().toLowerCase()).join('|');
    check((await page.locator('.case-meta').count()) === 1 && metaLabels === 'role|team|timeline|stack', 'case: meta labels are Role / Team / Timeline / Stack', metaLabels);
    check((await page.locator('.decision-card').count()) === 3, 'case: flagship has three decision cards');
    check((await page.locator('.decision-row').count()) === 12, 'case: each decision names tension, decision, why and evidence');
    check((await page.locator('.tldr li').count()) === 3, 'case: TL;DR has three scannable bullets');
    check((await page.locator('.case-toc a').count()) === 5, 'case: table of contents has five anchors');
    const tocTargets = await page.locator('.case-toc a').evaluateAll((links) => links.map((link) => ({ hash: link.getAttribute('href'), exists: Boolean(document.querySelector(link.getAttribute('href'))) })));
    check(tocTargets.length === 5 && tocTargets.every((target) => target.exists), 'case: every TOC anchor resolves to a section', tocTargets);
    const tldrHeading = await page.locator('#tldr-title').count();
    check(tldrHeading === 1, 'case: TL;DR label is present');
    check((await page.locator('.case-nav__link').count()) === 2, 'case: previous/next navigation renders two cards');
    const navHrefs = await page.locator('.case-nav__link').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    check(navHrefs[0] === '/work/' && navHrefs[1] === '/work/project-02/', 'case: first case falls back to All work and links next to project-02', navHrefs);
    const placeholderLinks = await page.locator('.case-links a[data-placeholder-link="true"]').count();
    check(placeholderLinks === 2, 'case: two demo links flagged as placeholders');
    check((await page.locator('.case-collection-link').getAttribute('href')) === '/collections/product/', 'case: flagship exposes its field collection link');
    const beforeClick = page.url();
    await page.locator('.case-links a').first().click();
    await page.waitForSelector('.site-status.is-visible');
    const toastText = await page.locator('.site-status').innerText();
    check(toastText.includes('Placeholder link') && page.url() === beforeClick, 'case: placeholder link shows status and does not navigate', toastText.slice(0, 60));
    await page.waitForFunction(() => !document.querySelector('.site-status.is-visible'), null, { timeout: 5000 });
    const ld = await page.evaluate(() => {
      try { return JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent ?? '[]'); } catch { return null; }
    });
    check(Array.isArray(ld) && ld.some((item) => item['@type'] === 'CreativeWork') && ld.some((item) => item['@type'] === 'BreadcrumbList'), 'case: CreativeWork + BreadcrumbList JSON-LD are valid');
    await scrollThrough(page);
    const images = await allImagesLoaded(page);
    check(images.length === 1 && images[0].ok, 'case: hero cover image loads');
    await page.locator('.case-toc a[href="#outcome"]').click();
    await page.waitForFunction(() => location.hash === '#outcome');
    await settle(page, 450);
    const outcomeTop = await page.locator('#outcome').evaluate((el) => Math.round(el.getBoundingClientRect().top));
    check(outcomeTop >= 80 && outcomeTop <= 130, 'case: TOC anchor jumps to Outcome below sticky header', outcomeTop);

    await go(page, '/work/project-04/');
    check((await page.locator('.case-page--note').count()) === 1 && (await page.locator('.case-layout--note').count()) === 1, 'case: compact case renders as a lightweight project note layout');
    check((await page.locator('.case-toc').count()) === 0, 'case: project note omits the sticky table of contents');
    check((await page.locator('.decision-card').count()) === 1, 'case: compact case has exactly one decision card');
    check((await page.locator('.case-metric').count()) === 3, 'case: compact case still shows three metrics');
    check((await page.locator('.case-collection-link').getAttribute('href')) === '/collections/motion/', 'case: project note links to its motion collection');
    const compactNav = await page.locator('.case-nav__link').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    check(compactNav[0] === '/work/project-03/' && compactNav[1] === '/work/project-05/', 'case: compact case prev/next link project-03 and project-05', compactNav);
    await go(page, '/work/project-06/');
    const lastNav = await page.locator('.case-nav__link').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    check(lastNav[0] === '/work/project-05/' && lastNav[1] === '/work/', 'case: last case falls back to All work for next', lastNav);
  });

  await group('archive', async () => {
    await go(page, '/archive/');
    check((await page.locator('h1').innerText()) === 'Images, motion and characters.', 'archive: H1 renders');
    check((await page.locator('.archive-group').count()) === 3, 'archive: three visible groups');
    check((await page.locator('.archive-group[hidden]').count()) === 0, 'archive: all groups visible by default');
    check((await page.locator('.archive-tile').count()) === 8, 'archive: eight asset tiles');
    check((await page.locator('.archive-tile[data-asset-kind="video"]').count()) === 2, 'archive: two motion tiles');
    check((await page.locator('.archive-tile[data-asset-kind="ip"]').count()) === 2, 'archive: two IP character tiles');
    await scrollThrough(page);
    const images = await allImagesLoaded(page);
    check(images.length === 8 && images.every((image) => image.ok), 'archive: all eight poster/image tiles load');
    const initialCount = (await page.locator('[data-archive-count]').innerText()).replace(/\s+/g, ' ').toLowerCase();
    check(initialCount === '08 / 08 items', 'archive: live count starts at 08 / 08 items', initialCount);
    check((await page.locator('[data-type-filter]').count()) === 4 && (await page.locator('[data-collection-filter]').count()) === 5, 'archive: type and field collection filter groups render');
    check((await page.locator('.archive-tile[data-collection="product"]').count()) === 2 && (await page.locator('.archive-tile[data-collection="motion"]').count()) === 2, 'archive: tiles expose their field collection ids');

    await page.locator('[data-type-filter="motion"]').click();
    await settle(page);
    check((await page.locator('.archive-group:visible').count()) === 1 && (await page.locator('.archive-group:visible').getAttribute('data-kind')) === 'motion', 'archive: Motion filter leaves only the motion group');
    check((await page.locator('[data-archive-count]').innerText()).replace(/\s+/g, ' ').toLowerCase() === '02 / 08 items', 'archive: filtered count updates to 02 / 08 items');
    check(new URL(page.url()).searchParams.get('type') === 'motion', 'archive: filter writes ?type=motion');
    await go(page, '/archive/?type=motion');
    check((await page.locator('.archive-group:visible').count()) === 1 && (await page.locator('[data-type-filter="motion"]').getAttribute('aria-pressed')) === 'true', 'archive: ?type=motion restores filter on reload');
    await page.locator('[data-type-filter="all"]').click();
    await settle(page);
    check((await page.locator('.archive-group:visible').count()) === 3, 'archive: All restores all three groups');

    await page.locator('.archive-tile[data-asset-id="image-01"]').click();
    await page.waitForSelector('#archive-dialog[open]');
    await settle(page);
    check((await page.locator('#lightbox-title').innerText()) === '[ IMAGE 01 TITLE ]', 'archive: lightbox opens image-01 with its title');
    check((await page.locator('[data-lightbox-media] img').count()) === 1, 'archive: lightbox renders an image element');
    check((await page.locator('.lightbox-meta > div').count()) === 8, 'archive: image metadata lists collection, medium, year, added, size, tools, origin and license');
    const metaLabels = (await page.locator('.lightbox-meta dt').allInnerTexts()).map((text) => text.trim().toLowerCase());
    check(metaLabels.join('|') === 'collection|medium|year|added|size|tools & process|origin & ownership|usage & licensing', 'archive: lightbox meta labels include the new archive fields', metaLabels);
    check((await page.locator('.lightbox-palette').isHidden()), 'archive: palette block is hidden for non-IP assets');
    check(new URL(page.url()).hash === '#image-01', 'archive: lightbox syncs #image-01 in the URL');
    check((await page.evaluate(() => document.documentElement.style.overflow)) === 'hidden', 'archive: lightbox locks background scroll');
    check(await page.locator('[data-lightbox-close]').evaluate((el) => el === document.activeElement || Boolean(el.closest('dialog')?.contains(document.activeElement))), 'archive: focus enters the open dialog');
    await page.keyboard.press('ArrowRight');
    await settle(page, 450);
    check((await page.locator('#lightbox-title').innerText()) === '[ IMAGE 02 TITLE ]' && new URL(page.url()).hash === '#image-02', 'archive: ArrowRight steps to image-02 and updates hash');
    await page.locator('.lightbox-arrows [data-lightbox-prev]').click();
    await settle(page, 450);
    check((await page.locator('#lightbox-title').innerText()) === '[ IMAGE 01 TITLE ]', 'archive: previous button steps back to image-01');
    await page.locator('[data-lightbox-close]').click();
    await page.waitForFunction(() => !document.querySelector('#archive-dialog[open]'));
    await settle(page);
    check(new URL(page.url()).hash === '' && (await page.evaluate(() => document.documentElement.style.overflow)) === '', 'archive: closing lightbox clears hash and unlocks scroll');
    const focusReturned = await page.evaluate(() => document.activeElement?.getAttribute('data-asset-id'));
    check(focusReturned === 'image-01', 'archive: focus returns to the activating tile', focusReturned);

    await freshGo(page, '/archive/#video-01');
    await page.waitForSelector('#archive-dialog[open]');
    await settle(page, 500);
    const video = await page.evaluate(() => {
      const el = document.querySelector('#archive-dialog video');
      if (!el) return null;
      return { controls: el.controls, preload: el.preload, playsInline: el.playsInline, paused: el.paused, src: el.getAttribute('src'), poster: el.getAttribute('poster') };
    });
    check(Boolean(video) && video.controls === true && video.preload === 'metadata' && video.paused === true, 'archive: deep link opens video-01 without autoplay', video);
    check(Boolean(video) && /video-loop-01\.mp4$/.test(video.src) && /video-poster-01\.svg$/.test(video.poster), 'archive: video has local MP4 source and SVG poster');
    check((await page.locator('.lightbox-meta > div').count()) === 9 && (await page.locator('[data-lightbox-tip]').isVisible()), 'archive: video metadata adds duration and playback tip');
    const mediaReady = await page.waitForFunction(() => {
      const player = document.querySelector('#archive-dialog video');
      return player && player.readyState >= 1 && Number.isFinite(player.duration) && player.duration > 5;
    }, null, { timeout: 7000 }).then(() => true).catch(() => false);
    check(mediaReady, 'archive: demo MP4 decodes metadata with a >5s duration');
    await page.locator('[data-lightbox-close]').click();
    await page.waitForFunction(() => !document.querySelector('#archive-dialog[open]'));

    await freshGo(page, '/archive/#ip-01');
    await page.waitForSelector('#archive-dialog[open]');
    await settle(page);
    check((await page.locator('.lightbox-palette').isVisible()) && (await page.locator('.lightbox-palette li').count()) === 4, 'archive: deep link to IP asset shows a four-swatch palette');
    check((await page.locator('[data-lightbox-kind]').innerText()).trim().toLowerCase() === 'ip characters', 'archive: IP lightbox labels category without duplicate kind');
    const swatches = await page.locator('.lightbox-palette code').allInnerTexts();
    check(swatches.every((hex) => /^#[0-9a-f]{6}$/i.test(hex)), 'archive: palette swatches expose valid hex codes', swatches);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#archive-dialog[open]'));

    await go(page, '/archive/');
    await page.locator('[data-collection-filter="brand"]').click();
    await settle(page);
    check((await page.locator('.archive-group:visible').count()) === 1 && (await page.locator('.archive-group:visible').getAttribute('data-kind')) === 'ip', 'archive: field collection filter isolates the brand IP group');
    check((await page.locator('.archive-tile:visible').count()) === 2 && (await page.locator('[data-archive-count]').innerText()).replace(/\s+/g, ' ').toLowerCase() === '02 / 08 items', 'archive: field collection filter shows 02 / 08 items');
    check(new URL(page.url()).searchParams.get('collection') === 'brand' && (await page.locator('[data-collection-filter="brand"]').getAttribute('aria-pressed')) === 'true', 'archive: field collection filter syncs ?collection=brand and aria-pressed');
    await go(page, '/archive/?type=ip&collection=brand');
    check((await page.locator('.archive-tile:visible').count()) === 2 && (await page.locator('[data-type-filter="ip"]').getAttribute('aria-pressed')) === 'true' && (await page.locator('[data-collection-filter="brand"]').getAttribute('aria-pressed')) === 'true', 'archive: combined URL restores both filters');
    await go(page, '/archive/?type=ip&collection=product');
    check((await page.locator('.archive-group:visible').count()) === 0 && (await page.locator('.archive-tile:visible').count()) === 0 && (await page.locator('[data-archive-empty]').isVisible()), 'archive: empty filter combination shows the empty state');
    check((await page.locator('[data-archive-count]').innerText()).replace(/\s+/g, ' ').toLowerCase() === '00 / 08 items', 'archive: empty filter combination count reads 00 / 08 items');
    check(new URL(page.url()).searchParams.get('type') === 'ip' && new URL(page.url()).searchParams.get('collection') === 'product', 'archive: empty filter combination keeps both URL params');
    await page.locator('[data-collection-filter="all"]').click();
    await settle(page);
    check((await page.locator('.archive-tile:visible').count()) === 2 && !new URL(page.url()).searchParams.has('collection') && new URL(page.url()).searchParams.get('type') === 'ip', 'archive: resetting collection keeps the media type filter');
    await page.locator('[data-type-filter="all"]').click();
    await settle(page);
    check((await page.locator('.archive-tile:visible').count()) === 8 && new URL(page.url()).search === '', 'archive: resetting both groups restores all eight tiles and clears the URL');
  });

  await group('about', async () => {
    await go(page, '/about/');
    check((await page.locator('h1').innerText()).startsWith('[ About me'), 'about: H1 uses the placeholder headline');
    const ids = ['story', 'principles', 'capabilities', 'collaboration', 'now', 'experience', 'education', 'recognition', 'beyond'];
    const sectionIds = await page.locator('.about-section').evaluateAll((sections) => sections.map((section) => section.id));
    check(sectionIds.join('|') === ids.join('|'), 'about: nine anchored sections in the integrated order', sectionIds);
    check((await page.locator('.about-hero__actions a.btn--primary').getAttribute('href')) === '/collaborate/', 'about: hero primary action leads to collaboration');
    check((await page.locator('#collaboration .collab-summary-list li').count()) === 4, 'about: collaboration section previews four engagement types');
    check((await page.locator('#collaboration a.btn--primary').getAttribute('href')) === '/collaborate/', 'about: collaboration section links to the full guide');
    check((await page.locator('.principle-card').count()) === 4, 'about: four principles render');
    check((await page.locator('.capability-col').count()) === 3, 'about: three capability groups render');
    check((await page.locator('.capability-item').count()) === 11, 'about: eleven capability rows render');
    check((await page.locator('.exp-card').count()) === 4, 'about: four experience cards render');
    check((await page.locator('.edu-item').count()) === 2, 'about: two education entries render');
    check((await page.locator('.recognition-table tbody tr').count()) === 9, 'about: all nine recognition rows visible');
    check((await page.locator('.now-item').count()) === 4, 'about: four Now items render');
    const headers = (await page.locator('.recognition-table th').allInnerTexts()).map((text) => text.trim().toLowerCase());
    check(headers.includes('type') && headers.includes('context / note'), 'about: recognition table headers are Type and Context / note', headers);
    check((await page.locator('main details').count()) === 0, 'about: no hidden accordions');
    const firstPrincipleLink = await page.locator('.principle-card a').first().getAttribute('href');
    check(firstPrincipleLink === '/work/project-01/', 'about: principle evidence links to a case study', firstPrincipleLink);
    check((await page.locator('.about-hero__actions a[download]').getAttribute('href')) === '/cv/placeholder-cv.pdf', 'about: CV download points to the placeholder PDF');
    check((await page.locator('.contact-cta .btn--primary').getAttribute('href')) === '/collaborate/', 'about: closing CTA leads to collaboration');
    await scrollThrough(page);
    const images = await allImagesLoaded(page);
    check(images.length === 1 && images[0].ok, 'about: portrait/avatar loads');
    await page.emulateMedia({ media: 'print' });
    await settle(page);
    const printStyles = await page.evaluate(() => {
      const display = (selector) => getComputedStyle(document.querySelector(selector)).display;
      return {
        header: display('.site-header'),
        footer: display('.site-footer'),
        cta: display('.contact-cta'),
        capabilities: display('#capabilities'),
        body: getComputedStyle(document.body).backgroundColor,
      };
    });
    check(printStyles.header === 'none' && printStyles.footer === 'none' && printStyles.cta === 'none', 'about: print styles hide chrome and contact CTA', printStyles);
    check(printStyles.capabilities !== 'none' && printStyles.body === 'rgb(255, 255, 255)', 'about: print styles keep content and force white paper', printStyles);
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  });

  await group('contact-form', async () => {
    await go(page, '/contact/');
    await waitForIsland(page);
    const formAttrs = await page.locator('.contact-form').evaluate((form) => ({ action: form.getAttribute('action'), method: form.getAttribute('method'), enctype: form.getAttribute('enctype') }));
    check(formAttrs.action === 'mailto:your.name@example.com' && formAttrs.method === 'post' && formAttrs.enctype === 'text/plain', 'contact: form carries a no-JS mailto fallback', formAttrs);
    check((await page.locator('.contact-form .topic-chip').count()) === 4, 'contact: four topic choices render');
    const enTopics = await page.locator('.contact-form .topic-chip').allInnerTexts();
    check(enTopics.some((text) => text.includes('Commission & licensing')) && enTopics.some((text) => text.includes('Project collaboration')), 'contact: topic labels use collaboration-oriented wording', enTopics.map((text) => text.replace(/\s+/g, ' ')));
    check((await page.locator('.contact-collab-note a').getAttribute('href')) === '/collaborate/', 'contact: aside links to the collaboration page');
    check((await page.locator('.contact-form [name="website"]').count()) === 1, 'contact: honeypot field exists');
    await page.locator('.contact-form button[type="submit"]').click();
    await settle(page);
    const errorCount = await page.locator('.contact-form .field-error').count();
    const summary = await page.locator('.form-summary').innerText().catch(() => '');
    const activeId = await page.evaluate(() => document.activeElement?.id);
    check(errorCount === 4 && summary.includes('fields still need attention') && activeId === 'contact-name', 'contact: empty submit shows 4 inline errors, summary and focuses name', { errorCount, activeId });
    check((await page.locator('#contact-name').getAttribute('aria-invalid')) === 'true' && (await page.locator('#contact-name').getAttribute('aria-describedby')) === 'contact-name-error', 'contact: invalid name is wired with aria-invalid and aria-describedby');

    await page.route('**/api/contact', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, delivered: true }) }));
    await page.fill('#contact-name', 'Ada Lovelace');
    await page.fill('#contact-email', 'ada@example.org');
    await page.locator('.topic-chip', { hasText: 'Project collaboration' }).click();
    await page.fill('#contact-message', 'I would like to discuss a product redesign for our team next quarter.');
    await page.locator('.consent-label').click();
    check((await page.locator('.field-error').count()) === 0, 'contact: live validation clears errors as fields become valid');
    await page.locator('.contact-form button[type="submit"]').click();
    await page.waitForSelector('.form-result', { timeout: 8000 });
    const successTitle = await page.locator('.form-result h2').innerText();
    check(successTitle === 'Message received.' && (await page.locator('.result-email').innerText()) === 'your.name@example.com', 'contact: successful API response renders the received state', successTitle);
    await page.locator('.form-result button').click();
    await page.waitForSelector('.contact-form');
    check((await page.locator('#contact-name').inputValue()) === '', 'contact: Send another message resets the form');
    await waitForIsland(page);
    await page.unroute('**/api/contact');

    await page.route('**/api/contact', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, code: 'MAIL_NOT_CONFIGURED' }) }));
    await page.fill('#contact-name', 'Ada Lovelace');
    await page.fill('#contact-email', 'ada@example.org');
    await page.fill('#contact-message', 'Fallback path: this message should become a ready email draft.');
    await page.locator('.consent-label').click();
    await page.locator('.contact-form button[type="submit"]').click();
    await page.waitForSelector('.form-result', { timeout: 8000 });
    const fallbackTitle = await page.locator('.form-result h2').innerText();
    const fallbackHref = await page.locator('.form-result a.btn').getAttribute('href');
    check(fallbackTitle === 'Your email draft is ready.' && fallbackHref.startsWith('mailto:your.name@example.com?subject='), 'contact: 503 falls back to a prefilled mailto draft', { fallbackTitle, fallbackHref: fallbackHref?.slice(0, 52) });
    check(fallbackHref.includes('Fallback%20path') && page.url().includes('/contact/'), 'contact: fallback draft contains the message and stays on the page');
    await page.unroute('**/api/contact');

    await page.reload({ waitUntil: 'networkidle' });
    await waitForIsland(page);
    await page.route('**/api/contact', (route) => route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ ok: false, code: 'RATE_LIMITED' }) }));
    await page.fill('#contact-name', 'Ada Lovelace');
    await page.fill('#contact-email', 'ada@example.org');
    await page.fill('#contact-message', 'Rate limited path: this message should surface the server error.');
    await page.locator('.consent-label').click();
    await page.locator('.contact-form button[type="submit"]').click();
    await page.waitForSelector('.form-alert', { timeout: 8000 });
    const alertText = await page.locator('.form-alert').innerText();
    check(alertText.includes('The message could not be sent.'), 'contact: RATE_LIMITED shows the error alert', alertText.replace(/\s+/g, ' ').slice(0, 80));
    await page.unroute('**/api/contact');

    await page.reload({ waitUntil: 'networkidle' });
    await waitForIsland(page);
    await page.route('**/api/contact', (route) => route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ ok: false, code: 'VALIDATION', errors: { name: 'name_required' } }) }));
    await page.fill('#contact-name', 'Ada Lovelace');
    await page.fill('#contact-email', 'ada@example.org');
    await page.fill('#contact-message', 'Server validation path: this message should show the returned field error.');
    await page.locator('.consent-label').click();
    await page.locator('.contact-form button[type="submit"]').click();
    await page.waitForSelector('#contact-name-error', { timeout: 8000 });
    const serverError = await page.locator('#contact-name-error').innerText();
    check(serverError === 'Please enter your name.' && (await page.evaluate(() => document.activeElement?.id)) === 'contact-name', 'contact: 400 field errors map back to the input', serverError);
    await page.unroute('**/api/contact');

    await page.reload({ waitUntil: 'networkidle' });
    await waitForIsland(page);
    await page.locator('.contact-email-card [data-copy-email]').click();
    await settle(page);
    const statusText = await page.locator('.site-status').innerText();
    const copied = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    check((statusText === 'Email copied' || statusText.includes('Could not copy')) && (copied === 'your.name@example.com' || statusText.includes('Could not copy')), 'contact: copy-email writes the address or reports a fallback', statusText);
    const beforeSocial = page.url();
    await page.locator('.social-list a').first().click();
    await settle(page);
    const socialToast = await page.locator('.site-status').innerText();
    check(page.url() === beforeSocial && socialToast.includes('Placeholder link'), 'contact: placeholder social link is intercepted with an explanation', socialToast.slice(0, 60));
  });

  await group('collections-collaborate', async () => {
    await go(page, '/collaborate/');
    check((await page.locator('h1').innerText()).includes('useful together'), 'collaborate: H1 renders the collaboration title');
    check((await page.locator('.engage-card').count()) === 4, 'collaborate: four engagement types render');
    check((await page.locator('.process-step').count()) === 4, 'collaborate: four process steps render');
    check((await page.locator('.collaborate-checklist li').count()) === 4, 'collaborate: four preparation checklist items render');
    check((await page.locator('.faq-item').count()) === 4, 'collaborate: four FAQ entries render');
    check((await page.locator('details').count()) === 0 && (await page.locator('astro-island').count()) === 0, 'collaborate: content is fully visible with no accordions or React islands');
    check((await page.locator('.contact-cta .btn--primary').getAttribute('href')) === '/contact/', 'collaborate: primary CTA leads to contact');
    check((await page.locator('.footer-col a[href="/collaborate/"]').count()) >= 1, 'collaborate: footer navigation exposes the collaboration page');
    check(await noHorizontalOverflow(page), 'collaborate: no horizontal overflow at 1440px');

    await go(page, '/zh/collaborate/');
    check((await page.getAttribute('html', 'lang')) === 'zh-CN' && (await page.locator('h1').innerText()).includes('一起把想法'), 'zh collaborate: Chinese title and lang render');
    check((await page.locator('.engage-card').count()) === 4 && (await page.locator('.faq-item').count()) === 4, 'zh collaborate: four engagements and four FAQs render');
    check((await page.locator('.contact-cta .btn--primary').getAttribute('href')) === '/zh/contact/', 'zh collaborate: primary CTA leads to Chinese contact');

    const collections = [['product', 2], ['web', 2], ['brand', 1], ['motion', 1]];
    for (const [prefix, lang] of [['', 'en'], ['/zh', 'zh-CN']]) {
      for (const [id, expectedWorks] of collections) {
        const route = `${prefix}/collections/${id}/`;
        await go(page, route);
        check((await page.getAttribute('html', 'lang')) === lang && (await page.locator('h1').innerText()).includes('['), `collection ${route}: localized placeholder H1 renders`);
        check((await page.locator('.work-card').count()) === expectedWorks, `collection ${route}: shows ${expectedWorks} projects in this field`);
        check((await page.locator('.collection-archive-card').count()) === 2, `collection ${route}: shows two archive picks`);
        check((await page.locator('.collection-archive-card').first().getAttribute('href')).startsWith(`${prefix}/archive/#`), `collection ${route}: archive pick links to the archive viewer hash`);
        check((await page.locator('.collection-strip--other .collection-card').count()) === 3, `collection ${route}: cross-links the other three field collections`);
        check((await page.locator('.collection-cta .btn--primary').getAttribute('href')) === `${prefix}/collaborate/`, `collection ${route}: CTA leads to the collaboration page`);
        check((await page.locator('astro-island').count()) === 0, `collection ${route}: static page mounts no React island`);
        check(await noHorizontalOverflow(page), `collection ${route}: no horizontal overflow at 1440px`);
      }
    }
  });

  /* =====================================================================
     B. PALETTE PERSISTENCE, REDUCED MOTION, LEGACY HASHES, LOCALES, 404
     ===================================================================== */
  await group('palette-preferences', async () => {
    await go(page, '/');
    await page.locator('.footer-preferences [data-mood-option="porcelain"]').click();
    await settle(page, 200);
    let state = await page.evaluate(() => ({
      mood: document.documentElement.dataset.mood,
      bg: getComputedStyle(document.body).backgroundColor,
      meta: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
      stored: localStorage.getItem('prism:mood'),
      pressed: document.querySelector('.footer-preferences [data-mood-option="porcelain"]')?.getAttribute('aria-pressed'),
      otherPressed: document.querySelector('.footer-preferences [data-mood-option="oat"]')?.getAttribute('aria-pressed'),
    }));
    check(state.mood === 'porcelain' && state.bg === 'rgb(241, 250, 255)' && state.meta === '#F1FAFF', 'palette: Lagoon Halo switches the glass canvas and theme-color', state);
    check(state.stored === 'porcelain' && state.pressed === 'true' && state.otherPressed === 'false', 'palette: selection persists locally and updates aria-pressed');
    await page.reload({ waitUntil: 'networkidle' });
    state = await page.evaluate(() => ({ mood: document.documentElement.dataset.mood, bg: getComputedStyle(document.body).backgroundColor }));
    check(state.mood === 'porcelain' && state.bg === 'rgb(241, 250, 255)', 'palette: Lagoon Halo survives reload', state);
    await page.locator('.footer-preferences [data-mood-option="clay"]').click();
    await settle(page, 200);
    state = await page.evaluate(() => ({
      mood: document.documentElement.dataset.mood,
      bg: getComputedStyle(document.body).backgroundColor,
      meta: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
      stored: localStorage.getItem('prism:mood'),
    }));
    check(state.mood === 'clay' && state.bg === 'rgb(255, 247, 241)' && state.meta === '#FFF7F1' && state.stored === 'clay', 'palette: Sunset Bloom switches and persists', state);
    await page.locator('.footer-preferences [data-mood-option="oat"]').click();
    await settle(page, 200);
    check((await page.evaluate(() => document.documentElement.dataset.mood)) === 'oat' && (await page.evaluate(() => localStorage.getItem('prism:mood'))) === 'oat', 'palette: Prism Halo restores the default');

    const pre = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await pre.addInitScript(() => {
      try { localStorage.setItem('prism:mood', 'clay'); } catch { /* ignore */ }
    });
    const prePage = await pre.newPage();
    attach(prePage, 'preload-palette');
    await go(prePage, '/');
    const early = await prePage.evaluate(() => ({ mood: document.documentElement.dataset.mood, meta: document.querySelector('meta[name="theme-color"]')?.getAttribute('content') }));
    check(early.mood === 'clay' && early.meta === '#FFF7F1', 'palette: stored Sunset Bloom is applied before first paint via head script', early);
    const paletteTexts = await prePage.locator('.footer-preferences .palette-option').allInnerTexts();
    const paletteJoined = paletteTexts.map((text) => text.replace(/\s+/g, ' '));
    check(paletteTexts.length === 3 && ['Prism Halo', 'Lagoon Halo', 'Sunset Bloom'].every((name) => paletteTexts.some((text) => text.includes(name))) && ['棱镜', '潟湖', '霞光'].every((word) => paletteTexts.some((text) => text.includes(word))), 'palette: three luminous glass atmospheres carry English and Chinese accent labels', paletteJoined);
    await pre.close();
  });

  await group('glass-and-motion', async () => {
    const motionCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const gp = await motionCtx.newPage();
    attach(gp, 'glass-motion');
    await go(gp, '/');
    await gp.mouse.move(1120, 340);
    await gp.waitForTimeout(250);
    const pointer = await gp.evaluate(() => ({
      x: document.documentElement.style.getPropertyValue('--pointer-x'),
      y: document.documentElement.style.getPropertyValue('--pointer-y'),
      has: document.documentElement.classList.contains('has-pointer'),
      spotlight: parseFloat(getComputedStyle(document.querySelector('.ambient__spotlight')).opacity),
      tilt: getComputedStyle(document.querySelector('.hero-prism')).transform,
    }));
    check(pointer.has && Number.isFinite(parseFloat(pointer.x)) && parseFloat(pointer.x) > 0 && parseFloat(pointer.y) < 0, 'glass motion: pointer coordinates update the ambient light', pointer);
    check(pointer.spotlight > 0.1 && pointer.tilt !== 'none' && pointer.tilt !== 'matrix(1, 0, 0, 1, 0, 0)', 'glass motion: spotlight and hero prism respond to the pointer', { spotlight: pointer.spotlight, tilt: pointer.tilt.slice(0, 48) });
    await gp.locator('.hero__actions .btn--primary').scrollIntoViewIfNeeded();
    await gp.waitForTimeout(260);
    const magBox = await gp.locator('.hero__actions .btn--primary').boundingBox();
    await gp.mouse.move(magBox.x + magBox.width / 2 + 12, magBox.y + magBox.height / 2 + 3);
    await gp.waitForTimeout(260);
    const magnetic = await gp.locator('.hero__actions .btn--primary').evaluate((el) => ({
      x: el.style.getPropertyValue('--mag-x'),
      y: el.style.getPropertyValue('--mag-y'),
    }));
    check(magnetic.x !== '' && magnetic.y !== '' && Number.isFinite(parseFloat(magnetic.x)) && Number.isFinite(parseFloat(magnetic.y)), 'glass motion: primary buttons pull magnetically toward the pointer', magnetic);
    await gp.locator('.featured-row').first().scrollIntoViewIfNeeded();
    await gp.waitForTimeout(320);
    const cardBox = await gp.locator('.featured-row').first().boundingBox();
    await gp.mouse.move(cardBox.x + cardBox.width * 0.72, cardBox.y + cardBox.height * 0.32);
    await gp.waitForTimeout(320);
    const hoverCard = await gp.locator('.featured-row').first().evaluate((el) => ({
      x: el.style.getPropertyValue('--card-x'),
      y: el.style.getPropertyValue('--card-y'),
      tiltX: el.style.getPropertyValue('--tilt-x'),
      tiltY: el.style.getPropertyValue('--tilt-y'),
    }));
    check(hoverCard.x !== '' && hoverCard.y !== '' && hoverCard.tiltX !== '' && hoverCard.tiltY !== '', 'glass motion: hovered glass cards track the pointer for sheen and subtle tilt', hoverCard);
    await gp.evaluate(() => window.scrollTo({ top: 640, behavior: 'instant' }));
    await gp.waitForTimeout(450);
    const scrolled = await gp.evaluate(() => {
      const header = document.querySelector('.site-header');
      const layer = getComputedStyle(document.querySelector('.ambient__layer'));
      return { scrolled: header.classList.contains('is-scrolled'), translate: layer.translate };
    });
    check(scrolled.scrolled, 'glass motion: the header deepens its glass state after scrolling', scrolled);
    check(scrolled.translate !== 'none' && scrolled.translate !== '0px' && /-?\d/.test(scrolled.translate), 'glass motion: ambient aurora layers parallax with page scroll', scrolled.translate);
    await gp.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await gp.waitForTimeout(350);
    check(!(await gp.locator('.site-header').evaluate((el) => el.classList.contains('is-scrolled'))), 'glass motion: header returns to its resting glass state at the top');
    const entrance = await gp.evaluate(() => {
      const name = getComputedStyle(document.querySelector('.hero__name'));
      return { animation: name.animationName, visible: document.querySelector('.hero__name').getBoundingClientRect().height > 0 };
    });
    await gp.waitForTimeout(900);
    const entranceEnd = await gp.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.hero__name')).opacity));
    check(entrance.animation.includes('riseIn') && entrance.visible && entranceEnd > 0.99, 'glass motion: hero content rises in and settles fully opaque', { animation: entrance.animation, end: entranceEnd });
    await gp.evaluate(() => document.querySelector('.evidence-proof').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await gp.waitForTimeout(850);
    const reveal = await gp.evaluate(() => {
      const el = document.querySelector('.evidence-proof');
      const style = getComputedStyle(el);
      return { revealed: el.dataset.revealed, opacity: parseFloat(style.opacity), text: el.textContent.trim().length };
    });
    check(reveal.revealed === 'true' && reveal.opacity >= 0.97 && reveal.text > 0, 'glass motion: scroll reveal settles visible without hiding content', reveal);
    await go(gp, '/work/');
    const workGlass = await gp.locator('.work-card').first().evaluate((el) => {
      const style = getComputedStyle(el);
      return { backdrop: style.backdropFilter, radius: parseFloat(style.borderTopLeftRadius), bg: style.backgroundImage, shadow: style.boxShadow };
    });
    check(/blur\(22px\)/.test(workGlass.backdrop) && workGlass.radius >= 20 && /linear-gradient/.test(workGlass.bg) && /inset/.test(workGlass.shadow), 'glass motion: work cards use thick frosted glass surfaces', { backdrop: workGlass.backdrop, radius: workGlass.radius });
    await go(gp, '/contact/');
    const panelGlass = await gp.locator('.contact-panel').evaluate((el) => {
      const style = getComputedStyle(el);
      return { backdrop: style.backdropFilter || style.webkitBackdropFilter, bg: style.backgroundImage };
    });
    check(/blur\(22px\)/.test(panelGlass.backdrop) && /linear-gradient/.test(panelGlass.bg), 'glass motion: the contact panel uses thick frosted glass', panelGlass);
    await motionCtx.close();
  });

  await group('legacy-hashes', async () => {
    const cases = [
      ['/#work', '/work/'],
      ['/#vault', '/archive/'],
      ['/#about', '/about/'],
      ['/#honors', '/about/#recognition'],
      ['/#journey', '/about/#experience'],
      ['/#contact', '/contact/'],
      ['/zh/#work', '/zh/work/'],
      ['/zh/#honors', '/zh/about/#recognition'],
    ];
    for (const [source, expected] of cases) {
      await freshGo(page, source);
      await page.waitForURL((target) => `${target.pathname}${target.hash}` === expected, { timeout: 8000 }).catch(() => {});
      const actual = await page.evaluate(() => `${location.pathname}${location.hash}`);
      check(actual === expected, `legacy: ${source} → ${expected}`, actual);
    }
    await go(page, '/');
    await page.evaluate(() => { location.hash = '#vault'; });
    await page.waitForURL((target) => target.pathname === '/archive/', { timeout: 8000 }).catch(() => {});
    check(new URL(page.url()).pathname === '/archive/', 'legacy: in-page hashchange on home also redirects');
  });

  await group('chinese-locale', async () => {
    await go(page, '/zh/');
    check((await page.getAttribute('html', 'lang')) === 'zh-CN', 'zh home: html lang is zh-CN');
    check((await page.locator('h1').innerText()).includes('你的名字'), 'zh home: H1 uses the Chinese placeholder name');
    check((await page.locator('.site-nav .nav-link').allInnerTexts()).join('|') === '作品|归档|关于', 'zh home: Chinese navigation labels');
    check((await page.locator('.locale-link').innerText()) === 'EN', 'zh home: language switch offers EN');
    const zhCta = await page.locator('.contact-cta h2').innerText();
    check(/[\u4e00-\u9fff]/.test(zhCta) && !/Have a problem/.test(zhCta), 'zh home: closing CTA copy is localised', zhCta);
    await scrollThrough(page);
    const zhImages = await allImagesLoaded(page);
    check(zhImages.length >= 7 && zhImages.every((image) => image.ok), 'zh home: lazy images load');
    check(await page.locator('.header-cta').evaluate((el) => getComputedStyle(el).whiteSpace === 'nowrap'), 'zh home: header CTA stays on one line');

    await go(page, '/zh/work/');
    check((await page.locator('h1').innerText()).includes('案例'), 'zh work: Chinese H1 renders');
    await page.locator('[data-filter="web"]').click();
    await settle(page);
    check((await page.locator('.work-card:visible').count()) === 2 && new URL(page.url()).searchParams.get('category') === 'web', 'zh work: Web filter shows 2 projects and syncs URL');
    check((await page.locator('[data-filter="web"]').innerText()).replace(/\s+/g, ' ').startsWith('网站与应用'), 'zh work: filter label is localised');

    await go(page, '/zh/work/project-01/');
    check((await page.locator('h1').innerText()) === '[ 项目 01 名称 ]', 'zh case: Chinese project title renders');
    check((await page.locator('.decision-card').count()) === 3, 'zh case: flagship decisions render');
    check((await page.locator('.locale-link').getAttribute('href')) === '/work/project-01/', 'zh case: language switch returns to the English case');
    const zhToc = await page.locator('.case-toc h2').innerText();
    check(zhToc.trim().length > 0 && /[\u4e00-\u9fff]/.test(zhToc), 'zh case: table of contents heading is Chinese', zhToc);

    await go(page, '/zh/archive/');
    await page.locator('.archive-tile[data-asset-id="ip-01"]').click();
    await page.waitForSelector('#archive-dialog[open]');
    await settle(page);
    const zhTitle = await page.locator('#lightbox-title').innerText();
    check(zhTitle.includes('IP') && zhTitle.includes('名称'), 'zh archive: IP lightbox title is localised', zhTitle);
    check((await page.locator('.lightbox-meta dt').allInnerTexts()).join('|') === '所属合集|媒介|年份|收录时间|尺寸|工具与流程|来源与归属|使用与授权', 'zh archive: lightbox meta labels are Chinese');
    check((await page.locator('[data-lightbox-close]').getAttribute('aria-label')) === '关闭资产查看', 'zh archive: close button label is Chinese');
    await page.locator('[data-lightbox-close]').click();

    await go(page, '/zh/about/');
    check((await page.locator('h1').innerText()).startsWith('[ 关于我'), 'zh about: Chinese placeholder headline renders');
    check((await page.locator('.recognition-table th').allInnerTexts()).map((text) => text.trim()).includes('类型'), 'zh about: recognition table headers localised');
    check((await page.locator('.section-head, .about-section').count()) >= 8, 'zh about: eight content sections present');

    await go(page, '/zh/contact/');
    await waitForIsland(page);
    check((await page.locator('h1').innerText()) === '开始一次交流。', 'zh contact: Chinese H1 renders');
    check((await page.locator('.contact-form label[for="contact-name"]').innerText()).includes('姓名'), 'zh contact: form labels localised');
    await page.locator('.contact-form button[type="submit"]').click();
    await settle(page);
    check((await page.locator('.field-error').count()) === 4, 'zh contact: client validation shows four Chinese errors');
    const zhError = await page.locator('#contact-name-error').innerText();
    check(/[\u4e00-\u9fff]/.test(zhError), 'zh contact: validation message is Chinese', zhError);

    await go(page, '/zh/privacy/');
    check((await page.locator('h1').innerText()) === '隐私与本地偏好', 'zh privacy: title localised');

    await go(page, '/about/');
    check((await page.locator('.locale-link').getAttribute('href')) === '/zh/about/', 'locale switch: /about/ links to /zh/about/');
    await page.locator('.locale-link').click();
    await page.waitForURL((target) => target.pathname === '/zh/about/');
    check((await page.getAttribute('html', 'lang')) === 'zh-CN', 'locale switch: clicking EN/中文 navigates to the Chinese mirror');
  });

  await group('not-found', async () => {
    await go(page, '/404.html');
    check((await page.locator('h1').innerText()) === 'This page has moved off the desk.', '404: custom page renders');
    check((await page.locator('meta[name="robots"]').getAttribute('content')) === 'noindex,follow', '404: page is noindex,follow');
    check((await page.locator('.not-found__actions a').count()) === 3, '404: home / work / contact recovery links');
    await go(page, '/zh/404/');
    check((await page.locator('h1').innerText()) === '这一页已经离开桌面了。' && (await page.getAttribute('html', 'lang')) === 'zh-CN', 'zh 404: Chinese custom page renders');
    const response = await page.goto(url('definitely-missing/'), { waitUntil: 'domcontentloaded' });
    check(response?.status() === 404 && (await page.locator('h1').innerText()).includes('moved off the desk'), '404: unknown path returns HTTP 404 with custom page', response?.status());
  });

  await group('reduced-motion', async () => {
    const reduced = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const rp = await reduced.newPage();
    attach(rp, 'reduced');
    await go(rp, '/');
    await rp.mouse.move(640, 400);
    await rp.waitForTimeout(120);
    const state = await rp.evaluate(() => ({
      matches: matchMedia('(prefers-reduced-motion: reduce)').matches,
      scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
      buttonTransition: getComputedStyle(document.querySelector('.btn--primary')).transitionDuration,
      imageTransition: getComputedStyle(document.querySelector('.featured-media img')).transitionDuration,
      orbAnimation: getComputedStyle(document.querySelector('.ambient__orb--1')).animationName,
      spotlight: getComputedStyle(document.querySelector('.ambient__spotlight')).display,
      pointerX: document.documentElement.style.getPropertyValue('--pointer-x'),
      hasPointer: document.documentElement.classList.contains('has-pointer'),
      revealAnimation: getComputedStyle(document.querySelector('.evidence-proof')).animationName,
    }));
    check(state.matches === true && state.scrollBehavior === 'auto', 'reduced motion: smooth scrolling is disabled', state);
    const seconds = (value) => Math.max(...value.split(',').map((part) => parseFloat(part) * (part.includes('ms') ? 0.001 : 1)));
    check(seconds(state.buttonTransition) <= 0.001 && seconds(state.imageTransition) <= 0.001, 'reduced motion: transition durations collapse to ~0', state.buttonTransition);
    check(state.orbAnimation === 'none' && state.revealAnimation === 'none' && state.spotlight === 'none', 'reduced motion: ambient drift, scroll reveal and spotlight are switched off', state);
    check(state.pointerX === '' && state.hasPointer === false, 'reduced motion: pointer tracking is disabled', { pointerX: state.pointerX, hasPointer: state.hasPointer });
    check((await rp.locator('.featured-title').first().isVisible()) && (await rp.locator('.featured-row').count()) === 3, 'reduced motion: all content remains visible without animation');
    await reduced.close();
  });

  await desktop.close();

  /* =====================================================================
     C. MOBILE 390×844 (touch, DPR 2)
     ===================================================================== */
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const mp = await mobile.newPage();
  attach(mp, 'mobile');

  await group('mobile-home-menu', async () => {
    await go(mp, '/');
    check(await noHorizontalOverflow(mp), 'mobile home: no horizontal overflow');
    const touchPointer = await mp.evaluate(() => ({
      fine: matchMedia('(hover: hover) and (pointer: fine)').matches,
      pointerX: document.documentElement.style.getPropertyValue('--pointer-x'),
      hasPointer: document.documentElement.classList.contains('has-pointer'),
      orbAnimation: getComputedStyle(document.querySelector('.ambient__orb--1')).animationName,
      headerBackdrop: getComputedStyle(document.querySelector('.header-inner')).backdropFilter,
    }));
    check(touchPointer.fine === false && touchPointer.pointerX === '' && touchPointer.hasPointer === false, 'mobile home: fine-pointer spotlight tracking stays off on touch', touchPointer);
    check(touchPointer.orbAnimation.includes('auroraDrift') && /blur\(30px\)/.test(touchPointer.headerBackdrop), 'mobile home: aurora drift and thick frosted header remain active', touchPointer);
    check(await mp.locator('[data-menu-open]').isVisible(), 'mobile home: menu toggle is visible');
    check(!(await mp.locator('.site-nav').isVisible()), 'mobile home: desktop nav is hidden');
    const heroSize = await mp.locator('.hero__name').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    check(heroSize >= 48 && heroSize <= 64, 'mobile home: hero name scales down for 390px', heroSize);
    await mp.locator('[data-menu-open]').click();
    await mp.waitForSelector('#mobile-menu[open]');
    await settle(mp, 250);
    check((await mp.locator('[data-menu-open]').getAttribute('aria-expanded')) === 'true', 'mobile menu: aria-expanded becomes true');
    const menuGlass = await mp.locator('.mobile-menu__panel').evaluate((el) => {
      const style = getComputedStyle(el);
      return { backdrop: style.backdropFilter || style.webkitBackdropFilter, width: el.getBoundingClientRect().width };
    });
    check(/blur\(32px\)/.test(menuGlass.backdrop) && menuGlass.width <= 390, 'mobile menu: glass sheet uses strong blur inside the viewport', menuGlass);
    check((await mp.locator('#mobile-menu .mm-link').count()) === 4, 'mobile menu: four primary links (Work, Archive, About, Contact)');
    check((await mp.locator('#mobile-menu .palette-option').count()) === 3, 'mobile menu: three glass atmospheres available');
    const menuOverflow = await mp.locator('#mobile-menu').evaluate((dialog) => {
      const panel = dialog.querySelector('.mobile-menu__panel');
      return panel.scrollWidth <= panel.clientWidth + 1;
    });
    check(menuOverflow, 'mobile menu: panel has no horizontal overflow');
    await mp.keyboard.press('Escape');
    await mp.waitForFunction(() => !document.querySelector('#mobile-menu[open]'));
    check((await mp.locator('[data-menu-open]').getAttribute('aria-expanded')) === 'false', 'mobile menu: Escape closes and resets aria-expanded');
    await mp.locator('[data-menu-open]').click();
    await mp.waitForSelector('#mobile-menu[open]');
    await mp.locator('#mobile-menu .mm-link', { hasText: 'Work' }).click();
    await mp.waitForURL((target) => target.pathname === '/work/');
    check(!(await mp.locator('#mobile-menu').evaluate((dialog) => dialog.open)), 'mobile menu: selecting Work navigates and closes the dialog');
    check(await noHorizontalOverflow(mp), 'mobile work: no horizontal overflow');
    const columns = await mp.locator('.work-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length);
    check(columns === 1, 'mobile work: grid collapses to one column', columns);
    await mp.locator('[data-filter="product"]').tap();
    await settle(mp);
    check((await mp.locator('.work-card:visible').count()) === 2, 'mobile work: touch filter works');
    await mp.locator('[data-filter="all"]').tap();
    await settle(mp);
    await scrollThrough(mp);
    const images = await allImagesLoaded(mp);
    check(images.length === 6 && images.every((image) => image.ok), 'mobile work: all covers load after scroll');
  });

  await group('mobile-archive-lightbox', async () => {
    await go(mp, '/archive/');
    check(await noHorizontalOverflow(mp), 'mobile archive: no horizontal overflow');
    await mp.locator('.archive-tile[data-asset-id="image-01"]').scrollIntoViewIfNeeded();
    await mp.locator('.archive-tile[data-asset-id="image-01"]').tap();
    await mp.waitForSelector('#archive-dialog[open]');
    await settle(mp, 450);
    const panel = await mp.locator('.lightbox-panel').boundingBox();
    check(Boolean(panel) && panel.width <= 391 && panel.height <= 845, 'mobile lightbox: panel fits 390×844 viewport', panel);
    check(await mp.locator('[data-lightbox-close]').isVisible(), 'mobile lightbox: close button visible');
    check(await mp.locator('[data-lightbox-media] img').isVisible(), 'mobile lightbox: asset image visible');
    const nextButton = mp.locator('.lightbox-pager [data-lightbox-next]');
    await nextButton.scrollIntoViewIfNeeded();
    await settle(mp, 200);
    const nextBox = await nextButton.boundingBox();
    check(Boolean(nextBox) && nextBox.y + nextBox.height <= 845 && nextBox.x + nextBox.width <= 390, 'mobile lightbox: pager next button reachable inside viewport', nextBox);
    await nextButton.tap();
    await settle(mp, 350);
    check((await mp.locator('#lightbox-title').innerText()) === '[ IMAGE 02 TITLE ]', 'mobile lightbox: tapping next steps to image-02');
    const overflowInDialog = await mp.locator('.lightbox-panel').evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    check(overflowInDialog, 'mobile lightbox: no horizontal overflow inside panel');
    await mp.locator('[data-lightbox-close]').tap();
    await mp.waitForFunction(() => !document.querySelector('#archive-dialog[open]'));
  });

  await group('mobile-pages', async () => {
    await go(mp, '/');
    await scrollThrough(mp);
    const homeImages = await allImagesLoaded(mp);
    check(homeImages.length >= 7 && homeImages.every((image) => image.ok), 'mobile home: lazy media loads through the full page');
    check(await noHorizontalOverflow(mp), 'mobile home: no overflow after scrolling to the footer');

    await go(mp, '/work/project-01/');
    check(await noHorizontalOverflow(mp), 'mobile case: no horizontal overflow');
    check((await mp.locator('.case-metric').count()) === 3, 'mobile case: metrics stack visibly');
    const metricColumns = await mp.locator('.case-metrics').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length);
    check(metricColumns === 1, 'mobile case: metrics become a single column', metricColumns);
    await mp.locator('.case-toc a[href="#decisions"]').tap();
    await mp.waitForFunction(() => location.hash === '#decisions');
    await settle(mp, 500);
    const decisionTop = await mp.locator('#decisions').evaluate((el) => Math.round(el.getBoundingClientRect().top));
    check(decisionTop >= 0 && decisionTop < 200, 'mobile case: TOC anchor lands below the header', decisionTop);

    await go(mp, '/about/');
    check(await noHorizontalOverflow(mp), 'mobile about: document has no horizontal overflow');
    const tableWrap = await mp.locator('.table-scroll').evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    check(tableWrap.scroll > tableWrap.client, 'mobile about: recognition table scrolls inside its wrapper', tableWrap);
    await mp.locator('.about-section#capabilities').scrollIntoViewIfNeeded();
    await settle(mp);
    const capColumns = await mp.locator('.capability-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length);
    check(capColumns === 1, 'mobile about: capability grid stacks to one column', capColumns);

    await go(mp, '/contact/');
    await mp.locator('.contact-form').scrollIntoViewIfNeeded();
    await waitForIsland(mp);
    check(await noHorizontalOverflow(mp), 'mobile contact: no horizontal overflow');
    await mp.locator('.contact-form button[type="submit"]').tap();
    await settle(mp);
    check((await mp.locator('.field-error').count()) === 4, 'mobile contact: tap submit shows four errors');
    check(await noHorizontalOverflow(mp), 'mobile contact: error state still has no horizontal overflow');
    const buttonBox = await mp.locator('.contact-form button[type="submit"]').boundingBox();
    check(Boolean(buttonBox) && buttonBox.width >= 120 && buttonBox.height >= 46, 'mobile contact: submit button keeps a comfortable tap target', buttonBox);

    await go(mp, '/collaborate/');
    check(await noHorizontalOverflow(mp), 'mobile collaborate: no horizontal overflow');
    const statusBox = await mp.locator('.collaborate-status .pill').evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return { fits: el.scrollWidth <= el.clientWidth + 1 && rect.right <= window.innerWidth + 1, right: Math.round(rect.right), width: window.innerWidth };
    });
    check(statusBox.fits, 'mobile collaborate: status pill wraps inside the viewport instead of clipping', statusBox);
    const engageColumns = await mp.locator('.engage-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length);
    check(engageColumns === 1, 'mobile collaborate: engagement cards stack to one column', engageColumns);
    await go(mp, '/collections/product/');
    check(await noHorizontalOverflow(mp), 'mobile collection: no horizontal overflow');
    const collectionColumns = await mp.locator('.collection-archive-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length);
    check(collectionColumns === 1, 'mobile collection: archive picks stack to one column', collectionColumns);
  });

  await mobile.close();

  /* =====================================================================
     D. ACCESSIBILITY — axe WCAG 2.1 A/AA on representative pages
     ===================================================================== */
  await group('axe-accessibility', async () => {
    const actx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const ap = await actx.newPage();
    attach(ap, 'axe');
    const routes = ['/', '/work/', '/work/project-01/', '/work/project-04/', '/archive/', '/about/', '/collaborate/', '/collections/product/', '/collections/motion/', '/contact/', '/privacy/', '/zh/', '/zh/work/', '/zh/about/', '/zh/collaborate/', '/zh/contact/'];
    for (const route of routes) {
      await go(ap, route);
      if (route.includes('/contact/')) await waitForIsland(ap);
      await ap.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      const results = await new AxeBuilder({ page: ap }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      const violations = results.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        nodes: violation.nodes.slice(0, 3).map((node) => node.target.join(' ')),
      }));
      check(violations.length === 0, `axe ${route}: 0 WCAG A/AA violations`, violations);
    }
    await actx.close();
  });
} finally {
  await browser.close();
}

console.log('\n================ E2E SUMMARY ================');
console.log(`checks passed: ${passed}/${passed + failed}`);
console.log(`console errors observed: ${consoleErrors.length}`);
if (consoleErrors.length) consoleErrors.slice(0, 12).forEach((line) => console.log(`  console: ${line}`));
console.log(`unexpected page errors: ${pageErrors.length}`);
if (pageErrors.length) pageErrors.slice(0, 12).forEach((line) => console.log(`  pageerror: ${line}`));
if (failures.length) {
  console.log('failed checks:');
  failures.forEach((line) => console.log(`  - ${line}`));
}
if (failed > 0 || consoleErrors.length > 0 || pageErrors.length > 0) process.exit(1);
