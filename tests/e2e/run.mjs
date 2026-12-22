/**
 * PRISM v2 end-to-end verification — real Chromium (Playwright core + installed Chrome).
 * Usage: node tests/e2e/run.mjs [baseUrl]
 * Screenshots are written to artifacts/e2e/. Set E2E_SCREENSHOTS=0 to skip screenshots.
 */
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = process.argv[2] || process.env.E2E_BASE_URL || 'http://localhost:4173/';
const SHOTS = process.env.E2E_SCREENSHOTS !== '0';
const OUT = path.join(ROOT, 'artifacts', 'e2e');

const results = [];
const consoleErrors = [];
const consoleWarnings = [];
let failed = 0;

function check(condition, label, detail = '') {
  const ok = Boolean(condition);
  results.push({ ok, label, detail });
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
}

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new Error('No Chromium-based browser found.');
  return found;
}

const ignoreConsole = (text) =>
  /mailto|ERR_ABORTED|Failed to launch|external protocol|status of 503/i.test(text);

function watch(page, name) {
  page.on('console', (msg) => {
    const text = msg.text();
    if (msg.type() === 'error') {
      if (!ignoreConsole(text)) consoleErrors.push(`[${name}] ${text}`);
      consoleWarnings.push(`[${name}] ${text}`);
    } else if (msg.type() === 'warning') {
      consoleWarnings.push(`[${name}] ${text}`);
    }
  });
  page.on('pageerror', (error) => consoleErrors.push(`[${name}] pageerror: ${error.message}`));
}

async function shot(page, name) {
  if (!SHOTS) return;
  await page.screenshot({ path: path.join(OUT, name) });
}

async function overflowInfo(page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
}

async function scrollToSection(page, id, offset = -80) {
  await page.evaluate(
    ({ sectionId, extra }) => {
      const el = document.getElementById(sectionId);
      if (!el) return;
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + extra, behavior: 'instant' });
    },
    { sectionId: id, extra: offset },
  );
}

