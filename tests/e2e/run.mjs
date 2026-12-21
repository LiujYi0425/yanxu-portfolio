/**
 * End-to-end verification with real Chromium (Playwright core + installed Chrome).
 * Usage: node tests/e2e/run.mjs [baseUrl]
 * Set E2E_SCREENSHOTS=0 to skip screenshots.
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
    '/usr/bin/chromium-browser',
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

async function overflowInfo(page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
}

async function scrollToSection(page, id, offset = 0) {
  await page.evaluate(
    ({ sectionId, extra }) => {
      const el = document.getElementById(sectionId);
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY + extra;
      window.scrollTo({ top, behavior: 'instant' });
    },
    { sectionId: id, extra: offset },
  );
}

async function shot(page, name) {
  if (!SHOTS) return;
  await page.screenshot({ path: path.join(OUT, name) });
}

async function beforeAll() {
  await mkdir(OUT, { recursive: true });
}

/* ========================================================================== */
/* Desktop flow                                                                */
/* ========================================================================== */
async function desktopFlow(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await context.newPage();
  watch(page, 'desktop');

  const started = Date.now();
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  const hadPreloader = await page.locator('.preloader').count();
  await page.waitForSelector('.app.is-booted', { timeout: 9000 });
  const bootMs = Date.now() - started;
  check(bootMs < 6000, 'desktop: intro completes and site boots', `${bootMs}ms, loader node=${hadPreloader}`);
  await page.waitForTimeout(900);

  check((await page.locator('.preloader').count()) === 0, 'desktop: preloader unmounts after intro');
  check(
    (await page.locator('.hero h1').innerText()).includes('以代码为砚'),
    'desktop: hero headline renders Chinese display type',
  );
  check((await page.locator('.primary-nav .nav-link').count()) === 7, 'desktop: seven chapter links in header nav');
  check((await page.locator('.hero .ink-field').count()) === 1, 'desktop: moon-window canvas is mounted');

  let overflow = await overflowInfo(page);
  check(overflow.scrollWidth <= overflow.innerWidth + 1, 'desktop: no horizontal overflow at hero', JSON.stringify(overflow));

  // Theme toggle + persistence
  await page.click('.theme-toggle');
  check(
    (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark',
    'desktop: theme toggle switches to Night Ink',
  );
  check(
    (await page.evaluate(() => localStorage.getItem('yanxu:theme'))) === 'dark',
    'desktop: theme preference persisted to localStorage',
  );
  await page.waitForTimeout(350);
  await page.click('.theme-toggle');
  check(
    (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light',
    'desktop: theme toggle returns to Rice Paper',
  );

  // Header CTA + nav smooth scroll + scroll spy
  await page.click('.primary-nav a[href="#works"]');
  await page.waitForFunction(
    () => {
      const el = document.getElementById('works');
      if (!el) return false;
      const top = el.getBoundingClientRect().top;
      return top > -40 && top < 220 && /works/.test(location.hash);
    },
    null,
    { timeout: 6000 },
  );
  await page.waitForTimeout(700);
  check(
    await page.locator('.primary-nav a[href="#works"]').evaluate((el) => el.classList.contains('is-active')),
    'desktop: scroll spy marks active chapter',
  );
  check(
    await page.locator('.site-header').evaluate((el) => el.classList.contains('is-condensed')),
    'desktop: header condenses into glass bar after scrolling',
  );

  // Preface · Six Disciplines tabs (click + keyboard)
  await scrollToSection(page, 'preface', -70);
  await page.waitForTimeout(700);
  await page.click('#practice-tab-paint');
  check(
    (await page.getAttribute('#practice-tab-paint', 'aria-selected')) === 'true' &&
      (await page.getAttribute('#practice-panel', 'aria-labelledby')) === 'practice-tab-paint',
    'desktop: discipline tab click updates panel',
  );
  await page.keyboard.press('ArrowDown');
  check(
    (await page.getAttribute('#practice-tab-motion', 'aria-selected')) === 'true',
    'desktop: arrow keys move between discipline tabs',
  );
  await page.waitForTimeout(450);
  await shot(page, 'd-preface-tabs.png');

  // Works · filter (View Transitions or fallback)
  await scrollToSection(page, 'works', -70);
  await page.waitForTimeout(700);
  check((await page.locator('.works-cell').count()) === 6, 'desktop: six works rendered initially');
  await page.locator('.filter-chip').nth(2).click(); // 视觉与品牌 (one work, rendered as a solo feature)
  await page.waitForFunction(() => document.querySelectorAll('.works-cell').length === 1, null, { timeout: 4000 });
  const brandCards = await page.locator('.works-cell').allInnerTexts();
  check(
    brandCards.length === 1 && /山外/.test(brandCards[0]),
    'desktop: filter shows only Brand & Visual work',
    `count=${brandCards.length}`,
  );
  check(
    (await page.locator('.works-grid').evaluate((el) => el.classList.contains('works-grid--solo'))),
    'desktop: single filtered result gets solo feature layout',
  );
  check(
    (await page.locator('.works-count').innerText()).replace(/\s+/g, ' ').includes('1'),
    'desktop: live works counter updates',
  );
  await page.waitForTimeout(650);
  await shot(page, 'd-works-filtered.png');

  // Clear filter
  await page.locator('.filter-chip').nth(0).click();
  await page.waitForFunction(() => document.querySelectorAll('.works-cell').length === 6, null, { timeout: 4000 });
  check((await page.locator('.works-cell').count()) === 6, 'desktop: clearing filter restores all six works');
  await page.waitForTimeout(600);

  // Direct demo link must toast, not navigate
  const urlBefore = page.url();
  await page.locator('.works-cell .work-direct').first().click();
  await page.waitForSelector('.toast', { timeout: 3000 });
  check(
    (await page.locator('.toast').last().innerText()).includes('示例外链'),
    'desktop: placeholder outbound link explains itself via toast',
  );
  check(page.url() === urlBefore, 'desktop: placeholder link does not navigate away');

  // Work dialog
  await page.locator('.works-cell .work-open').first().click();
  await page.waitForSelector('dialog.work-dialog[open]', { timeout: 3000 });
  check(
    (await page.locator('#work-dialog-title').innerText()).includes('栖迟'),
    'desktop: work dialog opens with the selected case study',
  );
  await page.waitForTimeout(500);
  await shot(page, 'd-work-dialog.png');

  const firstTitle = await page.locator('#work-dialog-title').innerText();
  await page.locator('.wd-nav-btn--next').click();
  await page.waitForFunction(
    (prev) => document.getElementById('work-dialog-title')?.innerText !== prev,
    firstTitle,
    { timeout: 3000 },
  );
  check(
    (await page.locator('#work-dialog-title').innerText()).includes('墨盘'),
    'desktop: dialog next button navigates between works',
  );

  // Placeholder link inside dialog
  await page.locator('.wd-links a.btn').first().click();
  await page.waitForTimeout(250);
  check(page.url() === urlBefore, 'desktop: dialog placeholder link stays on page');
  check((await page.locator('.toast').count()) > 0, 'desktop: dialog placeholder link shows toast');

  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.work-dialog')?.hasAttribute('open'), null, {
    timeout: 3000,
  });
  check(true, 'desktop: Escape closes the work dialog');
  await page.waitForTimeout(250);
  check(
    await page.evaluate(() => Boolean(document.activeElement?.closest('.work-card'))),
    'desktop: focus returns to the triggering work card',
    await page.evaluate(() => document.activeElement?.className || document.activeElement?.tagName || ''),
  );

  // Honors accordion
  await scrollToSection(page, 'honors', -70);
  await page.waitForTimeout(800);
  const firstHonor = page.locator('.ledger-item details').first();
  await firstHonor.locator('summary').click();
  await page.waitForTimeout(300);
  check(await firstHonor.evaluate((el) => el.open), 'desktop: honor row expands to show jury note');
  check(await firstHonor.locator('.ledger-note').isVisible(), 'desktop: honor note is visible');
  await shot(page, 'd-honors-open.png');

  // Vitae · print stylesheet
  await scrollToSection(page, 'vitae', -70);
  await page.waitForTimeout(800);
  await page.emulateMedia({ media: 'print' });
  const printState = await page.evaluate(() => ({
    works: getComputedStyle(document.getElementById('works')).display,
    header: getComputedStyle(document.querySelector('.print-header')).display,
    vitae: getComputedStyle(document.getElementById('vitae')).display,
    footer: getComputedStyle(document.querySelector('.site-footer')).display,
  }));
  check(
    printState.works === 'none' && printState.header === 'flex' && printState.vitae !== 'none' && printState.footer === 'none',
    'desktop: print stylesheet outputs only the CV',
    JSON.stringify(printState),
  );
  await page.pdf({ path: path.join(OUT, 'print-cv.pdf'), format: 'A4', printBackground: true });
  const pdf = await stat(path.join(OUT, 'print-cv.pdf'));
  check(pdf.size > 20_000, 'desktop: CV print exports a non-trivial PDF', `${Math.round(pdf.size / 1024)}KB`);
  await page.emulateMedia({ media: 'screen' });

  // Archive · accordions + video lightbox + keyboard navigation
  await scrollToSection(page, 'archive', -70);
  await page.waitForTimeout(800);
  check(
    (await page.getAttribute('#archive-trigger-images', 'aria-expanded')) === 'true' &&
      (await page.getAttribute('#archive-trigger-motion', 'aria-expanded')) === 'false',
    'desktop: archive starts with first category open, others collapsed',
  );
  await page.click('#archive-trigger-motion');
  await page.waitForTimeout(750);
  check(
    (await page.getAttribute('#archive-trigger-motion', 'aria-expanded')) === 'true',
    'desktop: clicking a category expands its assets',
  );
  await shot(page, 'd-archive-video.png');

  await page.locator('.asset-grid--motion .asset-tile').first().click();
  await page.waitForSelector('dialog.asset-dialog[open]', { timeout: 3000 });
  check(
    (await page.locator('#asset-dialog-title').innerText()).includes('一盏'),
    'desktop: video asset opens in lightbox',
  );
  await page.waitForTimeout(1200);
  const videoState = await page.locator('.asset-stage video').evaluate((video) => ({
    src: video.currentSrc || video.querySelector('source')?.src || '',
    readyState: video.readyState,
    duration: Number.isFinite(video.duration) ? video.duration : 0,
  }));
  check(
    videoState.src.includes('video-incense.mp4') && videoState.readyState >= 2 && videoState.duration > 5,
    'desktop: demo MP4 actually decodes in the lightbox',
    JSON.stringify(videoState),
  );
  await shot(page, 'd-asset-dialog.png');

  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(500);
  check(
    (await page.locator('#asset-dialog-title').innerText()).includes('流动的边界'),
    'desktop: arrow keys advance asset lightbox',
  );
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(400);
  check(
    (await page.locator('#asset-dialog-title').innerText()).includes('一盏'),
    'desktop: arrow keys go back in asset lightbox',
  );
  await page.click('.asset-close');
  await page.waitForFunction(() => !document.querySelector('dialog.asset-dialog')?.hasAttribute('open'), null, {
    timeout: 3000,
  });
  check(true, 'desktop: asset lightbox closes with its button');

  await page.getByRole('button', { name: '全部展开' }).click();
  await page.waitForTimeout(700);
  check(
    (await page.locator('.archive-trigger[aria-expanded="true"]').count()) === 3,
    'desktop: "Expand all" opens every category',
  );
  await shot(page, 'd-archive-all.png');
  await page.getByRole('button', { name: '全部收起' }).click();
  await page.waitForTimeout(300);
  check(
    (await page.locator('.archive-trigger[aria-expanded="true"]').count()) === 0,
    'desktop: "Collapse all" closes every category',
  );

  // IP lightbox
  await page.click('#archive-trigger-ip');
  await page.waitForTimeout(700);
  await page.locator('.asset-grid--ip .asset-tile').first().click();
  await page.waitForSelector('dialog.asset-dialog[open]', { timeout: 3000 });
  check(
    (await page.locator('#asset-dialog-title').innerText()).includes('小砚'),
    'desktop: IP asset opens with details',
  );
  check(
    (await page.locator('.asset-swatches li').count()) === 4,
    'desktop: IP lightbox lists its four-colour palette',
  );
  await page.waitForTimeout(400);
  await shot(page, 'd-ip-dialog.png');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.asset-dialog')?.hasAttribute('open'), null, {
    timeout: 3000,
  });

  // Contact · validation, success, fallback
  await scrollToSection(page, 'contact', -70);
  await page.waitForTimeout(700);
  await page.locator('.btn-send').click();
  await page.waitForSelector('.field-error');
  const errorCount = await page.locator('.field-error').count();
  check(errorCount >= 4, 'desktop: submitting an empty form shows inline errors', `count=${errorCount}`);
  check(
    (await page.getAttribute('#contact-name', 'aria-invalid')) === 'true',
    'desktop: invalid field is marked aria-invalid',
  );
  check(
    (await page.evaluate(() => document.activeElement?.id)) === 'contact-name',
    'desktop: focus moves to the first invalid field',
  );
  await shot(page, 'd-form-errors.png');

  const fillForm = async () => {
    await page.fill('#contact-name', '测试访客');
    await page.fill('#contact-email', 'guest@example.com');
    await page.locator('.topic-chip').nth(1).click();
    await page.fill('#contact-message', '这是一封用于端到端测试的来信，想聊聊品牌官网的设计与开发合作。');
    await page.locator('.consent-label .checkbox-ui').click();
  };

  let capturedPayload = null;
  await page.route('**/api/contact', async (route) => {
    capturedPayload = JSON.parse(route.request().postData() || '{}');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, delivered: true }),
    });
  });

  await fillForm();
  check((await page.locator('.field-error').count()) === 0, 'desktop: errors clear once fields become valid');
  await page.locator('.btn-send').click();
  await page.waitForSelector('.form-result', { timeout: 7000 });
  check(
    (await page.locator('.form-result h3').innerText()).includes('信已寄出'),
    'desktop: successful API response shows sent state',
  );
  check(
    capturedPayload &&
      capturedPayload.topic === 'project' &&
      capturedPayload.website === '' &&
      typeof capturedPayload.startedAt === 'number' &&
      capturedPayload.consent === true,
    'desktop: form posts validated payload including timestamp',
    capturedPayload ? JSON.stringify({ topic: capturedPayload.topic, startedAt: typeof capturedPayload.startedAt }) : 'none',
  );
  await page.waitForTimeout(400);
  await shot(page, 'd-form-success.png');

  // Reset then test static-hosting fallback
  await page.locator('.result-actions .btn--ink').click();
  await page.waitForSelector('#contact-name');
  await page.unroute('**/api/contact');
  await page.route('**/api/contact', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ ok: false, code: 'MAIL_NOT_CONFIGURED' }),
    });
  });
  await fillForm();
  await page.locator('.btn-send').click();
  await page.waitForSelector('.form-result', { timeout: 7000 });
  check(
    (await page.locator('.form-result h3').innerText()).includes('已为你备好邮件'),
    'desktop: missing mail service falls back to mailto draft',
  );
  await page.waitForTimeout(400);
  await shot(page, 'd-form-fallback.png');
  await page.unroute('**/api/contact');

  // Copy email + social placeholder toasts
  await page.locator('.contact-direct .copy-btn').click();
  await page.waitForTimeout(350);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  check(clip === 'hello@yanxu.studio', 'desktop: copy email writes address to clipboard', clip);
  check((await page.locator('.toast').count()) > 0, 'desktop: copy action gives toast feedback');

  // Privacy dialog
  await page.locator('.site-footer .footer-privacy').scrollIntoViewIfNeeded();
  await page.locator('.site-footer .footer-privacy').click();
  await page.waitForSelector('dialog.privacy-dialog[open]', { timeout: 3000 });
  const privacy = page.locator('dialog.privacy-dialog[open]');
  check(
    (await privacy.locator('.privacy-box h2').innerText()).length > 0 &&
      (await privacy.locator('.privacy-body p').count()) === 4,
    'desktop: privacy note dialog explains data handling',
  );
  await shot(page, 'd-privacy-dialog.png');
  await privacy.locator('.privacy-box .btn').click();
  await page.waitForFunction(() => !document.querySelector('dialog.privacy-dialog[open]'), null, { timeout: 3000 });
  check(true, 'desktop: privacy dialog closes');

  // Footer social placeholder
  const footerSocial = page.locator('.site-footer .footer-contact a[target="_blank"]').first();
  await footerSocial.scrollIntoViewIfNeeded();
  const urlBeforeSocial = page.url();
  await footerSocial.click();
  await page.waitForTimeout(300);
  check(page.url() === urlBeforeSocial, 'desktop: placeholder social link does not leave the page');

  // Back to top
  await page.locator('.to-top').scrollIntoViewIfNeeded();
  await page.locator('.to-top').click();
  await page.waitForFunction(() => window.scrollY < 40, null, { timeout: 5000 });
  check(true, 'desktop: back-to-top returns to the cover');

  // English locale
  await page.click('.lang-toggle');
  await page.waitForTimeout(350);
  check(
    (await page.evaluate(() => document.documentElement.lang)) === 'en',
    'desktop: language toggle sets html lang to en',
  );
  check(
    (await page.locator('.hero h1').innerText()).includes('Code as inkstone'),
    'desktop: English hero copy renders',
  );
  check(
    (await page.title()).includes('YANXU — Portfolio'),
    'desktop: document title updates for English',
  );
  await page.waitForTimeout(500);
  await shot(page, 'd-en-hero.png');
  await scrollToSection(page, 'works', -70);
  await page.waitForTimeout(700);
  check(
    (await page.locator('.works .section-title').innerText()).includes('Selected Works'),
    'desktop: English section titles render',
  );
  await shot(page, 'd-en-works.png');

  // Persistence across reload
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.app.is-booted', { timeout: 9000 });
  check(
    (await page.evaluate(() => document.documentElement.lang)) === 'en' &&
      (await page.locator('.hero h1').innerText()).includes('Code as inkstone'),
    'desktop: language preference persists after reload',
    `boot=${Date.now() - started}ms`,
  );
  await page.click('.lang-toggle');
  await page.waitForTimeout(250);
  check(
    (await page.evaluate(() => document.documentElement.lang)) === 'zh-CN',
    'desktop: toggling back restores Chinese',
  );

  // Sections visual capture in Chinese (expanded archive already tested)
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  await shot(page, 'd-final-hero.png');

  await context.close();
}

