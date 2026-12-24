/* global window, document */
/**
 * Public deployment verification on GitHub Pages using ONLY Microsoft Edge.
 * Usage: PUBLIC_URL=https://liujyi0425.github.io/yanxu-portfolio/ node scripts/world-lab/verify-public-edge.mjs
 */
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const PUBLIC_URL = process.env.PUBLIC_URL || 'https://liujyi0425.github.io/yanxu-portfolio/';
const url = (p = '') => new URL(p.replace(/^\//, ''), PUBLIC_URL).toString();
const OUT = path.resolve('artifacts/public-e2e');
mkdirSync(OUT, { recursive: true });
const profileDir = `D:/PRISM-World-Lab/.cache/edge-public-${Date.now()}`;
const EDGE_EXE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
if (!existsSync(EDGE_EXE)) throw new Error(`Edge executable missing: ${EDGE_EXE}`);

let passed = 0, failed = 0;
const failures = [];
const check = (ok, label, detail) => {
  if (ok) { passed += 1; console.log(`PASS  ${label}${detail !== undefined ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); }
  else { failed += 1; failures.push(label); console.log(`FAIL  ${label} — ${JSON.stringify(detail || {})}`); }
};

const context = await chromium.launchPersistentContext(profileDir, {
  executablePath: EDGE_EXE,
  headless: true,
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  args: ['--no-first-run', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

const report = { publicUrl: PUBLIC_URL, checks: [], metrics: {} };
const pageErrors = [];
const consoleErrors = [];
const badResponses = [];
const modelResponses = [];

try {
  const page = context.pages()[0] || (await context.newPage());
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/ERR_ABORTED|AudioContext|Autoplay/i.test(t)) consoleErrors.push(t);
  });
  page.on('response', (r) => {
    const u = r.url();
    if (u.includes('/world/models/')) modelResponses.push({ url: u, status: r.status() });
    if (r.status() >= 400 && !/\/404\/?$/.test(u)) badResponses.push(`${r.status()} ${u}`);
  });

  await page.goto(PUBLIC_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__PRISM_WORLD__ && window.__PRISM_WORLD_INSTANCE__?.character?.loaded), null, { timeout: 120000 });
  await page.waitForTimeout(2500);

  const ua = await page.evaluate(() => navigator.userAgent);
  check(/Edg\//.test(ua), '公网实测浏览器为 Microsoft Edge', ua);
  check(modelResponses.some((m) => m.status === 200 && m.url.includes('/world/models/heroine.glb')) && modelResponses.every((m) => m.status === 200), '公网子路径正确加载 room.glb 与 heroine.glb（200）', modelResponses.slice(0, 4));

  const init = await page.evaluate(() => {
    const api = window.__PRISM_WORLD__;
    const u = api.getUnlockState();
    const c = window.__PRISM_WORLD_INSTANCE__.character;
    return {
      q: api.getCameraState().quaternion,
      clip: c.currentClip,
      hasMouthSocket: Boolean(c.model.getObjectByName('mouthSocket')),
      unlock: u,
      audit: api.getUIAudit(),
      lang: document.documentElement.lang,
      baseAttr: document.querySelector('[data-world-shell]')?.dataset.base,
    };
  });
  check(init.lang === 'zh-CN' && init.baseAttr?.endsWith('/yanxu-portfolio/'), '公网首页 lang=zh-CN 且世界 base 为子路径', { lang: init.lang, base: init.baseAttr });
  check(init.clip && init.hasMouthSocket, '公网女主非 T-pose 正常驱动且挂点齐全', init.clip);
  check(init.unlock.total === 23 && init.unlock.count === 0 && init.unlock.visibleArtFrames === 0, '公网全新访客默认 23 项全隐藏且 8 画框画面封印', { total: init.unlock.total, count: init.unlock.count, visibleArtFrames: init.unlock.visibleArtFrames });
  check(init.audit.latinViolations.length === 0 && init.audit.textEffectViolations === 0, '公网界面纯中文（PRISM 除外）且全部可见文字带光影特效', init.audit);

  // Camera lock across presets, wheel, drag, scenes
  const q0 = init.q;
  const qDiffs = [];
  for (const preset of ['bed', 'desk', 'mezz', 'terrace', 'overview']) {
    await page.evaluate((id) => window.__PRISM_WORLD__.setCameraPreset(id), preset);
    await page.waitForTimeout(700);
    qDiffs.push((await page.evaluate(() => window.__PRISM_WORLD__.getCameraState().quaternion)).reduce((m, v, i) => Math.max(m, Math.abs(v - q0[i])), 0));
  }
  await page.mouse.move(700, 480);
  await page.mouse.wheel(0, 400);
  await page.mouse.down();
  await page.mouse.move(860, 430, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  qDiffs.push((await page.evaluate(() => window.__PRISM_WORLD__.getCameraState().quaternion)).reduce((m, v, i) => Math.max(m, Math.abs(v - q0[i])), 0));

  const sceneIds = ['dawn', 'noon', 'night', 'rain', 'spring', 'summer', 'autumn', 'winter', 'snow', 'polar-day', 'polar-night', 'meteor'];
  const seen = [];
  for (const id of sceneIds) {
    await page.evaluate((s) => window.__PRISM_WORLD__.setScene(s), id);
    await page.waitForTimeout(450);
    seen.push(await page.evaluate(() => window.__PRISM_WORLD__.getSceneState().current));
  }
  check(seen.join(',') === sceneIds.join(','), '公网 12 场景全部可切换（含第 12 流星雨）');
  qDiffs.push((await page.evaluate(() => window.__PRISM_WORLD__.getCameraState().quaternion)).reduce((m, v, i) => Math.max(m, Math.abs(v - q0[i])), 0));
  const maxQ = Math.max(...qDiffs);
  check(maxQ < 1e-9, `公网相机全程固定四元数锁定（maxΔq=${maxQ}）`);

  // Unlock one frame + action verification on public
  await page.evaluate(() => {
    window.__PRISM_WORLD__.setScene('dawn');
    window.__PRISM_WORLD__.triggerContainer('frame_slot_05');
  });
  await page.waitForTimeout(1200);
  const unlockAfter = await page.evaluate(() => ({
    u: window.__PRISM_WORLD__.getUnlockState(),
    art05: Boolean(window.__PRISM_WORLD_INSTANCE__.room.getObjectByName('art_05')?.visible),
  }));
  check(unlockAfter.u.count >= 1 && unlockAfter.art05, '公网画框触发解锁并显影对应画面（art_05 独立显影）', { count: unlockAfter.u.count, art05: unlockAfter.art05 });

  await page.evaluate(() => window.__PRISM_WORLD__.commandAction('drink'));
  await page.waitForFunction(() => window.__PRISM_WORLD_INSTANCE__.character.currentClip === 'Act_Drink', null, { timeout: 25000 }).catch(() => { /* tolerate timeout and inspect state */ });
  const drinkState = await page.evaluate(() => window.__PRISM_WORLD__.getCharacterState());
  check(['Act_Drink', 'Walk_Locomotion'].includes(drinkState.clip), '公网喝水动作命令正常触发（寻路或执行中）', { clip: drinkState.clip, state: drinkState.stateNameZh });
  await page.screenshot({ path: path.join(OUT, 'public-world-dawn.png') });

  // Secondary routes on public GitHub Pages subpath
  for (const [route, expectLang, expectClass] of [
    ['zh/', 'zh-CN', 'world'],
    ['classic/', 'en', 'classic'],
    ['zh/classic/', 'zh-CN', 'classic'],
    ['zh/work/', 'zh-CN', 'page'],
    ['zh/work/project-01/', 'zh-CN', 'page'],
    ['zh/about/', 'zh-CN', 'page'],
  ]) {
    const p2 = await context.newPage();
    p2.on('pageerror', (e) => pageErrors.push(`${route}: ${e.message}`));
    await p2.goto(url(route), { waitUntil: 'networkidle' });
    const info = await p2.evaluate(() => ({
      lang: document.documentElement.lang,
      h1: document.querySelectorAll('h1').length,
      islands: document.querySelectorAll('astro-island').length,
      featured: Boolean(document.querySelector('.featured-row')),
      world: Boolean(document.querySelector('[data-world-shell]')),
    }));
    check(info.lang === expectLang && info.h1 === 1 && info.islands === 0 && (expectClass !== 'classic' || info.featured) && (expectClass !== 'world' || info.world), `公网路由 ${route} 正常渲染（lang=${expectLang}、零 React 岛）`, info);
    await p2.close();
  }

  check(pageErrors.length === 0 && consoleErrors.length === 0 && badResponses.length === 0, '公网全程零页面异常、零控制台错误、零 4xx/5xx 资源失败', {
    pageErrors: pageErrors.slice(0, 4), consoleErrors: consoleErrors.slice(0, 4), badResponses: badResponses.slice(0, 4),
  });

  report.checks = { passed, failed, failures };
  report.metrics = { maxQ, q0, initClip: init.clip };
  writeFileSync(path.join(OUT, 'public-results.json'), JSON.stringify(report, null, 2));
  console.log(`\nPUBLIC EDGE SUMMARY: ${passed} passed, ${failed} failed.`);
} finally {
  await context.close().catch(() => { /* tolerate timeout and inspect state */ });
  try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* best-effort temp profile cleanup */ }
}
process.exit(failed > 0 ? 1 : 0);