async function dismissCookie(page) {
  await page.waitForTimeout(280);
  const button = page.locator('.cookie-note .btn-primary');
  if ((await button.count()) > 0) {
    try {
      await button.click({ timeout: 1500 });
      await page.waitForTimeout(220);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

/* ========================================================================== */
async function desktopFlow(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await context.newPage();
  watch(page, 'desktop');

  const started = Date.now();
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  const loaderMounted = await page.locator('.preloader').count();
  await page.waitForSelector('.app.is-booted', { timeout: 12000 });
  const bootMs = Date.now() - started;
  check(bootMs < 8000 && loaderMounted === 1, 'desktop: glass-iris intro boots and unmounts', `${bootMs}ms`);
  await page.waitForTimeout(1200);
  check((await page.locator('.preloader').count()) === 0, 'desktop: preloader removed after intro');
  check((await page.locator('.hero__title').innerText()).replace(/\s+/g, ' ').includes('[ 你的名字 ]'), 'desktop: hero shows placeholder name');
  check(
    (await page.locator('.hero__title').innerText()).includes('[ 一句话定位，写出你的独特价值 ]'),
    'desktop: hero shows placeholder positioning line',
  );
  check((await page.locator('.main-nav .nav-link').count()) === 7, 'desktop: seven chapter links');
  check((await page.locator('.atmosphere').getAttribute('data-webgl')) === 'true', 'desktop: WebGL detected');
  await page.waitForTimeout(600);
  check((await page.locator('.atmosphere canvas').count()) >= 1, 'desktop: Paper Shaders MeshGradient canvas mounted');

  const heroCounts = await page.evaluate(() => ({
    statCards: document.querySelectorAll('.stat-card').length,
    works: document.querySelectorAll('.work-card').length,
    featuredHonors: document.querySelectorAll('.honor-featured').length,
    honorCards: document.querySelectorAll('.honor-card').length,
    skills: document.querySelectorAll('.skill-card').length,
    timeline: document.querySelectorAll('.timeline-card').length,
    edu: document.querySelectorAll('.edu-card').length,
    assets: document.querySelectorAll('.asset-card').length,
    details: document.querySelectorAll('#honors details').length,
  }));
  check(heroCounts.statCards === 4, 'desktop: hero shows four live content counters');
  check(
    heroCounts.works === 6 && heroCounts.featuredHonors === 1 && heroCounts.honorCards === 8,
    'desktop: all 6 works and 9 honors rendered without hidden accordions',
    JSON.stringify(heroCounts),
  );
  check(heroCounts.honorCards === 8 && heroCounts.details === 0, 'desktop: honors use visible cards, no <details> drill-down');
  check(heroCounts.skills === 6 && heroCounts.timeline === 4 && heroCounts.edu === 2, 'desktop: skills, experience and education all rendered');
  check(heroCounts.assets === 8, 'desktop: all 8 archive assets rendered');

  let overflow = await overflowInfo(page);
  check(overflow.scrollWidth <= overflow.innerWidth + 1, 'desktop: no horizontal overflow at hero', JSON.stringify(overflow));
  const glass = await page.evaluate(() => {
    const pick = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return 'missing';
      const style = getComputedStyle(el);
      return style.backdropFilter || style.webkitBackdropFilter || 'none';
    };
    return {
      nav: pick('.nav-shell'),
      work: pick('.work-card'),
      honor: pick('.honor-card'),
      skill: pick('.skill-card'),
      timeline: pick('.timeline-card'),
      asset: pick('.asset-card'),
      panel: pick('.contact__panel'),
    };
  });
  check(
    Object.values(glass).every((value) => value.includes('blur(')),
    'desktop: cards, nav and panels all use blur-backed glassmorphism',
    JSON.stringify(glass),
  );
  await shot(page, 'd-hero.png');

  // Cookie notice (glassmorphism) appears after leaving the hero
  await page.evaluate(() => window.scrollTo(0, window.innerHeight * 0.7));
  await page.waitForSelector('.cookie-note', { timeout: 3000 });
  const cookieGlass = await page.locator('.cookie-note').evaluate((el) => {
    const s = getComputedStyle(el);
    return s.backdropFilter || s.webkitBackdropFilter || 'none';
  });
  check(cookieGlass.includes('blur('), 'desktop: cookie notice uses glassmorphism', cookieGlass);
  check((await page.locator('.cookie-note').innerText()).includes('追踪 Cookie'), 'desktop: cookie copy explains local-only storage');
  await page.waitForTimeout(300);
  await shot(page, 'd-cookie.png');
  await page.locator('.cookie-note .btn-primary').click();
  await page.waitForFunction(() => !document.querySelector('.cookie-note'), null, { timeout: 2500 });
  check(
    (await page.evaluate(() => localStorage.getItem('prism:cookie-choice'))) === 'accepted',
    'desktop: cookie choice persisted in localStorage',
  );

  // Theme atmosphere switcher
  check((await page.locator('.nav-atmo .atmo-option').count()) === 3, 'desktop: three atmosphere palettes available');
  await page.locator('.nav-atmo .atmo-option').nth(1).click();
  await page.waitForTimeout(500);
  check(
    (await page.evaluate(() => document.documentElement.dataset.atmosphere)) === 'solstice' &&
      (await page.evaluate(() => localStorage.getItem('prism:atmosphere'))) === 'solstice',
    'desktop: Solstice atmosphere switches and persists',
  );
  check(
    (await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--g1a').trim())) === '#ffb347',
    'desktop: atmosphere swaps accent tokens',
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(700);
  await shot(page, 'd-atmo-solstice.png');
  await page.locator('.nav-atmo .atmo-option').nth(2).click();
  await page.waitForTimeout(400);
  check(
    (await page.evaluate(() => document.documentElement.dataset.atmosphere)) === 'abyss',
    'desktop: Abyss atmosphere switches',
  );
  await page.locator('.nav-atmo .atmo-option').nth(0).click();
  await page.waitForTimeout(400);
  check(
    (await page.evaluate(() => document.documentElement.dataset.atmosphere)) === 'aurora',
    'desktop: Aurora atmosphere restores',
  );

  // Overview: everything in one place
  await page.locator('.overview-btn').click();
  await page.waitForSelector('dialog.overview-dialog[open]', { timeout: 3000 });
  await page.waitForTimeout(500);
  const overviewState = await page.evaluate(() => ({
    stats: document.querySelectorAll('.overview .ov-stat').length,
    columns: document.querySelectorAll('.overview .ov-col').length,
    rows: document.querySelectorAll('.overview .ov-row').length,
    scrollable: (() => {
      const el = document.querySelector('.overview');
      return el ? el.scrollHeight >= el.clientHeight : false;
    })(),
  }));
  check(overviewState.stats === 4 && overviewState.columns === 4, 'desktop: overview shows 4 stats and 4 content columns');
  check(overviewState.rows === 35, 'desktop: overview lists all 35 items (6 works, 9 honors, 6 skills, 6 journey, 8 assets)', `rows=${overviewState.rows}`);
  await shot(page, 'd-overview.png');

  await page.locator('.overview .ov-col').first().locator('.ov-row').first().click();
  await page.waitForSelector('dialog.work-dialog[open]', { timeout: 3000 });
  check(
    (await page.locator('#work-dialog-title').innerText()).includes('作品 01 标题'),
    'desktop: overview row opens the matching case study',
  );
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.work-dialog[open]'), null, { timeout: 3000 });

  await page.locator('.overview-btn').click();
  await page.waitForSelector('dialog.overview-dialog[open]', { timeout: 3000 });
  await page.locator('.overview__foot .btn-primary').click();
  await page.waitForFunction(
    () => {
      const top = document.getElementById('contact')?.getBoundingClientRect().top ?? 9999;
      return top > -80 && top < 320;
    },
    null,
    { timeout: 5000 },
  );
  check(true, 'desktop: overview CTA jumps to contact');
  await page.waitForTimeout(700);
  await dismissCookie(page);

  // Works section: filter, cards, dialog
  await scrollToSection(page, 'work', -72);
  await page.waitForTimeout(800);
  overflow = await overflowInfo(page);
  check(overflow.scrollWidth <= overflow.innerWidth + 1, 'desktop: no horizontal overflow in works');
  check((await page.locator('.filter-chip').count()) === 5, 'desktop: five category filters');

  const waitCards = (n) =>
    page.waitForFunction((count) => document.querySelectorAll('.work-card').length === count, n, { timeout: 4000 });

  await page.locator('.filter-chip').nth(1).click(); // 产品与界面 -> 2
  await waitCards(2);
  check(true, 'desktop: filter narrows works to Product & UI (2)');
  await page.locator('.filter-chip').nth(2).click(); // 网站与应用 -> 2
  await waitCards(2);
  check(
    (await page.locator('.work-card__heading h3').allInnerTexts()).every((text) => /作品 0[25] 标题/.test(text)),
    'desktop: Web & Apps filter shows slots 02 and 05',
  );
  await page.locator('.filter-chip').nth(3).click(); // 品牌与视觉 -> 1 solo
  await waitCards(1);
  check(
    await page.locator('.works-grid').evaluate((el) => el.classList.contains('works-grid--solo')),
    'desktop: single-result filter uses solo feature layout',
  );
  await page.waitForTimeout(350);
  await shot(page, 'd-works-solo.png');
  await page.locator('.filter-chip').nth(4).click(); // 动效与实验 -> 1
  await waitCards(1);
  check(
    (await page.locator('.work-card__heading h3').innerText()).includes('作品 04 标题'),
    'desktop: Motion & Lab filter shows slot 04',
  );
  await page.locator('.filter-chip').nth(0).click(); // all
  await waitCards(6);
  await page.waitForTimeout(650);
  check((await page.locator('.work-card').count()) === 6, 'desktop: clearing filter restores six cards');
  await shot(page, 'd-works.png');

  // Distinct card effects present as data attributes
  const effects = await page.locator('.work-card').evaluateAll((cards) => cards.map((card) => card.getAttribute('data-effect')));
  check(new Set(effects).size === 6, 'desktop: six cards carry six distinct interaction effects', effects.join(','));

  // Hover proves a card reaction (computed transform variables / box shadow)
  const firstCard = page.locator('.work-card').first();
  await firstCard.hover({ position: { x: 180, y: 140 } });
  await page.waitForTimeout(450);
  const hoverVars = await firstCard.evaluate((el) => ({
    rx: el.style.getPropertyValue('--rx'),
    ry: el.style.getPropertyValue('--ry'),
    mx: el.style.getPropertyValue('--mx'),
  }));
  check(hoverVars.rx !== '' && hoverVars.ry !== '', 'desktop: pointer tilt variables update on hover', JSON.stringify(hoverVars));

  // Direct placeholder link stays on page + toast
  const urlBefore = page.url();
  await page.locator('.work-card__direct').first().click();
  await page.waitForSelector('.toast', { timeout: 3000 });
  check(
    (await page.locator('.toast').last().innerText()).includes('占位链接'),
    'desktop: placeholder project link explains itself via toast',
  );
  check(page.url() === urlBefore, 'desktop: placeholder link does not navigate');

  // Case dialog
  await page.locator('.work-card__open').first().click();
  await page.waitForSelector('dialog.work-dialog[open]', { timeout: 3000 });
  await page.waitForTimeout(450);
  check(
    (await page.locator('#work-dialog-title').innerText()).includes('作品 01 标题'),
    'desktop: case dialog opens selected work',
  );
  const dialogGlass = await page.locator('.work-dialog__panel').evaluate((el) => {
    const s = getComputedStyle(el);
    return s.backdropFilter || s.webkitBackdropFilter || 'none';
  });
  check(dialogGlass.includes('blur('), 'desktop: case dialog panel is glassmorphic');
  await shot(page, 'd-work-dialog.png');
  const title1 = await page.locator('#work-dialog-title').innerText();
  await page.locator('.case-nav--next').click();
  await page.waitForFunction((prev) => document.getElementById('work-dialog-title')?.innerText !== prev, title1, { timeout: 3000 });
  check(
    (await page.locator('#work-dialog-title').innerText()).includes('作品 02 标题'),
    'desktop: next case button navigates between works',
  );
  await page.locator('.work-dialog__links a').first().click();
  await page.waitForTimeout(250);
  check(page.url() === urlBefore, 'desktop: dialog placeholder link keeps page');
  check((await page.locator('.toast').count()) > 0, 'desktop: dialog placeholder link shows toast');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.work-dialog[open]'), null, { timeout: 3000 });
  check(true, 'desktop: Escape closes case dialog');

  // Honors: all visible, notes visible
  await scrollToSection(page, 'honors', -72);
  await page.waitForTimeout(900);
  const honorsState = await page.evaluate(() => {
    const notes = Array.from(document.querySelectorAll('.honor-card__note'));
    return {
      featuredTitle: document.querySelector('.honor-featured__title')?.textContent || '',
      cards: document.querySelectorAll('.honor-card').length,
      notesVisible: notes.length > 0 && notes.every((el) => el.getBoundingClientRect().height > 0 && getComputedStyle(el).visibility !== 'hidden'),
      cardsVisible: Array.from(document.querySelectorAll('.honor-card')).every((el) => el.getBoundingClientRect().height > 80),
    };
  });
  check(honorsState.cards === 8 && honorsState.cardsVisible, 'desktop: honor wall shows all 8 cards expanded');
  check(honorsState.notesVisible, 'desktop: honor notes are visible without clicking');
  check(honorsState.featuredTitle.includes('焦点荣誉标题占位'), 'desktop: featured honor shown prominently');
  await shot(page, 'd-honors.png');

  // About & skills
  await scrollToSection(page, 'about', -72);
  await page.waitForTimeout(900);
  check((await page.locator('.about__bio p').count()) >= 3, 'desktop: bio paragraphs rendered');
  check((await page.locator('.skill-card').count()) === 6, 'desktop: all six skills visible by default');
  check((await page.locator('.skill-card h4').allInnerTexts()).every((text) => text.includes('能力')), 'desktop: skills are placeholder slots');
  await shot(page, 'd-about.png');

  // Journey: print / PDF
  await scrollToSection(page, 'journey', -72);
  await page.waitForTimeout(900);
  check((await page.locator('.timeline-card').count()) === 4 && (await page.locator('.edu-card').count()) === 2, 'desktop: journey shows 4 roles and 2 education cards');
  check((await page.locator('.toolkit__row').count()) === 4, 'desktop: toolkit groups rendered');
  await shot(page, 'd-journey.png');
  await page.emulateMedia({ media: 'print' });
  const printState = await page.evaluate(() => ({
    work: getComputedStyle(document.getElementById('work')).display,
    hero: getComputedStyle(document.getElementById('home')).display,
    header: getComputedStyle(document.querySelector('.print-header')).display,
    journey: getComputedStyle(document.getElementById('journey')).display,
    footer: getComputedStyle(document.querySelector('.site-footer')).display,
  }));
  check(
    printState.work === 'none' && printState.hero === 'none' && printState.header === 'flex' && printState.journey !== 'none' && printState.footer === 'none',
    'desktop: print stylesheet outputs only the CV',
    JSON.stringify(printState),
  );
  await page.pdf({ path: path.join(OUT, 'print-cv.pdf'), format: 'A4', printBackground: true });
  const pdf = await stat(path.join(OUT, 'print-cv.pdf'));
  check(pdf.size > 15_000, 'desktop: CV print exports a real PDF', `${Math.round(pdf.size / 1024)}KB`);
  await page.emulateMedia({ media: 'screen' });

  // Vault: all categories visible, video lightbox, IP palette
  await scrollToSection(page, 'vault', -72);
  await page.waitForTimeout(900);
  const vaultState = await page.evaluate(() => ({
    groups: document.querySelectorAll('.vault-group').length,
    images: document.querySelectorAll('.asset-grid--images .asset-card').length,
    motion: document.querySelectorAll('.asset-grid--motion .asset-card').length,
    ip: document.querySelectorAll('.asset-grid--ip .asset-card').length,
    inert: document.querySelectorAll('#vault [inert]').length,
  }));
  check(
    vaultState.groups === 3 && vaultState.images === 4 && vaultState.motion === 2 && vaultState.ip === 2 && vaultState.inert === 0,
    'desktop: vault shows all three categories and eight assets without accordions',
    JSON.stringify(vaultState),
  );
  await shot(page, 'd-vault.png');

  await page.locator('.asset-grid--motion .asset-card').first().scrollIntoViewIfNeeded();
  await page.locator('.asset-grid--motion .asset-card').first().click();
  await page.waitForSelector('dialog.asset-dialog[open]', { timeout: 3000 });
  check(
    (await page.locator('#asset-dialog-title').innerText()).includes('视频 01 标题'),
    'desktop: video asset opens in glass lightbox',
  );
  await page.waitForTimeout(1300);
  const videoState = await page.locator('.asset-stage video').evaluate((video) => ({
    src: video.currentSrc || video.querySelector('source')?.src || '',
    readyState: video.readyState,
    duration: Number.isFinite(video.duration) ? video.duration : 0,
  }));
  check(
    videoState.src.includes('video-loop-01.mp4') && videoState.readyState >= 2 && videoState.duration > 5,
    'desktop: demo MP4 actually decodes',
    JSON.stringify(videoState),
  );
  await shot(page, 'd-asset-dialog.png');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(500);
  check(
    (await page.locator('#asset-dialog-title').innerText()).includes('视频 02 标题'),
    'desktop: arrow key navigates assets',
  );
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(350);
  check((await page.locator('#asset-dialog-title').innerText()).includes('视频 01 标题'), 'desktop: arrow key navigates back');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.asset-dialog[open]'), null, { timeout: 3000 });

  await page.locator('.asset-grid--ip .asset-card').first().scrollIntoViewIfNeeded();
  await page.locator('.asset-grid--ip .asset-card').first().click();
  await page.waitForSelector('dialog.asset-dialog[open]', { timeout: 3000 });
  await page.waitForTimeout(450);
  check((await page.locator('.asset-swatches li').count()) === 4, 'desktop: IP lightbox shows four-colour palette');
  await shot(page, 'd-ip-dialog.png');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.asset-dialog[open]'), null, { timeout: 3000 });

  // Contact: validation, success + confetti, fallback, copy email
  await scrollToSection(page, 'contact', -72);
  await page.waitForTimeout(800);
  await page.locator('.btn-send').click();
  await page.waitForSelector('.field-error');
  check((await page.locator('.field-error').count()) >= 4, 'desktop: empty contact submit shows inline errors');
  check((await page.getAttribute('#contact-name', 'aria-invalid')) === 'true', 'desktop: invalid field marked aria-invalid');
  check((await page.evaluate(() => document.activeElement?.id)) === 'contact-name', 'desktop: focus jumps to first invalid field');
  await shot(page, 'd-form-errors.png');

  const fillForm = async () => {
    await page.fill('#contact-name', '访客甲');
    await page.fill('#contact-email', 'visitor@example.com');
    await page.locator('.topic-chip').nth(1).click();
    await page.fill('#contact-message', '这是一封用于端到端验证的占位来信，希望聊聊一个新的作品集项目。');
    await page.locator('.consent-label .checkbox-ui').click();
  };

  let capturedPayload = null;
  await page.route('**/api/contact', async (route) => {
    capturedPayload = JSON.parse(route.request().postData() || '{}');
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, delivered: true }) });
  });
  await fillForm();
  check((await page.locator('.field-error').count()) === 0, 'desktop: errors clear once fields are valid');
  await page.locator('.btn-send').click();
  await page.waitForSelector('.form-result', { timeout: 7000 });
  check((await page.locator('.form-result h3').innerText()).includes('信已寄出'), 'desktop: successful send shows result state');
  check(
    capturedPayload &&
      capturedPayload.topic === 'project' &&
      capturedPayload.website === '' &&
      capturedPayload.consent === true &&
      typeof capturedPayload.startedAt === 'number',
    'desktop: form posts validated payload with timestamp',
  );
  check((await page.locator('canvas').count()) >= 1, 'desktop: confetti canvas is created on success');
  await page.waitForTimeout(350);
  await shot(page, 'd-form-success.png');

  // Reset + static fallback
  await page.locator('.form-result__actions .btn-primary').click();
  await page.waitForSelector('#contact-name');
  await page.unroute('**/api/contact');
  await page.route('**/api/contact', async (route) => {
    await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, code: 'MAIL_NOT_CONFIGURED' }) });
  });
  await fillForm();
  await page.locator('.btn-send').click();
  await page.waitForSelector('.form-result', { timeout: 7000 });
  check((await page.locator('.form-result h3').innerText()).includes('已为你备好邮件'), 'desktop: 503 falls back to mailto draft');
  await page.waitForTimeout(400);
  await shot(page, 'd-form-fallback.png');
  await page.unroute('**/api/contact');

  await page.locator('.contact__direct .btn-glass').click();
  await page.waitForTimeout(350);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  check(clip === 'your.name@example.com', 'desktop: copy email writes placeholder address to clipboard', clip);

  // Privacy dialog from footer
  await page.locator('.footer__privacy').scrollIntoViewIfNeeded();
  await page.locator('.footer__privacy').click();
  await page.waitForSelector('dialog.privacy-dialog[open]', { timeout: 3000 });
  const privacy = page.locator('dialog.privacy-dialog[open]');
  check(
    (await privacy.locator('.privacy-panel__body p').count()) === 4,
    'desktop: privacy & cookie note has four explanations',
  );
  await page.waitForTimeout(400);
  await shot(page, 'd-privacy.png');
  await privacy.locator('.btn-primary').click();
  await page.waitForFunction(() => !document.querySelector('dialog.privacy-dialog[open]'), null, { timeout: 3000 });
  check(true, 'desktop: privacy dialog closes');

  // Footer credits, placeholder social, back to top
  check((await page.locator('.footer__credits li').count()) === 6, 'desktop: open-source credits listed in footer');
  const beforeSocial = page.url();
  await page.locator('.footer__col a[target="_blank"]').first().click();
  await page.waitForTimeout(250);
  check(page.url() === beforeSocial, 'desktop: placeholder social link does not navigate');
  await page.locator('.footer__top').click();
  await page.waitForFunction(() => window.scrollY < 40, null, { timeout: 5000 });
  check(true, 'desktop: back-to-top returns to hero');
  await page.waitForTimeout(600);
  await shot(page, 'd-footer.png');

  // Language switch + persistence
  await page.locator('.lang-btn').click();
  await page.waitForTimeout(450);
  check((await page.evaluate(() => document.documentElement.lang)) === 'en', 'desktop: language toggle sets html lang to en');
  check((await page.locator('.hero__title').innerText()).includes('[ YOUR NAME ]'), 'desktop: English hero copy renders');
  check((await page.title()).includes('PRISM Portfolio Template'), 'desktop: document title syncs to English');
  await page.waitForTimeout(500);
  await shot(page, 'd-en-hero.png');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.app.is-booted', { timeout: 10000 });
  check(
    (await page.evaluate(() => document.documentElement.lang)) === 'en' &&
      (await page.locator('.hero__title').innerText()).includes('[ YOUR NAME ]'),
    'desktop: language choice persists after reload',
  );
  await page.locator('.lang-btn').click();
  await page.waitForTimeout(300);
  check((await page.evaluate(() => document.documentElement.lang)) === 'zh-CN', 'desktop: toggling back restores Chinese');

  await context.close();
}

