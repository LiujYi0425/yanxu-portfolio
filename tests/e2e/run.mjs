/**
 * PRISM v3 end-to-end regression (real Chrome via playwright-core).
 * Run: npm run preview (another terminal) then npm run test:e2e
 */
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'artifacts', 'e2e');
mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL ?? 'http://localhost:4173/';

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
  const found = candidates.find((c) => existsSync(c));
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
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name) });

const browser = await chromium.launch({
  executablePath: findChrome(),
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});

const consoleMessages = [];
const pageErrors = [];
const ignoreConsole = (text) =>
  /Failed to load resource: the server responded with a status of 503|mailto|ERR_ABORTED|Not allowed to launch|external protocol/i.test(text);

try {
  /* ======================================================================
     DESKTOP 1440×900
     ====================================================================== */
  const desktop = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await desktop.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error' && !ignoreConsole(m.text())) consoleMessages.push(`[desktop] ${m.text()}`);
  });
  page.on('pageerror', (e) => pageErrors.push(`[desktop] ${e.message}`));

  let apiMode = 'success';
  await page.route('**/api/contact', async (route) => {
    if (apiMode === 'success') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, delivered: true }) });
    } else {
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, code: 'MAIL_NOT_CONFIGURED' }) });
    }
  });

  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.app.is-booted', { timeout: 20000 });
  await page.waitForTimeout(700);

  check(await page.locator('.preloader').count() === 0, 'desktop: paper-bloom intro finished and unmounted');
  check((await page.evaluate(() => document.documentElement.lang)) === 'en', 'desktop: English is the default template language');
  check((await page.locator('.hero__name').innerText()).includes('[ YOUR NAME ]'), 'desktop: English hero placeholder visible');
  const heroGlyphs = await page.locator('.hero .glyph-tag').allInnerTexts();
  const glyphTotal = await page.locator('.glyph-tag').count();
  check(heroGlyphs.includes('光') && glyphTotal <= 12, 'desktop: small Chinese accents accompany English UI', { hero: heroGlyphs, total: glyphTotal });
  check(await page.locator('.nav-links .nav-link').count() === 6, 'desktop: six chapter links plus home logo');
  check(await page.locator('.site-header .mood-dot').count() === 3, 'desktop: three light moods available');
  check((await page.evaluate(() => document.documentElement.dataset.mood)) === 'oat', 'desktop: default mood is Oat Garden');
  const sky = await page.evaluate(() => {
    const el = document.querySelector('.sky');
    return { webgl: el?.getAttribute('data-webgl'), canvases: document.querySelectorAll('.sky canvas').length, bg: getComputedStyle(document.body).backgroundColor };
  });
  check(sky.webgl === 'true' && sky.canvases >= 1, 'desktop: WebGL GrainGradient background mounted', sky);
  check(sky.bg === 'rgb(243, 238, 229)', 'desktop: light oat background is active', sky.bg);

  const counts = await page.evaluate(() => ({
    works: document.querySelectorAll('.work-card').length,
    honors: document.querySelectorAll('.honor-card').length,
    featured: document.querySelectorAll('.honor-featured').length,
    skills: document.querySelectorAll('.skill-card').length,
    timeline: document.querySelectorAll('.timeline-item').length,
    edu: document.querySelectorAll('.edu-card').length,
    assets: document.querySelectorAll('.asset-card').length,
    details: document.querySelectorAll('details').length,
    ticker: document.querySelectorAll('.ticker__group').length,
    stats: document.querySelectorAll('.stat-card').length,
  }));
  check(counts.works === 6 && counts.honors === 8 && counts.featured === 1 && counts.skills === 6 && counts.timeline === 4 && counts.edu === 2 && counts.assets === 8, 'desktop: all content rendered without hidden accordions', counts);
  check(counts.details === 0, 'desktop: no <details> drill-down hides honors or work');
  const counterFlows = await page.locator('.stat-card__value number-flow-react').evaluateAll((els) => els.map((el) => Boolean(el.shadowRoot)));
  check(counts.stats === 4 && counterFlows.length === 4 && counterFlows.every(Boolean), 'desktop: four live content counters render', counterFlows);
  check(await page.locator('.deck-card').count() === 3, 'desktop: hero paper deck stacks three works');
  check(await page.locator('.hero__tag').count() === 3, 'desktop: floating pastel tags render');
  check((await page.locator('.hero__hint').innerText()).toLowerCase().includes('pause'), 'desktop: deck hint matches hover-to-pause interaction');
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth === window.innerWidth);
  check(noOverflow, 'desktop: no horizontal overflow at hero');

  // Surface / material checks
  const glass = await page.evaluate(() => {
    const cs = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const s = getComputedStyle(el);
      return { backdrop: s.backdropFilter || s.webkitBackdropFilter, bg: s.backgroundColor, radius: s.borderTopLeftRadius };
    };
    return { nav: cs('.nav-shell'), work: cs('.work-card'), honor: cs('.honor-featured'), skill: cs('.skill-card'), stat: cs('.stat-card'), world: getComputedStyle(document.body, '::after') };
  });
  check(/blur\((20|24)px\)/.test(glass.nav.backdrop) && /blur\((20|24)px\)/.test(glass.work.backdrop) && /blur\((20|24)px\)/.test(glass.honor.backdrop) && /blur\((20|24)px\)/.test(glass.skill.backdrop) && /blur\((20|24)px\)/.test(glass.stat.backdrop), 'desktop: nav, work, honor, skill and stat cards all use frosted glass', glass.nav.backdrop);
  check(glass.world.backgroundImage.includes('data:image/svg+xml') && glass.world.mixBlendMode === 'multiply', 'desktop: global matte paper grain overlay is active', glass.world.mixBlendMode);
  const bodyText = await page.evaluate(() => getComputedStyle(document.querySelector('.work-card__summary')).color);
  check(bodyText === 'rgb(74, 68, 60)', 'desktop: body copy stays deep ink on light paper', bodyText);

  await shot(page, 'd-hero.png');

  // Cookie notice appears after scroll, glass + drawer + persistence
  await page.evaluate(() => window.scrollTo(0, window.innerHeight * 0.62));
  await page.waitForTimeout(1000);
  check(await page.locator('.cookie-note').count() === 1, 'desktop: cookie notice appears after leaving the first screen');
  const cookieInfo = await page.evaluate(() => {
    const el = document.querySelector('.cookie-note');
    const s = el ? getComputedStyle(el) : null;
    return { backdrop: s?.backdropFilter, text: el?.textContent ?? '', expanded: el?.classList.contains('is-expanded') };
  });
  check(/blur\(24px\)/.test(cookieInfo.backdrop), 'desktop: cookie notice uses frosted glass', cookieInfo.backdrop);
  check(cookieInfo.text.includes('Cookie') || cookieInfo.text.includes('localStorage'), 'desktop: cookie copy explains local storage and no tracking');
  await shot(page, 'd-cookie.png');
  await page.locator('.cookie-note .btn-glass').click();
  await page.waitForTimeout(500);
  check((await page.locator('.cookie-note').getAttribute('class')).includes('is-expanded') && (await page.locator('.cookie-note__drawer li').count()) === 3, 'desktop: Customize expands pastel preferences drawer with 3 rows');
  await shot(page, 'd-cookie-expanded.png');
  await page.locator('.cookie-note .btn-primary').click();
  await page.waitForFunction(() => !document.querySelector('.cookie-note'), null, { timeout: 3000 });
  check((await page.evaluate(() => localStorage.getItem('prism:cookie-choice'))) === 'accepted', 'desktop: accepting cookie notice persists prism:cookie-choice');

  // ---------- Works & six effect grammars ----------
  await page.evaluate(() => document.getElementById('work').scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(500);
  check(await page.locator('.filter-chip').count() === 5, 'desktop: five category filters');
  const effects = await page.locator('.work-card').evaluateAll((els) => els.map((el) => el.getAttribute('data-effect')));
  check(effects.join(',') === 'bloom,focus,ripple,spring,slide,flow', 'desktop: six work cards carry bloom/focus/ripple/spring/slide/flow', effects);

  await page.locator('.filter-chip').nth(1).click();
  await page.waitForTimeout(800);
  check((await page.locator('.works-cell').count()) === 2, 'desktop: Product & UI filter narrows to 2 works');
  await page.locator('.filter-chip').nth(2).click();
  await page.waitForTimeout(800);
  const webTexts = await page.locator('.works-cell').allInnerTexts();
  check(webTexts.length === 2 && webTexts.every((t) => /02|05/.test(t)), 'desktop: Web & Apps filter shows 2 works', webTexts.map((t) => t.slice(0, 24)));
  await page.locator('.filter-chip').nth(3).click();
  await page.waitForTimeout(400);
  check((await page.locator('.works-cell').count()) === 1 && (await page.locator('.works-grid--solo').count()) === 1, 'desktop: single Brand result uses solo editorial layout');
  await shot(page, 'd-works-solo.png');
  await page.locator('.filter-chip').nth(4).click();
  await page.waitForTimeout(800);
  check((await page.locator('.works-cell').count()) === 1 && (await page.locator('.works-cell').innerText()).includes('04'), 'desktop: Motion & Lab filter shows 1 work');
  await page.locator('.filter-chip').nth(0).click();
  await page.waitForFunction(() => document.querySelectorAll('.works-cell').length === 6, null, { timeout: 4000 });
  check((await page.locator('.filter-count').innerText()).includes('06'), 'desktop: clearing filter restores six works and count');
  await page.waitForTimeout(650);
  await shot(page, 'd-works.png');

  const bloom = page.locator('.work-card[data-effect="bloom"]');
  await bloom.scrollIntoViewIfNeeded();
  await bloom.hover();
  await page.waitForTimeout(550);
  const bloomState = await bloom.evaluate((el) => ({ glow: getComputedStyle(el.querySelector('.work-card__bloom')).opacity, transform: getComputedStyle(el).transform }));
  check(Number(bloomState.glow) > 0.8, 'desktop: bloom card expands pastel halo on hover', bloomState.glow);

  const focusCard = page.locator('.work-card[data-effect="focus"]');
  const box = await focusCard.boundingBox();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.4);
  await page.waitForTimeout(550);
  const focusState = await page.evaluate(() => {
    const card = document.querySelector('.work-card[data-effect="focus"]');
    const other = document.querySelector('.work-card:not([data-effect="focus"])');
    return { mx: card?.style.getPropertyValue('--mx'), washOpacity: getComputedStyle(card.querySelector('.work-card__wash')).opacity, otherOpacity: Number(getComputedStyle(other).opacity) };
  });
  check(Boolean(focusState.mx) && Number(focusState.washOpacity) > 0.8, 'desktop: focus card tracks pointer spotlight', focusState.washOpacity);
  check(focusState.otherOpacity < 0.85, 'desktop: focus card softly dims sibling cards', focusState.otherOpacity);
  await page.mouse.move(10, 10);
  await page.waitForTimeout(450);

  const rippleCard = page.locator('.work-card[data-effect="ripple"]');
  await rippleCard.scrollIntoViewIfNeeded();
  const rbox = await rippleCard.boundingBox();
  await rippleCard.dispatchEvent('pointerdown', { pointerType: 'mouse', clientX: rbox.x + rbox.width * 0.55, clientY: rbox.y + rbox.height * 0.3, bubbles: true });
  await page.waitForTimeout(120);
  check(await page.locator('.work-card[data-effect="ripple"] .ripple-burst').count() === 1, 'desktop: ripple card spawns concentric water rings on press');
  await page.waitForTimeout(1050);

  const springCard = page.locator('.work-card[data-effect="spring"]');
  await springCard.scrollIntoViewIfNeeded();
  const sbox = await springCard.boundingBox();
  await page.mouse.move(sbox.x + sbox.width * 0.25, sbox.y + sbox.height * 0.25);
  await page.mouse.move(sbox.x + sbox.width * 0.72, sbox.y + sbox.height * 0.72, { steps: 4 });
  await page.waitForTimeout(650);
  const springState = await springCard.evaluate((el) => ({ tx: el.style.getPropertyValue('--tx'), ty: el.style.getPropertyValue('--ty'), transform: getComputedStyle(el).transform }));
  check(springState.tx !== '' && springState.ty !== '' && springState.transform !== 'none', 'desktop: spring card follows pointer with damped shift', springState.tx + '/' + springState.ty);
  await page.mouse.move(10, 10);

  const slideCard = page.locator('.work-card[data-effect="slide"]');
  await slideCard.scrollIntoViewIfNeeded();
  await slideCard.hover();
  await page.waitForTimeout(650);
  const slideState = await slideCard.evaluate((el) => ({ wash: getComputedStyle(el.querySelector('.work-card__wash')).opacity, tag: getComputedStyle(el.querySelector('.work-card__effect-tag')).opacity }));
  check(Number(slideState.wash) > 0.9 && Number(slideState.tag) > 0.9, 'desktop: slide card washes caption and meta into place', slideState);

  const flowCard = page.locator('.work-card[data-effect="flow"]');
  await flowCard.scrollIntoViewIfNeeded();
  await flowCard.hover();
  await page.waitForTimeout(450);
  const flowState = await flowCard.evaluate((el) => {
    const s = getComputedStyle(el, '::after');
    return { opacity: s.opacity, animation: s.animationName };
  });
  check(Number(flowState.opacity) > 0.85 && flowState.animation.includes('flowBorder'), 'desktop: flow card runs animated pastel border', flowState);
  await page.mouse.move(10, 10);

  // Ripple canvas exists on pointer click (background water-drop layer)
  const canvasCount = await page.locator('.ripple-layer').count();
  check(canvasCount === 1, 'desktop: Canvas 2D ripple layer is mounted');

  // Placeholder direct link guard
  const beforeUrl = page.url();
  await page.locator('.work-card__direct').first().click();
  await page.waitForTimeout(350);
  check((await page.locator('.toast').count()) >= 1 && page.url() === beforeUrl, 'desktop: placeholder direct link explains itself via toast and never navigates');

  // Work drawer
  await page.locator('.work-card__open').first().click();
  await page.waitForSelector('dialog.work-dialog[open]', { timeout: 3000 });
  await page.waitForTimeout(600);
  check((await page.locator('#work-dialog-title').innerText()).includes('[ PROJECT 01 TITLE ]') || (await page.locator('#work-dialog-title').innerText()).includes('[ WORK 01 TITLE ]'), 'desktop: work drawer opens selected case', await page.locator('#work-dialog-title').innerText());
  const panelStyle = await page.evaluate(() => {
    const s = getComputedStyle(document.querySelector('.work-panel'));
    return { backdrop: s.backdropFilter, radius: s.borderRadius, height: Math.round(document.querySelector('.work-panel').getBoundingClientRect().height) };
  });
  check(/blur\((20|24)px\)/.test(panelStyle.backdrop), 'desktop: work drawer is a frosted paper sheet', panelStyle.backdrop);
  const drawerCover = await page.evaluate(() => {
    const box = document.querySelector('.wd-cover')?.getBoundingClientRect();
    const img = document.querySelector('.wd-cover img');
    return { h: Math.round(box?.height ?? 0), w: Math.round(box?.width ?? 0), loaded: Boolean(img?.complete && img?.naturalWidth > 100) };
  });
  check(drawerCover.h > 300 && drawerCover.w > 400 && drawerCover.loaded, 'desktop: work drawer shows the full 4:3 pastel cover at the top', drawerCover);
  await shot(page, 'd-work-drawer.png');
  await page.locator('.case-nav--next').click();
  await page.waitForFunction(() => /PROJECT 02|WORK 02/.test(document.getElementById('work-dialog-title')?.innerText ?? ''), null, { timeout: 3000 });
  check(true, 'desktop: drawer next button navigates to the next case');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.work-dialog[open]'), null, { timeout: 3000 });
  check(true, 'desktop: Escape closes work drawer');
  const focusRestored = await page.evaluate(() => document.activeElement?.classList.contains('work-card__open') ?? false);
  check(focusRestored, 'desktop: focus returns to the triggering work card after drawer close');

  // Honors hover spotlight
  await page.evaluate(() => document.getElementById('honors').scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(600);
  const honorCard = page.locator('.honor-card').first();
  await honorCard.hover();
  await page.waitForTimeout(500);
  const honorGlow = await honorCard.evaluate((el) => getComputedStyle(el, '::before').opacity);
  check(Number(honorGlow) > 0.8, 'desktop: honor card blooms with pastel spotlight on hover', honorGlow);
  check((await page.locator('.honor-featured__title').innerText()).length > 0 && (await page.locator('.honor-card__note').count()) === 8, 'desktop: honor wall shows all eight notes visible');
  check(await page.locator('.honor-featured .border-beam').count() === 1, 'desktop: featured honor carries pastel border beam');
  await shot(page, 'd-honors.png');

  // About skill ripple
  await page.evaluate(() => document.getElementById('about').scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(600);
  const skill = page.locator('.skill-card').first();
  await skill.scrollIntoViewIfNeeded();
  const kbox = await skill.boundingBox();
  await skill.dispatchEvent('pointerdown', { pointerType: 'mouse', clientX: kbox.x + kbox.width * 0.5, clientY: kbox.y + kbox.height * 0.4, bubbles: true });
  await page.waitForTimeout(120);
  check(await page.locator('.skill-card .ripple-burst').count() === 1, 'desktop: skill card answers press with water-drop ripple');
  await page.waitForTimeout(1000);
  await shot(page, 'd-about.png');

  // Journey print
  await page.evaluate(() => document.getElementById('journey').scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(600);
  check(await page.locator('.toolkit__row').count() === 4, 'desktop: toolkit shows 4 groups');
  await shot(page, 'd-journey.png');
  await page.emulateMedia({ media: 'print' });
  const printState = await page.evaluate(() => ({
    hero: getComputedStyle(document.getElementById('home')).display,
    header: getComputedStyle(document.querySelector('.site-header')).display,
    work: getComputedStyle(document.getElementById('work')).display,
    journey: getComputedStyle(document.getElementById('journey')).display,
    footer: getComputedStyle(document.querySelector('.site-footer')).display,
    printHeader: getComputedStyle(document.querySelector('.print-header')).display,
  }));
  check(printState.hero === 'none' && printState.header === 'none' && printState.work === 'none' && printState.footer === 'none' && printState.journey === 'block' && printState.printHeader !== 'none', 'desktop: print stylesheet outputs only the CV journey', printState);
  const pdfPath = path.join(OUT, 'print-cv.pdf');
  await page.pdf({ path: pdfPath, format: 'A4', printBackground: true });
  await page.emulateMedia({ media: 'screen' });
  const pdfSize = statSync(pdfPath).size;
  check(pdfSize > 20_000, `desktop: CV print exports a real PDF — ${Math.round(pdfSize / 1024)}KB`);

  // Vault & asset drawer
  await page.evaluate(() => document.getElementById('vault').scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(650);
  check(await page.locator('.vault-group').count() === 3 && await page.locator('.asset-card').count() === 8, 'desktop: vault shows three categories and eight assets without accordions');
  const asset = page.locator('.asset-card').first();
  await asset.hover();
  await page.waitForTimeout(450);
  const tintOpacity = await asset.evaluate((el) => getComputedStyle(el.querySelector('.asset-card__tint')).opacity);
  check(Number(tintOpacity) > 0.8, 'desktop: asset card spotlight follows hover', tintOpacity);
  await shot(page, 'd-vault.png');
  await page.locator('.asset-card').nth(4).click();
  await page.waitForSelector('dialog.asset-dialog[open]', { timeout: 3000 });
  await page.waitForTimeout(900);
  const video = await page.evaluate(() => {
    const v = document.querySelector('.asset-dialog video');
    return v ? { readyState: v.readyState, duration: v.duration, src: v.currentSrc } : null;
  });
  check(Boolean(video && video.readyState >= 2 && Math.round(video.duration) === 6), 'desktop: demo MP4 actually decodes in drawer', video);
  const firstAssetTitle = await page.locator('#asset-dialog-title').innerText();
  await shot(page, 'd-asset-drawer.png');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(350);
  const nextAssetTitle = await page.locator('#asset-dialog-title').innerText();
  check(nextAssetTitle !== firstAssetTitle, 'desktop: arrow key navigates assets', `${firstAssetTitle} → ${nextAssetTitle}`);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(350);
  check((await page.locator('#asset-dialog-title').innerText()) === firstAssetTitle, 'desktop: arrow key navigates back');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.asset-dialog[open]'), null, { timeout: 3000 });
  await page.locator('.asset-card').nth(6).click();
  await page.waitForSelector('dialog.asset-dialog[open]');
  await page.waitForTimeout(500);
  check(await page.locator('.asset-swatches li').count() === 4, 'desktop: IP drawer shows four-colour palette');
  await shot(page, 'd-ip-drawer.png');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.asset-dialog[open]'));

  // Overview drawer — 35 rows, direct case study & jump
  await page.locator('.overview-btn').click();
  await page.waitForSelector('dialog.overview-dialog[open]', { timeout: 3000 });
  await page.waitForTimeout(700);
  const ovCount = await page.locator('.overview__grid .ov-row').count();
  check(ovCount === 35, 'desktop: overview lists all 35 items (6 works, 9 honors, 6 skills, 6 journey, 8 assets)', ovCount);
  check(await page.locator('.overview__stats .ov-stat').count() === 4, 'desktop: overview shows four stat tiles');
  const ovBackdrop = await page.evaluate(() => getComputedStyle(document.querySelector('.overview-panel')).backdropFilter);
  check(/blur\((20|24)px\)/.test(ovBackdrop), 'desktop: overview drawer is frosted glass', ovBackdrop);
  await shot(page, 'd-overview.png');
  await page.locator('.overview__grid .ov-row').first().click();
  await page.waitForSelector('dialog.work-dialog[open]', { timeout: 3000 });
  check((await page.locator('#work-dialog-title').innerText()).includes('PROJECT 01') || (await page.locator('#work-dialog-title').innerText()).includes('WORK 01'), 'desktop: overview work row opens the matching case study');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.work-dialog[open]'));
  await page.locator('.overview-btn').click();
  await page.waitForSelector('dialog.overview-dialog[open]');
  await page.waitForTimeout(400);
  await page.locator('.overview__foot .btn-primary').click();
  await page.waitForFunction(() => !document.querySelector('dialog.overview-dialog[open]'), null, { timeout: 3000 });
  await page.waitForTimeout(900);
  const contactScroll = await page.evaluate(() => {
    const top = document.getElementById('contact').getBoundingClientRect().top;
    return { top: Math.round(top), y: Math.round(window.scrollY) };
  });
  check(contactScroll.y > 1000 && Math.abs(contactScroll.top) < 220, 'desktop: overview CTA closes drawer and jumps to contact', contactScroll);
  await page.waitForTimeout(500);
  await shot(page, 'd-contact.png');

  // Contact form states
  await page.locator('.contact-form').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.locator('.contact-form button[type="submit"]').click();
  await page.waitForTimeout(300);
  const errCount = await page.locator('.contact-form .field-error').count();
  check(errCount >= 4, 'desktop: empty contact submit shows inline errors', errCount);
  check((await page.locator('#contact-name').getAttribute('aria-invalid')) === 'true', 'desktop: invalid field marked aria-invalid');
  check((await page.evaluate(() => document.activeElement?.id)) === 'contact-name', 'desktop: focus jumps to first invalid field');
  await shot(page, 'd-form-errors.png');

  await page.fill('#contact-name', 'Ada Placeholder');
  await page.fill('#contact-email', 'ada@example.com');
  await page.locator('.topic-chip').nth(2).click();
  await page.fill('#contact-message', 'Hello! This is an end-to-end test letter for the light pastel portfolio template.');
  await page.locator('#contact-consent').check({ force: true });
  await page.waitForTimeout(250);
  check((await page.locator('.contact-form .field-error').count()) === 0, 'desktop: errors clear once fields are valid');
  await page.waitForTimeout(2500);
  await page.locator('.contact-form button[type="submit"]').click();
  await page.waitForSelector('.form-result', { timeout: 5000 });
  await page.waitForTimeout(300);
  const successCanvas = await page.locator('canvas').count();
  check((await page.locator('.form-result h3').innerText()).length > 0 && successCanvas >= 2, 'desktop: successful send shows result state and pastel confetti canvas', { canvases: successCanvas });
  await shot(page, 'd-form-success.png');
  await page.locator('.form-result .btn-primary').click();
  await page.waitForSelector('.contact-form');
  await page.waitForTimeout(300);

  // Fallback via 503
  apiMode = 'fallback';
  await page.fill('#contact-name', 'Ada Placeholder');
  await page.fill('#contact-email', 'ada@example.com');
  await page.fill('#contact-message', 'Hello! This is a static-host fallback test letter when the API is unavailable.');
  await page.locator('#contact-consent').check({ force: true });
  await page.waitForTimeout(2800);
  await page.locator('.contact-form button[type="submit"]').click();
  await page.waitForSelector('.form-result', { timeout: 5000 });
  await page.waitForTimeout(300);
  check((await page.locator('.form-result__actions a').count()) === 1, 'desktop: 503 falls back to mailto draft action');
  await shot(page, 'd-form-fallback.png');
  await page.locator('.form-result .btn-primary').click();
  await page.waitForSelector('.contact-form');
  apiMode = 'success';

  // Copy email + placeholder social
  await page.evaluate(() => document.getElementById('contact').scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(400);
  await page.locator('.contact__direct .btn').click();
  await page.waitForTimeout(350);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  check(clip === 'your.name@example.com' || (await page.locator('.toast').count()) > 0, 'desktop: copy email writes placeholder address to clipboard', clip || 'toast');
  const socialBefore = page.url();
  await page.locator('.contact__socials a').first().click();
  await page.waitForTimeout(300);
  check(page.url() === socialBefore, 'desktop: placeholder social link does not navigate');

  // Privacy drawer
  await page.locator('.form-privacy .link-btn').click();
  await page.waitForSelector('dialog.privacy-dialog[open]', { timeout: 3000 });
  await page.waitForTimeout(450);
  check(await page.locator('.privacy-list p').count() === 4, 'desktop: privacy drawer explains four points');
  check(/blur\((20|24)px\)/.test(await page.evaluate(() => getComputedStyle(document.querySelector('.privacy-panel')).backdropFilter)), 'desktop: privacy drawer is frosted glass');
  await shot(page, 'd-privacy.png');
  await page.locator('.privacy-panel .btn-primary').click();
  await page.waitForFunction(() => !document.querySelector('dialog.privacy-dialog[open]'), null, { timeout: 3000 });
  check(true, 'desktop: privacy drawer closes');

  // Moods: porcelain + clay + back to oat
  const accentBefore = await page.evaluate(() => getComputedStyle(document.querySelector('.accent-a1')).getPropertyValue('--ca').trim());
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(450);
  await page.locator('.site-header .mood-dot--porcelain').click();
  await page.waitForTimeout(700);
  const porcelain = await page.evaluate(() => ({
    mood: document.documentElement.dataset.mood,
    bg: getComputedStyle(document.body).backgroundColor,
    accent: getComputedStyle(document.querySelector('.accent-a1')).getPropertyValue('--ca').trim(),
    meta: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    stored: localStorage.getItem('prism:mood'),
  }));
  check(porcelain.mood === 'porcelain' && porcelain.bg === 'rgb(245, 246, 242)' && porcelain.meta === '#F5F6F2' && porcelain.stored === 'porcelain', 'desktop: Porcelain Sky mood switches, updates theme-color and persists', porcelain);
  check(porcelain.accent !== accentBefore, 'desktop: mood switch swaps accent tokens', `${accentBefore} → ${porcelain.accent}`);
  await shot(page, 'd-mood-porcelain.png');
  await page.locator('.site-header .mood-dot--clay').click();
  await page.waitForTimeout(700);
  check((await page.evaluate(() => document.documentElement.dataset.mood)) === 'clay' && (await page.evaluate(() => getComputedStyle(document.body).backgroundColor)) === 'rgb(244, 237, 227)', 'desktop: Rice & Clay mood switches to warm paper');
  await shot(page, 'd-mood-clay.png');
  await page.locator('.site-header .mood-dot--oat').click();
  await page.waitForTimeout(500);
  check((await page.evaluate(() => document.documentElement.dataset.mood)) === 'oat', 'desktop: Aurora→Oat Garden mood restores');

  // Language toggle
  await page.locator('.lang-btn').click();
  await page.waitForTimeout(450);
  check((await page.evaluate(() => document.documentElement.lang)) === 'zh-CN' && (await page.locator('.hero__name').innerText()).includes('你的名字'), 'desktop: language toggle switches to complete Chinese UI');
  await shot(page, 'd-zh-hero.png');
  await page.locator('.lang-btn').click();
  await page.waitForTimeout(450);
  check((await page.evaluate(() => document.documentElement.lang)) === 'en' && (await page.locator('.hero__name').innerText()).includes('[ YOUR NAME ]'), 'desktop: toggling back restores English template');

  // Footer & back to top
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(600);
  check(await page.locator('.footer__credits li').count() === 7, 'desktop: footer lists open-source credits with licenses');
  await shot(page, 'd-footer.png');
  await page.locator('.footer__top').click();
  await page.waitForFunction(() => window.scrollY < 160, null, { timeout: 4000 });
  check(true, 'desktop: back-to-top returns to hero');

  await desktop.close();

  /* ======================================================================
     MOBILE 390×844 (touch)
     ====================================================================== */
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const mp = await mobile.newPage();
  mp.on('console', (m) => {
    if (m.type() === 'error' && !ignoreConsole(m.text())) consoleMessages.push(`[mobile] ${m.text()}`);
  });
  mp.on('pageerror', (e) => pageErrors.push(`[mobile] ${e.message}`));
  await mp.goto(BASE, { waitUntil: 'domcontentloaded' });
  await mp.waitForSelector('.app.is-booted', { timeout: 20000 });
  await mp.waitForTimeout(700);
  check(await mp.evaluate(() => document.documentElement.scrollWidth === window.innerWidth), 'mobile: no horizontal overflow at hero');
  const kickerRect = await mp.locator('.hero__kicker').evaluate((el) => { const r = el.getBoundingClientRect(); return { right: Math.round(r.right), left: Math.round(r.left), width: Math.round(r.width) }; });
  check(kickerRect.left >= 0 && kickerRect.right <= 390, 'mobile: hero kicker pill wraps inside the viewport', kickerRect);
  check(await mp.locator('.menu-btn').isVisible() && !(await mp.locator('.nav-links').isVisible()), 'mobile: menu button visible and desktop nav hidden');
  check(await mp.locator('.overview-btn span').isHidden(), 'mobile: overview button collapses to icon at 390px');
  await shot(mp, 'm-hero.png');
  await mp.evaluate(() => window.scrollTo(0, window.innerHeight * 0.6));
  await mp.waitForTimeout(1000);
  check(await mp.locator('.cookie-note').count() === 1, 'mobile: cookie slip appears after scroll');
  await shot(mp, 'm-cookie.png');
  await mp.locator('.cookie-note .btn-primary').click();
  await mp.waitForFunction(() => !document.querySelector('.cookie-note'), null, { timeout: 3000 });

  await mp.locator('.menu-btn').click();
  await mp.waitForSelector('dialog.mobile-menu[open]', { timeout: 3000 });
  await mp.waitForTimeout(500);
  check(await mp.locator('.mm-link').count() === 7 && await mp.locator('.mobile-menu .mood-switch--labels .mood-dot').count() === 3, 'mobile: drawer menu lists 7 chapters and 3 light moods');
  await shot(mp, 'm-menu.png');
  await mp.locator('.mm-link[href="#work"]').click();
  await mp.waitForFunction(() => !document.querySelector('dialog.mobile-menu[open]'), null, { timeout: 3000 });
  await mp.waitForTimeout(900);
  const workTop = await mp.evaluate(() => ({ top: document.getElementById('work').getBoundingClientRect().top, y: window.scrollY }));
  check(workTop.y > 200 && workTop.top < 200, 'mobile: menu selection closes drawer and scrolls to Work', workTop);

  check(await mp.evaluate(() => document.documentElement.scrollWidth === window.innerWidth), 'mobile: no horizontal overflow at Work');
  await mp.locator('.filter-chip').nth(1).click();
  await mp.waitForFunction(() => document.querySelectorAll('.works-cell').length === 2, null, { timeout: 4000 });
  check(true, 'mobile: filter chips work with touch');
  await shot(mp, 'm-works.png');
  await mp.locator('.filter-chip').nth(0).click();
  await mp.waitForFunction(() => document.querySelectorAll('.works-cell').length === 6, null, { timeout: 4000 });
  await mp.waitForTimeout(500);
  await mp.locator('.work-card__open').first().click();
  await mp.waitForSelector('dialog.work-dialog[open]', { timeout: 3000 });
  await mp.waitForTimeout(600);
  const mDrawer = await mp.evaluate(() => {
    const d = document.querySelector('dialog.work-dialog').getBoundingClientRect();
    const p = document.querySelector('.work-panel').getBoundingClientRect();
    return { dlgW: Math.round(d.width), panelW: Math.round(p.width), sw: document.documentElement.scrollWidth, iw: window.innerWidth };
  });
  check(mDrawer.panelW === 390 && mDrawer.dlgW === 390 && mDrawer.sw === 390, 'mobile: case drawer is a full-width glass sheet without overflow', mDrawer);
  const mCoverH = await mp.locator('.wd-cover').evaluate((el) => Math.round(el.getBoundingClientRect().height));
  check(mCoverH > 200, 'mobile: work drawer shows its cover before case copy', mCoverH);
  await shot(mp, 'm-work-drawer.png');
  await mp.locator('dialog.work-dialog .drawer-close').click();
  await mp.waitForFunction(() => !document.querySelector('dialog.work-dialog[open]'));

  await mp.evaluate(() => {
    for (const id of ['honors', 'about', 'journey', 'vault', 'contact']) {
      document.getElementById(id).scrollIntoView({ behavior: 'instant' });
    }
  });
  await mp.waitForTimeout(600);
  check(await mp.evaluate(() => document.documentElement.scrollWidth === window.innerWidth), 'mobile: sections traversed without horizontal overflow');

  await mp.locator('.asset-card').nth(4).click();
  await mp.waitForSelector('dialog.asset-dialog[open]', { timeout: 3000 });
  await mp.waitForTimeout(700);
  const mAsset = await mp.evaluate(() => {
    const p = document.querySelector('.asset-panel').getBoundingClientRect();
    return { pw: Math.round(p.width), ph: Math.round(p.height), sw: document.documentElement.scrollWidth, iw: window.innerWidth };
  });
  check(mAsset.sw === 390 && mAsset.pw === 390 && mAsset.ph >= 800, 'mobile: asset lightbox fits viewport', mAsset);
  await shot(mp, 'm-asset-drawer.png');
  await mp.keyboard.press('Escape');
  await mp.waitForFunction(() => !document.querySelector('dialog.asset-dialog[open]'));

  await mp.evaluate(() => window.scrollTo(0, 0));
  await mp.waitForTimeout(300);
  await mp.locator('.overview-btn').click();
  await mp.waitForSelector('dialog.overview-dialog[open]', { timeout: 3000 });
  await mp.waitForTimeout(650);
  const mOverview = await mp.evaluate(() => {
    const p = document.querySelector('.overview-panel').getBoundingClientRect();
    return { w: Math.round(p.width), sw: document.documentElement.scrollWidth, rows: document.querySelectorAll('.overview__grid .ov-row').length };
  });
  check(mOverview.rows === 35 && mOverview.sw === 390, 'mobile: overview drawer lists all 35 rows without overflow', mOverview);
  await shot(mp, 'm-overview.png');
  await mp.locator('.overview-panel .overview__close').click();
  await mp.waitForFunction(() => !document.querySelector('dialog.overview-dialog[open]'));

  await mp.evaluate(() => document.getElementById('contact').scrollIntoView({ behavior: 'instant' }));
  await mp.waitForTimeout(500);
  await mp.locator('.contact-form button[type="submit"]').click();
  await mp.waitForTimeout(300);
  check(await mp.locator('.contact-form .field-error').count() >= 4, 'mobile: inline validation works on touch');
  await shot(mp, 'm-contact-errors.png');
  await mobile.close();

  /* ======================================================================
     REDUCED MOTION
     ====================================================================== */
  const reducedCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const rp = await reducedCtx.newPage();
  rp.on('pageerror', (e) => pageErrors.push(`[reduced] ${e.message}`));
  const rStart = Date.now();
  await rp.goto(BASE, { waitUntil: 'domcontentloaded' });
  await rp.waitForSelector('.app.is-booted', { timeout: 8000 });
  const rBoot = Date.now() - rStart;
  check(rBoot < 1800 && (await rp.locator('.preloader').count()) === 0, `reduced-motion: intro is skipped promptly — ${rBoot}ms`);
  await rp.waitForTimeout(400);
  const reducedState = await rp.evaluate(() => ({
    ticker: getComputedStyle(document.querySelector('.ticker__track')).animationName,
    beam: getComputedStyle(document.querySelector('.border-beam')).display,
    tag: getComputedStyle(document.querySelector('.hero__tag')).animationName,
    pulse: getComputedStyle(document.querySelector('.pulse-dot')).animationName,
    line: getComputedStyle(document.querySelector('.line-inner')).transform,
    ripple: document.querySelectorAll('.ripple-layer').length,
    shader: document.querySelectorAll('.sky canvas').length,
  }));
  check(reducedState.ticker === 'none' && reducedState.beam === 'none' && reducedState.tag === 'none' && reducedState.pulse === 'none', 'reduced-motion: ticker, beam, floating tags and pulse are disabled', reducedState);
  check(reducedState.line === 'none' && reducedState.ripple === 0, 'reduced-motion: hero lines are not translated and ripple layer is off', { line: reducedState.line, ripple: reducedState.ripple });
  check(reducedState.shader >= 1, 'reduced-motion: shader still mounts as a static pastel frame or CSS fallback is used');
  await shot(rp, 'reduced-hero.png');
  await rp.evaluate(() => document.getElementById('work').scrollIntoView({ behavior: 'instant' }));
  await rp.waitForTimeout(500);
  const cellVisible = await rp.evaluate(() => {
    const el = document.querySelector('.works-cell');
    const s = getComputedStyle(el);
    return { opacity: s.opacity, transform: s.transform };
  });
  check(cellVisible.opacity === '1', 'reduced-motion: scrolled works become visible immediately', cellVisible);
  await reducedCtx.close();
} catch (error) {
  failed += 1;
  failures.push(`Unhandled: ${error.message}`);
  console.log(`FAIL  Unhandled exception — ${error.stack?.split('\n').slice(0, 3).join(' | ')}`);
} finally {
  await browser.close();
}

console.log('\n================ E2E SUMMARY ================');
console.log(`checks passed: ${passed}/${passed + failed}`);
if (failed > 0) console.log(`FAILED checks (${failed}):\n - ${failures.join('\n - ')}`);
if (consoleMessages.length) console.log(`console errors observed (${consoleMessages.length}):\n - ${consoleMessages.slice(0, 6).join('\n - ')}`);
else console.log('console errors observed: 0');
console.log(`unexpected page errors: ${pageErrors.length}${pageErrors.length ? `\n - ${pageErrors.slice(0, 6).join('\n - ')}` : ''}`);
process.exitCode = failed > 0 || pageErrors.length > 0 ? 1 : 0;