/* ========================================================================== */
/* Mobile flow                                                                 */
/* ========================================================================== */
async function mobileFlow(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  watch(page, 'mobile');

  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.app.is-booted', { timeout: 9000 });
  await page.waitForTimeout(900);

  let overflow = await overflowInfo(page);
  check(overflow.scrollWidth <= overflow.innerWidth + 1, 'mobile: no horizontal overflow at hero', JSON.stringify(overflow));
  await shot(page, 'm-hero.png');

  // Menu dialog
  check(await page.locator('.menu-btn').isVisible(), 'mobile: menu button is visible');
  check(!(await page.locator('.primary-nav').isVisible()), 'mobile: desktop nav is hidden');
  await page.locator('.menu-btn').click();
  await page.waitForSelector('dialog.menu-dialog[open]', { timeout: 3000 });
  check((await page.locator('.menu-nav a').count()) === 7, 'mobile: menu lists seven chapters');
  await page.waitForTimeout(450);
  await shot(page, 'm-menu.png');
  await page.locator('.menu-nav a[href="#works"]').click();
  await page.waitForFunction(() => !document.querySelector('dialog.menu-dialog[open]'), null, { timeout: 3000 });
  await page.waitForFunction(
    () => {
      const top = document.getElementById('works')?.getBoundingClientRect().top ?? 9999;
      return /works/.test(location.hash) && top > -30 && top < 260;
    },
    null,
    { timeout: 6000 },
  );
  check(true, 'mobile: menu selection closes dialog and scrolls to chapter');
  await page.waitForTimeout(700);

  overflow = await overflowInfo(page);
  check(overflow.scrollWidth <= overflow.innerWidth + 1, 'mobile: no horizontal overflow at works', JSON.stringify(overflow));

  // Filter + card + dialog
  await page.locator('.filter-chip').nth(1).click();
  await page.waitForFunction(() => document.querySelectorAll('.works-cell').length === 2, null, { timeout: 4000 });
  check(true, 'mobile: works filter works with touch');
  await page.waitForTimeout(600);
  await shot(page, 'm-works-filtered.png');
  await page.locator('.filter-chip').nth(0).click();
  await page.waitForFunction(() => document.querySelectorAll('.works-cell').length === 6, null, { timeout: 4000 });
  await page.waitForTimeout(500);

  await page.locator('.works-cell .work-open').first().click();
  await page.waitForSelector('dialog.work-dialog[open]', { timeout: 3000 });
  await page.waitForTimeout(500);
  const dialogOverflow = await page.evaluate(() => {
    const box = document.querySelector('.work-dialog-box');
    return box ? { scrollWidth: box.scrollWidth, clientWidth: box.clientWidth } : null;
  });
  check(
    dialogOverflow && dialogOverflow.scrollWidth <= dialogOverflow.clientWidth + 1,
    'mobile: work dialog fits the viewport width',
    JSON.stringify(dialogOverflow),
  );
  await shot(page, 'm-work-dialog.png');
  await page.locator('.work-dialog .dialog-close').click();
  await page.waitForFunction(() => !document.querySelector('dialog.work-dialog[open]'), null, { timeout: 3000 });
  check(true, 'mobile: work dialog closes');

  // Archive
  await scrollToSection(page, 'archive', -70);
  await page.waitForTimeout(800);
  await page.locator('#archive-trigger-ip').click();
  await page.waitForTimeout(750);
  await page.locator('.asset-grid--ip .asset-tile').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot(page, 'm-archive-ip.png');
  await page.locator('.asset-grid--ip .asset-tile').first().click();
  await page.waitForSelector('dialog.asset-dialog[open]', { timeout: 3000 });
  await page.waitForTimeout(600);
  const assetOverflow = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth,
    box: document.querySelector('.asset-dialog-box')?.scrollWidth,
    client: document.querySelector('.asset-dialog-box')?.clientWidth,
  }));
  check(
    assetOverflow.sw <= assetOverflow.iw + 1 && assetOverflow.box <= assetOverflow.client + 1,
    'mobile: asset lightbox fits the viewport',
    JSON.stringify(assetOverflow),
  );
  await shot(page, 'm-asset-dialog.png');
  await page.locator('.asset-close').click();
  await page.waitForFunction(() => !document.querySelector('dialog.asset-dialog[open]'), null, { timeout: 3000 });

  // Contact form validation on mobile
  await scrollToSection(page, 'contact', -70);
  await page.waitForTimeout(700);
  const formOverflow = await page.evaluate(() => {
    const form = document.querySelector('.form-card');
    return form ? { sw: form.scrollWidth, cw: form.clientWidth } : null;
  });
  check(
    formOverflow && formOverflow.sw <= formOverflow.cw + 1,
    'mobile: form card does not overflow horizontally',
    JSON.stringify(formOverflow),
  );
  await page.locator('.form-card').scrollIntoViewIfNeeded();
  await page.locator('.btn-send').scrollIntoViewIfNeeded();
  await page.locator('.btn-send').click();
  await page.waitForSelector('.field-error');
  check((await page.locator('.field-error').count()) >= 4, 'mobile: inline validation works on touch');
  await page.locator('.form-card').scrollIntoViewIfNeeded();
  await page.waitForTimeout(350);
  await shot(page, 'm-form-errors.png');

  // Horizontal overflow audit while traversing all sections
  for (const id of ['cover', 'preface', 'works', 'honors', 'vitae', 'archive', 'contact']) {
    await scrollToSection(page, id, 0);
    await page.waitForTimeout(220);
    const info = await overflowInfo(page);
    if (info.scrollWidth > info.innerWidth + 1) {
      check(false, `mobile: horizontal overflow detected at #${id}`, JSON.stringify(info));
    }
  }
  check(true, 'mobile: overflow audit traversed all sections');

  await context.close();
}