/* ========================================================================== */
async function mobileFlow(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  watch(page, 'mobile');

  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.app.is-booted', { timeout: 12000 });
  await page.waitForTimeout(1100);
  let overflow = await overflowInfo(page);
  check(overflow.scrollWidth <= overflow.innerWidth + 1, 'mobile: no horizontal overflow at hero', JSON.stringify(overflow));
  await shot(page, 'm-hero.png');

  // Menu
  check(await page.locator('.menu-btn').isVisible(), 'mobile: menu button visible');
  check(!(await page.locator('.main-nav').isVisible()), 'mobile: desktop nav hidden');
  await page.locator('.menu-btn').click();
  await page.waitForSelector('dialog.menu-dialog[open]', { timeout: 3000 });
  check((await page.locator('.menu-nav a').count()) === 7, 'mobile: menu lists seven chapters');
  check((await page.locator('.menu-panel .atmo-option').count()) === 3, 'mobile: menu exposes three atmospheres');
  await page.waitForTimeout(500);
  await shot(page, 'm-menu.png');
  await page.locator('.menu-nav a[href="#work"]').click();
  await page.waitForFunction(() => !document.querySelector('dialog.menu-dialog[open]'), null, { timeout: 3000 });
  await page.waitForFunction(
    () => {
      const top = document.getElementById('work')?.getBoundingClientRect().top ?? 9999;
      return top > -60 && top < 220;
    },
    null,
    { timeout: 5000 },
  );
  check(true, 'mobile: menu selection closes and scrolls to Work');
  await page.waitForTimeout(850);
  await dismissCookie(page);

  overflow = await overflowInfo(page);
  check(overflow.scrollWidth <= overflow.innerWidth + 1, 'mobile: no horizontal overflow at Work', JSON.stringify(overflow));

  // Filters (touch)
  await page.locator('.filter-chip').nth(1).click();
  await page.waitForFunction(() => document.querySelectorAll('.work-card').length === 2, null, { timeout: 4000 });
  check(true, 'mobile: filter chips work with touch');
  await page.waitForTimeout(500);
  await shot(page, 'm-works.png');
  await page.locator('.filter-chip').nth(0).click();
  await page.waitForFunction(() => document.querySelectorAll('.work-card').length === 6, null, { timeout: 4000 });
  await page.waitForTimeout(500);

  // Work dialog on mobile
  await page.locator('.work-card__open').first().click();
  await page.waitForSelector('dialog.work-dialog[open]', { timeout: 3000 });
  await page.waitForTimeout(550);
  const mobileDialog = await page.evaluate(() => {
    const dlg = document.querySelector('dialog.work-dialog[open]');
    const panel = document.querySelector('.work-dialog__panel');
    return {
      dlgW: dlg?.getBoundingClientRect().width,
      panelW: panel?.getBoundingClientRect().width,
      sw: document.documentElement.scrollWidth,
      iw: innerWidth,
    };
  });
  check(
    mobileDialog.dlgW === 390 && mobileDialog.panelW === 390 && mobileDialog.sw <= mobileDialog.iw + 1,
    'mobile: case dialog is a full-width glass sheet without overflow',
    JSON.stringify(mobileDialog),
  );
  await shot(page, 'm-work-dialog.png');
  await page.locator('.work-dialog .dialog-close').click();
  await page.waitForFunction(() => !document.querySelector('dialog.work-dialog[open]'), null, { timeout: 3000 });
  check(true, 'mobile: case dialog closes');

  // Honors / About / Journey / Vault / Contact screenshots + overflow
  for (const id of ['honors', 'about', 'journey', 'vault', 'contact']) {
    await scrollToSection(page, id, -70);
    await page.waitForTimeout(750);
    await dismissCookie(page);
    const info = await overflowInfo(page);
    if (info.scrollWidth > info.innerWidth + 1) check(false, `mobile: overflow at #${id}`, JSON.stringify(info));
    await shot(page, `m-${id}.png`);
  }
  check(true, 'mobile: sections traversed without horizontal overflow');

  // Mobile overview
  await page.locator('.overview-btn').click();
  await page.waitForSelector('dialog.overview-dialog[open]', { timeout: 3000 });
  await page.waitForTimeout(450);
  const ovFit = await page.evaluate(() => {
    const el = document.querySelector('.overview');
    return el ? { w: Math.round(el.getBoundingClientRect().width), sw: el.scrollWidth, cw: el.clientWidth, rows: document.querySelectorAll('.overview .ov-row').length } : null;
  });
  check(
    ovFit && ovFit.rows === 35 && ovFit.sw <= ovFit.cw + 1 && ovFit.w <= 390,
    'mobile: overview fits viewport and still lists all 35 items',
    JSON.stringify(ovFit),
  );
  await shot(page, 'm-overview.png');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.overview-dialog[open]'), null, { timeout: 3000 });

  // Asset lightbox on mobile
  await scrollToSection(page, 'vault', -70);
  await page.waitForTimeout(700);
  await page.locator('.asset-grid--ip .asset-card').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.locator('.asset-grid--ip .asset-card').first().click();
  await page.waitForSelector('dialog.asset-dialog[open]', { timeout: 3000 });
  await page.waitForTimeout(500);
  const assetFit = await page.evaluate(() => {
    const panel = document.querySelector('.asset-dialog__panel');
    return { sw: document.documentElement.scrollWidth, iw: innerWidth, pw: panel?.getBoundingClientRect().width, ps: panel?.scrollWidth };
  });
  check(
    assetFit.sw <= assetFit.iw + 1 && assetFit.pw === 390 && assetFit.ps <= 391,
    'mobile: asset lightbox fits viewport',
    JSON.stringify(assetFit),
  );
  await shot(page, 'm-asset-dialog.png');
  await page.locator('.asset-close').click();
  await page.waitForFunction(() => !document.querySelector('dialog.asset-dialog[open]'), null, { timeout: 3000 });

  // Contact validation on mobile
  await scrollToSection(page, 'contact', -70);
  await page.waitForTimeout(700);
  await dismissCookie(page);
  await page.locator('.btn-send').scrollIntoViewIfNeeded();
  await page.locator('.btn-send').click();
  await page.waitForSelector('.field-error');
  check((await page.locator('.field-error').count()) >= 4, 'mobile: inline validation works on touch');
  await page.locator('.contact__panel').scrollIntoViewIfNeeded();
  await page.waitForTimeout(350);
  await shot(page, 'm-contact-errors.png');

  await context.close();
}

/* ========================================================================== */
async function reducedMotionFlow(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  watch(page, 'reduced');

  const started = Date.now();
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.app.is-booted', { timeout: 6000 });
  const bootMs = Date.now() - started;
  await page.waitForTimeout(350);
  check(bootMs < 1800, 'reduced-motion: intro is skipped promptly', `${bootMs}ms`);
  check((await page.locator('.preloader').count()) === 0, 'reduced-motion: preloader is gone');
  const state = await page.evaluate(() => {
    const ticker = document.querySelector('.ticker__track');
    const beam = document.querySelector('.border-beam');
    const orbit = document.querySelector('.prism-mark__orbit');
    const line = document.querySelector('.line-inner');
    return {
      ticker: ticker ? getComputedStyle(ticker).display : 'missing',
      beam: beam ? getComputedStyle(beam).display : 'missing',
      orbit: orbit ? getComputedStyle(orbit).animationName : 'missing',
      line: line ? getComputedStyle(line).transform : 'missing',
    };
  });
  check(state.ticker === 'none' && state.beam === 'none', 'reduced-motion: marquee and border beam disabled', JSON.stringify(state));
  check(state.orbit === 'none', 'reduced-motion: continuous logo orbit animation disabled');
  check(state.line === 'none' || state.line === 'matrix(1, 0, 0, 1, 0, 0)', 'reduced-motion: hero lines not translated');
  check((await page.locator('.atmosphere canvas').count()) >= 1 || (await page.locator('.atmosphere').getAttribute('data-webgl')) === 'false', 'reduced-motion: shader still mounts (static speed 0) or fallback used');
  await shot(page, 'reduced-hero.png');

  await scrollToSection(page, 'work', -60);
  await page.waitForTimeout(900);
  const cardState = await page.locator('.work-card').first().evaluate((el) => ({
    opacity: getComputedStyle(el).opacity,
    transform: getComputedStyle(el).transform,
  }));
  check(Number(cardState.opacity) > 0.9, 'reduced-motion: scrolled works become visible', JSON.stringify(cardState));
  await context.close();
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({
    executablePath: findBrowser(),
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist'],
  });
  try {
    await desktopFlow(browser);
    await mobileFlow(browser);
    await reducedMotionFlow(browser);
  } catch (error) {
    failed += 1;
    console.error('\nE2E run aborted:', error.message);
  } finally {
    await browser.close();
  }

  const passed = results.filter((r) => r.ok).length;
  console.log('\n================ E2E SUMMARY ================');
  console.log(`checks passed: ${passed}/${results.length}`);
  if (consoleWarnings.length) {
    console.log(`console warnings/errors observed (${consoleWarnings.length}):`);
    consoleWarnings.slice(0, 10).forEach((line) => console.log(`  - ${line}`));
  }
  if (consoleErrors.length) {
    console.log(`unexpected console/page errors (${consoleErrors.length}):`);
    consoleErrors.slice(0, 10).forEach((line) => console.log(`  - ${line}`));
    failed += consoleErrors.length;
  } else {
    console.log('unexpected console/page errors: 0');
  }
  console.log(`FAILED: ${failed}`);
  if (failed > 0) process.exitCode = 1;
}

main();