/* ========================================================================== */
/* Reduced motion                                                              */
/* ========================================================================== */
async function reducedMotionFlow(browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  watch(page, 'reduced');

  const started = Date.now();
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.app.is-booted', { timeout: 5000 });
  const bootMs = Date.now() - started;
  await page.waitForTimeout(250);
  check(bootMs < 1800, 'reduced-motion: intro is skipped promptly', `${bootMs}ms`);
  check((await page.locator('.preloader').count()) === 0, 'reduced-motion: preloader is gone');
  const state = await page.evaluate(() => {
    const marquee = document.querySelector('.marquee-track');
    const reveal = document.querySelector('[data-reveal]');
    const line = document.querySelector('.hero-line-inner');
    return {
      marquee: marquee ? getComputedStyle(marquee).animationName : 'missing',
      revealOpacity: reveal ? getComputedStyle(reveal).opacity : 'missing',
      revealTransition: reveal ? getComputedStyle(reveal).transitionDuration : 'missing',
      lineTransform: line ? getComputedStyle(line).transform : 'missing',
    };
  });
  check(state.marquee === 'none', 'reduced-motion: marquee animation disabled', JSON.stringify(state));
  check(state.revealOpacity === '1', 'reduced-motion: content is visible without reveal animation');
  check(
    state.lineTransform === 'none' || state.lineTransform === 'matrix(1, 0, 0, 1, 0, 0)',
    'reduced-motion: hero lines are not translated',
  );
  check((await page.locator('.hero .ink-field').count()) === 1, 'reduced-motion: canvas still renders a still frame');
  await shot(page, 'reduced-hero.png');
  await context.close();
}

async function main() {
  await beforeAll();
  const browser = await chromium.launch({ executablePath: findBrowser(), headless: true });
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
    consoleWarnings.slice(0, 12).forEach((line) => console.log(`  - ${line}`));
  }
  if (consoleErrors.length) {
    console.log(`unexpected console/page errors (${consoleErrors.length}):`);
    consoleErrors.slice(0, 12).forEach((line) => console.log(`  - ${line}`));
    failed += consoleErrors.length;
  } else {
    console.log('unexpected console/page errors: 0');
  }
  console.log(`FAILED: ${failed}`);
  if (failed > 0) process.exitCode = 1;
}

main();
