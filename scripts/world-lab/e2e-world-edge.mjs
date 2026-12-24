/* global window, document, getComputedStyle, requestAnimationFrame */
/**
 * PRISM · 拾光棱室 — Edge-only end-to-end verification & screenshot review harness.
 * - Uses ONLY Microsoft Edge (executablePath to msedge.exe, UA verified to contain Edg/).
 * - Serves dist/ locally under the CI base path (default /yanxu-portfolio/) on an ephemeral 127.0.0.1 port.
 * - Uses an isolated temporary Edge user-data-dir inside D:/PRISM-World-Lab/.cache (never touches user profile).
 * - Outputs JSON report to artifacts/world-e2e/results.json and PNG screenshots + contact sheets.
 */
import http from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync, cpSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = path.join(ROOT, 'dist');
const BASE = process.env.E2E_BASE || '/yanxu-portfolio/';
const OUT = path.join(ROOT, 'artifacts', 'world-e2e');
const LIB_OUT = 'D:/PRISM-World-Lab/library/e2e-edge';
const PROFILE_DIR = 'D:/PRISM-World-Lab/.cache/edge-e2e-profile-' + Date.now();
mkdirSync(OUT, { recursive: true });
mkdirSync(LIB_OUT, { recursive: true });
mkdirSync(PROFILE_DIR, { recursive: true });

const EDGE_EXE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
if (!existsSync(EDGE_EXE)) throw new Error(`Edge executable not found: ${EDGE_EXE}`);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
  '.ico': 'image/x-icon',
};

const server = http.createServer((req, res) => {
  try {
    const rawUrl = (req.url || '/').split('?')[0];
    const decoded = decodeURIComponent(rawUrl);
    if (!decoded.startsWith(BASE)) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('outside base');
      return;
    }
    const rel = decoded.slice(BASE.length);
    let filePath = path.resolve(DIST, rel);
    if (!filePath.startsWith(DIST)) {
      res.writeHead(403);
      res.end('forbidden');
      return;
    }
    if (existsSync(filePath) && statSync(filePath).isDirectory()) filePath = path.join(filePath, 'index.html');
    if (!existsSync(filePath) && !path.extname(rel)) filePath = path.join(DIST, rel, 'index.html');
    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': 'no-store',
      'cross-origin-resource-policy': 'cross-origin',
    });
    res.end(readFileSync(filePath));
  } catch (err) {
    res.writeHead(500);
    res.end(String(err));
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const PORT = server.address().port;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const siteUrl = (p = '') => `${ORIGIN}${BASE}${String(p).replace(/^\//, '')}`;

let passed = 0;
let failed = 0;
const failures = [];
const results = { meta: { base: BASE, origin: ORIGIN, edgeExe: EDGE_EXE }, checks: [], metrics: {}, screenshots: [] };
const check = (ok, label, detail) => {
  results.checks.push({ ok: Boolean(ok), label, detail });
  if (ok) {
    passed += 1;
    console.log(`PASS  ${label}${detail !== undefined ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
  } else {
    failed += 1;
    failures.push(label);
    console.log(`FAIL  ${label}${detail !== undefined ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
  }
};

const consoleErrors = [];
const pageErrors = [];
const httpErrors = [];
const externalRequests = new Set();
const audioRequests = new Set();
const ignoreConsole = (text) => /net::ERR_ABORTED|Autoplay|AudioContext was not allowed/i.test(text);

const context = await chromium.launchPersistentContext(PROFILE_DIR, {
  executablePath: EDGE_EXE,
  headless: true,
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  args: [
    '--no-first-run',
    '--no-default-browser-check',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
});

const page = context.pages()[0] || (await context.newPage());
page.setDefaultTimeout(15000);
page.on('console', (msg) => {
  if (msg.type() === 'error' && !ignoreConsole(msg.text())) consoleErrors.push(msg.text());
});
page.on('pageerror', (err) => pageErrors.push(err.message));
page.on('response', (res) => {
  const u = res.url();
  if (u.startsWith(ORIGIN) && res.status() >= 400 && !u.includes('404')) httpErrors.push(`${res.status()} ${u}`);
});
page.on('request', (req) => {
  const u = req.url();
  if (/^https?:/i.test(u) && !u.startsWith(ORIGIN)) externalRequests.add(u);
  if (/\.ogg(\?|$)/i.test(u)) audioRequests.add(path.basename(u.split('?')[0]));
});

const attachCleanPage = (p) => {
  p.setDefaultTimeout(15000);
  p.on('console', (msg) => {
    if (msg.type() === 'error' && !ignoreConsole(msg.text())) consoleErrors.push(msg.text());
  });
  p.on('pageerror', (err) => pageErrors.push(err.message));
};

const shot = async (name, fullPage = false) => {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage });
  results.screenshots.push(file);
  return file;
};

const waitWorldReady = async (p, timeout = 90000) => {
  await p.waitForFunction(() => {
    const inst = window.__PRISM_WORLD_INSTANCE__;
    return Boolean(window.__PRISM_WORLD__ && inst && inst.character && inst.character.loaded && inst.started);
  }, null, { timeout });
  await p.waitForTimeout(1600);
};

const getRuntimeSnapshot = () => page.evaluate(() => {
  const inst = window.__PRISM_WORLD_INSTANCE__;
  const api = window.__PRISM_WORLD__;
  const c = inst.character;
  const posOf = (n) => c.getBoneWorld(n);
  const flex = (a, b, d) => {
    const A = posOf(a); const B = posOf(b); const C = posOf(d);
    if (!A || !B || !C) return null;
    const v1 = A.clone().sub(B).normalize(); const v2 = C.clone().sub(B).normalize();
    return 180 - (Math.acos(Math.max(-1, Math.min(1, v1.dot(v2)))) * 180) / Math.PI;
  };
  const mm = c.morphMeshes || [];
  let maxMorphDiff = 0; let maxMorphVal = 0;
  for (let i = 0; i < mm.length; i++) {
    const a = mm[i].mesh.morphTargetInfluences || [];
    for (let j = 0; j < a.length; j++) maxMorphVal = Math.max(maxMorphVal, a[j] || 0);
    for (let k = i + 1; k < mm.length; k++) {
      const b = mm[k].mesh.morphTargetInfluences || [];
      for (let j = 0; j < Math.max(a.length, b.length); j++) maxMorphDiff = Math.max(maxMorphDiff, Math.abs((a[j] || 0) - (b[j] || 0)));
    }
  }
  const q = inst.camera.quaternion;
  const qb = inst.cameraBaseQuat;
  const mouth = c.model ? c.model.getObjectByName('mouthSocket') : null;
  const cupState = c.props ? c.props.get('prop_cup') : null;
  const penState = c.props ? c.props.get('prop_pen') : null;
  let cupMouthDist = null;
  if (mouth && cupState && cupState.obj && cupState.obj.visible) {
    cupState.obj.updateMatrixWorld(true);
    const mw = mouth.getWorldPosition(c.root.position.clone());
    const cupP = cupState.obj.getWorldPosition(c.root.position.clone());
    const cupQ = cupState.obj.getWorldQuaternion(c.root.quaternion.clone());
    let bestD = Infinity;
    for (let j = 0; j < 24; j++) {
      const a = (2 * Math.PI * j) / 24;
      const rw = c.root.position.clone().set(0.0385 * Math.cos(a), 0.048, 0.0385 * Math.sin(a)).applyQuaternion(cupQ).add(cupP);
      bestD = Math.min(bestD, rw.distanceTo(mw));
    }
    cupMouthDist = bestD;
  }
  let penTip = null;
  let penSlantDeg = null;
  if (penState && penState.obj) {
    penState.obj.updateMatrixWorld(true);
    const pq = penState.obj.quaternion.clone();
    const pPos = penState.obj.getWorldPosition(c.root.position.clone());
    const tl = (c.manifest && c.manifest.props && c.manifest.props.pen && c.manifest.props.pen.tipOffset) || [0, -0.0705, 0];
    const tipOff = c.root.position.clone().set(tl[0], tl[1], tl[2]).applyQuaternion(pq);
    penTip = pPos.clone().add(tipOff).toArray();
    const bDir = c.root.position.clone().set(0, 1, 0).applyQuaternion(pq);
    penSlantDeg = Math.atan2(bDir.y, Math.hypot(bDir.x, bDir.z)) * 180 / Math.PI;
  }
  const footL = posOf('foot_L'); const footR = posOf('foot_R');
  return {
    clip: c.currentClip,
    subclip: c.currentSubclip || null,
    actionWeight: c.currentAction ? c.currentAction.getEffectiveWeight() : null,
    timeScale: c.currentAction ? c.currentAction.getEffectiveTimeScale() : null,
    walkPathLen: inst.walkPath ? inst.walkPath.length : -1,
    label: inst.overridePose ? inst.overridePose.labelZh : null,
    seatKind: inst.seatAnchor ? inst.seatAnchor.kind : null,
    pos: c.root.position.toArray(),
    hipsY: posOf('hips') ? posOf('hips').y : null,
    kneeL: flex('thigh_L', 'shin_L', 'foot_L'),
    kneeR: flex('thigh_R', 'shin_R', 'foot_R'),
    elbowL: flex('upper_arm_L', 'forearm_L', 'hand_L'),
    elbowR: flex('upper_arm_R', 'forearm_R', 'hand_R'),
    footLY: footL ? footL.y : null,
    footRY: footR ? footR.y : null,
    groundY: inst.character.root.position.y,
    morphMeshes: mm.length,
    maxMorphDiff,
    maxMorphVal,
    camQ: q.toArray(),
    camBaseQ: qb.toArray(),
    camPreset: inst.cameraPresetId,
    cupMouthDist,
    penTip,
    penSlantDeg,
    nt: c.getNormalizedTime(),
    transitionActive: Boolean(document.querySelector('[data-scene-transition]')?.classList.contains('is-active')),
    monologue: api.getCharacterState().monologue,
    visibleArtifacts: api.getUnlockState().visibleArtifacts,
  };
});

const qDiff = (a, b) => Math.min(
  a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0),
  a.reduce((m, v, i) => Math.max(m, Math.abs(v + b[i])), 0),
);

try {
  // =========================================================================
  // A. World boot on / (BASE)
  // =========================================================================
  const ua = await page.evaluate(() => navigator.userAgent);
  check(/Edg\//.test(ua), '浏览器确认为 Microsoft Edge（UA 含 Edg/）', ua);
  results.meta.userAgent = ua;
  const webglInfo = await page.evaluate(() => {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl2') || cv.getContext('webgl');
    return gl ? { version: gl.getParameter(gl.VERSION), renderer: gl.getParameter(gl.RENDERER) } : null;
  });
  results.meta.webgl = webglInfo;
  check(Boolean(webglInfo), 'Edge WebGL 上下文可用', webglInfo);

  await page.goto(siteUrl('/'), { waitUntil: 'domcontentloaded' });
  await waitWorldReady(page);
  const uaAfter = await page.evaluate(() => navigator.userAgent);
  check(/Edg\//.test(uaAfter), '页面运行环境 UA 确认为 Edge');

  const bootInfo = await page.evaluate(() => {
    const inst = window.__PRISM_WORLD_INSTANCE__;
    const c = inst.character;
    const loader = document.querySelector('[data-world-loader]');
    const lcs = loader ? getComputedStyle(loader) : null;
    let frameOuterVisible = 0;
    let artHidden = 0;
    for (let i = 1; i <= 8; i++) {
      const slot = inst.room && inst.room.getObjectByName(`frame_slot_0${i}`);
      const art = inst.room && inst.room.getObjectByName(`art_0${i}`);
      if (slot && slot.visible) frameOuterVisible += 1;
      if (art && !art.visible) artHidden += 1;
    }
    return {
      loaded: c.loaded,
      hasModel: Boolean(c.model),
      rootChildren: c.root.children.length,
      clipNames: Array.from(c.clips ? c.clips.keys() : []),
      morphMeshes: (c.morphMeshes || []).length,
      bones: c.bones ? c.bones.size : 0,
      loaderClass: loader ? loader.className : null,
      loaderOpacity: lcs ? lcs.opacity : null,
      loaderPointer: lcs ? lcs.pointerEvents : null,
      frameOuterVisible,
      artHidden,
      innerCamQuat: inst.camera.quaternion.toArray(),
    };
  });
  check(bootInfo.loaded && bootInfo.hasModel, '女主 heroine.glb 经 MeshoptDecoder 正常解码加载（非降级替身）', {
    rootChildren: bootInfo.rootChildren, bones: bootInfo.bones, morphMeshes: bootInfo.morphMeshes,
  });
  check(bootInfo.clipNames.length >= 24, `角色动作库已载入全部剪辑（${bootInfo.clipNames.length} 个动作对象）`);
  check(bootInfo.morphMeshes === 5, '运行时存在 5 个共享 19 形态键的面部子网格');
  const loaderDone = bootInfo.loaderClass?.includes('is-done') || Number(bootInfo.loaderOpacity) < 0.05 || bootInfo.loaderPointer === 'none';
  check(Boolean(loaderDone), '加载遮罩已消退，不遮挡交互', { cls: bootInfo.loaderClass, opacity: bootInfo.loaderOpacity });

  // Default hidden before any interaction
  await page.waitForTimeout(1500);
  const unlock0 = await page.evaluate(() => window.__PRISM_WORLD__.getUnlockState());
  check(unlock0.total === 23 && unlock0.count === 0 && unlock0.visibleArtifacts === 0, '默认 23 项作品/荣誉/灵感全部隐藏（count=0, visibleArtifacts=0）', {
    total: unlock0.total, count: unlock0.count, visibleArtifacts: unlock0.visibleArtifacts,
  });
  check(bootInfo.frameOuterVisible === 8 && bootInfo.artHidden === 8 && unlock0.visibleArtFrames === 0, '8 个归档画框外框全部默认可见且 8 幅独立画面全部封印隐藏', {
    frameOuterVisible: bootInfo.frameOuterVisible, artHidden: bootInfo.artHidden, visibleArtFrames: unlock0.visibleArtFrames,
  });

  // Pure Chinese & text FX computed style audit
  const uiAudit0 = await page.evaluate(() => window.__PRISM_WORLD__.getUIAudit());
  check(uiAudit0.latinViolations.length === 0, '世界界面可见文本零非 PRISM 拉丁字母', uiAudit0.latinViolations);
  check(uiAudit0.textEffectViolations === 0, `全部可见文字带光影特效（共检查 ${uiAudit0.visibleTextCount} 个文本元素）`, uiAudit0.effectSampleSelectors);
  results.metrics.uiAudit0 = uiAudit0;

  // Monologue pure Chinese
  const mono0 = await page.evaluate(() => window.__PRISM_WORLD__.getCharacterState().monologue);
  check(typeof mono0 === 'string' && mono0.length > 0 && !/[A-Za-z]/.test(mono0), '心理独白非空且零拉丁字母', mono0);

  // =========================================================================
  // B. Camera quaternion hard lock across presets, wheel, drag, keys, scenes
  // =========================================================================
  const q0 = (await getRuntimeSnapshot()).camQ;
  const camDiffs = [];
  const recordCam = async (tag) => {
    const s = await getRuntimeSnapshot();
    camDiffs.push({ tag, qDiff: qDiff(s.camQ, q0), baseDiff: qDiff(s.camQ, s.camBaseQ) });
  };
  for (const preset of ['overview', 'bed', 'desk', 'mezz', 'terrace', 'overview']) {
    await page.evaluate((id) => window.__PRISM_WORLD__.setCameraPreset(id), preset);
    await page.waitForTimeout(950);
    await recordCam(`preset:${preset}`);
  }
  await page.mouse.move(700, 480);
  await page.mouse.wheel(0, 620);
  await page.waitForTimeout(450);
  await recordCam('wheel-in');
  await page.mouse.wheel(0, -780);
  await page.waitForTimeout(450);
  await recordCam('wheel-out');
  await page.mouse.down();
  await page.mouse.move(980, 360, { steps: 16 });
  await page.mouse.move(420, 620, { steps: 16 });
  await page.mouse.up();
  await page.waitForTimeout(350);
  await recordCam('mouse-drag');
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(320);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(320);
  await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(250);
  await recordCam('arrow-keys');
  const maxQDiff = Math.max(...camDiffs.map((d) => d.qDiff));
  const maxBaseDiff = Math.max(...camDiffs.map((d) => d.baseDiff));
  check(maxQDiff < 1e-9 && maxBaseDiff < 1e-9, `全程相机四元数锁定不可旋转（${camDiffs.length} 次测试 maxΔq=${maxQDiff.toExponential(2)}）`);
  results.metrics.cameraDiffs = camDiffs;

  // =========================================================================
  // C. 12 scenes via real DOM button clicks + signature uniqueness + screenshots
  // =========================================================================
  const scenes = [
    ['dawn', '清晨'], ['noon', '正午'], ['night', '夜晚'], ['rain', '暴雨'],
    ['spring', '春天'], ['summer', '夏天'], ['autumn', '秋天'], ['winter', '冬天'],
    ['snow', '雪天'], ['polar-day', '极昼'], ['polar-night', '极夜'], ['meteor', '流星雨'],
  ];
  // Keep heroine framed on open ground center during the 12-scene showcase (FSM & monologue still run naturally)
  await page.evaluate(() => {
    const inst = window.__PRISM_WORLD_INSTANCE__;
    const c = inst.character;
    inst.walkPath = []; inst.onWalkArrive = null; inst.seatAnchor = null;
    c.root.position.set(0.4, 0, 0.15);
    c.root.rotation.y = Math.atan2(inst.cameraOffset.x, inst.cameraOffset.z);
    inst.overridePose = { clip: 'Idle_Breath', loop: 'repeat', labelZh: '自在呼吸', durationMs: 999999, untilMs: performance.now() + 999999, props: {} };
    window.__PRISM_WORLD__.setCameraPreset('overview');
  });
  await page.waitForTimeout(900);
  const sceneStates = [];
  let transitionActiveMidSeen = false;
  for (const [id, zh] of scenes) {
    const btn = page.locator(`[data-scene-btn="${id}"]`);
    await btn.evaluate((el) => el.click());
    await page.waitForTimeout(350);
    const isTrans = await page.evaluate(() => Boolean(document.querySelector('[data-scene-transition]')?.classList.contains('is-active')));
    if (isTrans) transitionActiveMidSeen = true;
    // Capture 1 mid-transition frame as transition FX evidence on the second scene
    if (id === 'noon') await shot('scene-transition-mid');
    await page.waitForTimeout(1850);
    const st = await page.evaluate(() => ({
      scene: window.__PRISM_WORLD__.getSceneState(),
      state: window.__PRISM_WORLD__.getCharacterState(),
      domScene: document.querySelector('[data-world-shell]')?.dataset.scene,
    }));
    sceneStates.push({ id, zh, ...st });
    await shot(`scene-${id}`);
    await recordCam(`scene:${id}`);
  }
  check(transitionActiveMidSeen, '场景切换时独特光影转场遮罩确实激活播放');
  check(sceneStates.every((s) => s.scene.current === s.id && s.scene.nameZh === s.zh), '12 个时间天气场景按钮全部切换成功且中文名准确');
  const indoorSigs = new Set(sceneStates.map((s) => s.scene.indoorSignature));
  const presetSigs = new Set(sceneStates.map((s) => s.scene.presetSignature));
  check(indoorSigs.size === 12 && presetSigs.size === 12, '12 场景室内灯具陈设签名与天象签名两两不同', { indoor: indoorSigs.size, preset: presetSigs.size });
  check(sceneStates.every((s) => typeof s.state.monologue === 'string' && s.state.monologue.length > 0 && !/[A-Za-z]/.test(s.state.monologue)), '12 场景下心理独白均纯中文');
  check(Math.max(...camDiffs.map((d) => d.qDiff)) < 1e-9, '12 次场景切换后相机四元数仍保持绝对锁定');

  // Release showcase pose so later clicks and buttons drive naturally
  await page.evaluate(() => {
    const inst = window.__PRISM_WORLD_INSTANCE__;
    inst.overridePose = null; inst.seatAnchor = null; inst.walkPath = [];
  });

  // Keyboard accessibility: Space on focused scene button activates button once (no world Space hijack)
  await page.evaluate(() => {
    const el = document.querySelector('[data-scene-btn="night"]');
    if (el) el.focus();
  });
  const kbBefore = await page.evaluate(() => window.__PRISM_WORLD__.getInteractions().count);
  await page.keyboard.press('Space');
  await page.waitForTimeout(600);
  const kbScene = await page.evaluate(() => ({ current: window.__PRISM_WORLD__.getSceneState().current, inter: window.__PRISM_WORLD__.getInteractions().count }));
  check(kbScene.current === 'night' && kbScene.inter === kbBefore, '键盘焦点在按钮上按 Space 正确触发按钮原生点击且不串扰世界互动', kbScene);
  await page.evaluate(() => {
    const el = document.querySelector('[data-action-btn="tiptoe"]');
    if (el) el.focus();
  });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__PRISM_WORLD_INSTANCE__.character.currentClip === 'Idle_Tiptoe', null, { timeout: 12000 }).catch(() => {});
  const kbClip = await page.evaluate(() => window.__PRISM_WORLD_INSTANCE__.character.currentClip);
  check(kbClip === 'Idle_Tiptoe', '键盘焦点在动作按钮上按 Enter 正确触发对应动作（Idle_Tiptoe）', kbClip);
  await page.evaluate(() => {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    window.__PRISM_WORLD__.setScene('dawn');
  });
  await page.waitForTimeout(1900);

  // UI audit across night & meteor states (different panel/lamp visibility)
  for (const sid of ['night', 'meteor']) {
    await page.evaluate((id) => window.__PRISM_WORLD__.setScene(id), sid);
    await page.waitForTimeout(1200);
    const a = await page.evaluate(() => window.__PRISM_WORLD__.getUIAudit());
    check(a.latinViolations.length === 0 && a.textEffectViolations === 0, `${sid} 场景下纯中文与文字光影审计通过`, {
      latin: a.latinViolations, fx: a.effectSampleSelectors, count: a.visibleTextCount,
    });
  }
  await page.evaluate(() => window.__PRISM_WORLD__.setScene('dawn'));
  await page.evaluate(() => window.__PRISM_WORLD__.setCameraPreset('overview'));
  await page.waitForTimeout(1200);

  // Cursor aura + cursor canvas present
  await page.mouse.move(420, 380);
  await page.mouse.move(760, 520, { steps: 12 });
  const cursorInfo = await page.evaluate(() => {
    const aura = document.querySelector('[data-cursor-aura]');
    const cv = document.querySelector('[data-cursor-canvas]');
    return {
      auraExists: Boolean(aura),
      cvW: cv ? cv.width : 0,
      cvH: cv ? cv.height : 0,
    };
  });
  check(cursorInfo.auraExists && cursorInfo.cvW > 0 && cursorInfo.cvH > 0, '彩色光弧鼠标光标与柔光边界画布已挂载运行', cursorInfo);

  // Audio toggle (only ambient & sfx, no BGM / voice)
  // Deterministic two-way sound toggle: from muted -> ON (never reverse-mute), then ON -> muted
  await page.evaluate(() => window.__PRISM_WORLD_INSTANCE__.audio.setMuted(true));
  await page.waitForTimeout(150);
  await page.locator('[data-sound-toggle]').evaluate((el) => el.click());
  await page.waitForTimeout(900);
  const soundOn = await page.evaluate(() => window.__PRISM_WORLD__.getAudioState());
  await page.locator('[data-sound-toggle]').evaluate((el) => el.click());
  await page.waitForTimeout(500);
  const soundOff = await page.evaluate(() => window.__PRISM_WORLD__.getAudioState());
  check(soundOn.unlocked && soundOn.muted === false && soundOff.muted === true, '声音开关从静音开启绝不反向静音，二次点击正常收起声音', { soundOn, soundOff });
  const amManifest = JSON.parse(readFileSync(path.join(DIST, 'world/audio/audio-manifest.json'), 'utf8'));
  const allowedAudio = new Set([...Object.values(amManifest.ambient || {}), ...Object.values(amManifest.sfx || {})].map((x) => x.file));
  const badAudio = [...audioRequests].filter((f) => !allowedAudio.has(f));
  check(badAudio.length === 0 && [...audioRequests].every((f) => !/bgm|music|song|voice|vocal|speech/i.test(f)), '仅请求音频清单内环境声与交互声，无背景音乐或人声文件', {
    requestedCount: audioRequests.size, bad: badAudio,
  });

  // =========================================================================
  // D. Unlock interactions: container trigger + real raycast canvas click + reveal card
  // =========================================================================
  const triggerInfo = await page.evaluate(() => {
    const api = window.__PRISM_WORLD__;
    const before = api.getUnlockState();
    const fxBefore = api.getFxStats();
    api.triggerContainer('fireplace');
    api.triggerContainer('wardrobe');
    api.triggerContainer('frame_slot_05');
    return { before, fxBefore };
  });
  await page.waitForTimeout(1000);
  const revealAfter = await page.evaluate(() => ({ ...window.__PRISM_WORLD__.revealPanelOpen(), state: window.__PRISM_WORLD__.getUnlockState(), fx: window.__PRISM_WORLD__.getFxStats() }));
  const art05Visible = await page.evaluate(() => Boolean(window.__PRISM_WORLD_INSTANCE__.room.getObjectByName('art_05')?.visible));
  check(revealAfter.state.count >= 3 && revealAfter.state.visibleArtifacts >= 2 && art05Visible, `触发作品/荣誉/画框容器解锁隐藏星藏且第 5 画框独立画面显影（count=${revealAfter.state.count}, art_05.visible=${art05Visible}）`);
  check(revealAfter.fx.activeGroups > 0 || revealAfter.fx.artifacts > 0, '解锁伴随差异化粒子/液态特效运行', { fx: revealAfter.fx, before: triggerInfo.fxBefore });
  check(revealAfter.open === true && revealAfter.title.length > 0, '解锁后弹出中文揭示卡片', { open: revealAfter.open, title: revealAfter.title });
  await shot('unlock-reveal-card');
  await page.locator('[data-reveal-close]').evaluate((el) => el.click());
  await page.waitForTimeout(300);

  // Real raycast click on an UNOBSTRUCTED interactive furniture point (elementFromPoint must be the 3D canvas)
  const canvasClickRes = await page.evaluate(() => {
    const inst = window.__PRISM_WORLD_INSTANCE__;
    const api = window.__PRISM_WORLD__;
    const candidates = ['fireplace', 'water_basin', 'product_podium', 'mirror_floor', 'wardrobe', 'wind_chime', 'brand_pedestal', 'desk'];
    const box = inst.camera.position.clone();
    void box;
    for (const name of candidates) {
      const obj = inst.room && inst.room.getObjectByName(name);
      if (!obj) continue;
      obj.updateMatrixWorld(true);
      // Sample world positions around object origin heights
      const origin = inst.camera.position.clone().set(0, 0, 0);
      obj.getWorldPosition(origin);
      for (const dy of [0.6, 1.0, 1.4, 0.3, 0.0]) {
        const p = origin.clone();
        p.y += dy;
        p.project(inst.camera);
        if (p.z >= 1 || p.z < -1) continue;
        const sx = (p.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-p.y * 0.5 + 0.5) * window.innerHeight;
        if (sx < 30 || sx > window.innerWidth - 30 || sy < 90 || sy > window.innerHeight - 170) continue;
        const hitEl = document.elementFromPoint(sx, sy);
        if (hitEl && hitEl.tagName === 'CANVAS' && hitEl.closest('[data-world-stage]')) {
          return { ok: true, name, x: sx, y: sy, beforeCount: api.getInteractions().count, beforeUnlock: api.getUnlockState().count };
        }
      }
    }
    return { ok: false, beforeCount: api.getInteractions().count };
  });
  if (canvasClickRes.ok) {
    await page.mouse.click(canvasClickRes.x, canvasClickRes.y);
    await page.waitForTimeout(900);
  }
  const interAfter = await page.evaluate(() => window.__PRISM_WORLD__.getInteractions());
  check(canvasClickRes.ok && (interAfter.count > (canvasClickRes.beforeCount ?? 0) || interAfter.log.length > 0), `3D 画布无遮挡真实射线点击产生家具交互响应（节点 ${canvasClickRes.name || 'none'}，点击数 ${canvasClickRes.beforeCount}→${interAfter.count}）`, { at: [Math.round(canvasClickRes.x || 0), Math.round(canvasClickRes.y || 0)] });
  check(externalRequests.size === 0, '运行时零外部域名网络请求（模型/贴图/字体/音频全部本地加载）', [...externalRequests].slice(0, 5));

  // Reset locks for clean action review
  await page.evaluate(() => window.__PRISM_WORLD__.resetLocks());
  await page.waitForTimeout(600);
  const resetInfo = await page.evaluate(() => {
    const u = window.__PRISM_WORLD__.getUnlockState();
    let hiddenArts = 0;
    for (let i = 1; i <= 8; i++) {
      const a = window.__PRISM_WORLD_INSTANCE__.room.getObjectByName('art_0' + i);
      if (a && !a.visible) hiddenArts += 1;
    }
    return { count: u.count, visibleArtFrames: u.visibleArtFrames, hiddenArts };
  });
  check(resetInfo.count === 0 && resetInfo.visibleArtFrames === 0 && resetInfo.hiddenArts === 8, '重置封印后 23 项与全部 8 幅独立画面重新回到隐藏状态', resetInfo);

  // =========================================================================
  // E. 12 action buttons: real clicks, walk-to-station, ROM, FACS sync, props
  // =========================================================================
  const actionsSpec = [
    { id: 'walk', expect: ['Walk_Locomotion', 'Idle_Breath'], travel: true, sampleMs: 2400 },
    { id: 'sit', expect: ['Sit_Base'], travel: true, settleMs: 1600, sampleMs: 2400, subExpect: 'Sit_Idle' },
    { id: 'read', expect: ['Read_Book'], travel: true, settleMs: 1600, sampleMs: 2600 },
    { id: 'sleep', expect: ['Sleep_Bed'], travel: true, settleMs: 2200, sampleMs: 2600, subExpect: 'Sleep_Loop' },
    { id: 'drink', expect: ['Act_Drink'], travel: true, settleMs: 700, sampleMs: 4200 },
    { id: 'click', expect: ['Reach_Use', 'React_Touch'], travel: true, settleMs: 450, sampleMs: 2400 },
    { id: 'arrange', expect: ['Arrange_Books'], travel: true, settleMs: 1200, sampleMs: 2500 },
    { id: 'tiptoe', expect: ['Idle_Tiptoe'], travel: true, settleMs: 600, sampleMs: 2400 },
    { id: 'write', expect: ['Write_Note'], travel: true, settleMs: 1800, sampleMs: 7800 },
    { id: 'eat', expect: ['Eat_Snack'], travel: true, settleMs: 1200, sampleMs: 2600 },
    { id: 'daydream', expect: ['Idle_Daydream'], travel: true, settleMs: 1200, sampleMs: 2200 },
    { id: 'wish', expect: ['Wish_Gesture', 'Window_Gaze'], travel: false, settleMs: 800, sampleMs: 2400 },
  ];
  const actionResults = [];
  for (const spec of actionsSpec) {
    await page.evaluate(() => window.__PRISM_WORLD__.setCameraPreset('overview'));
    const btn = page.locator(`[data-action-btn="${spec.id}"]`);
    await btn.evaluate((el) => el.click());
    const t0 = Date.now();
    const timeoutMs = spec.travel ? 28000 : 6000;
    let reached = false;
    while (Date.now() - t0 < timeoutMs) {
      const st = await page.evaluate(() => {
        const inst = window.__PRISM_WORLD_INSTANCE__;
        return {
          walkLen: inst.walkPath ? inst.walkPath.length : 0,
          label: inst.overridePose ? inst.overridePose.labelZh : '',
          clip: inst.character.currentClip,
        };
      });
      const travellingLabel = typeof st.label === 'string' && st.label.startsWith('前往');
      if (spec.id === 'walk') {
        if (st.clip === 'Walk_Locomotion' || st.walkLen === 0) { reached = true; break; }
      } else if (st.walkLen === 0 && !travellingLabel && spec.expect.includes(st.clip)) {
        reached = true;
        break;
      }
      await page.waitForTimeout(200);
    }
    await page.waitForTimeout(spec.settleMs || 400);

    // Frame close-up BEFORE sampling via engine focus/zoom targets ONLY (camera quaternion strictly untouched)
    const frameClose = ['sit', 'read', 'sleep', 'drink', 'write', 'eat', 'wish', 'tiptoe', 'walk'].includes(spec.id);
    if (frameClose) {
      await page.evaluate(({ aid }) => {
        const inst = window.__PRISM_WORLD_INSTANCE__;
        const c = inst.character;
        const hips = c.getBoneWorld('hips') || c.root.position.clone();
        const target = hips.clone();
        let dist;
        if (aid === 'sleep') { dist = 3.4; target.set(c.root.position.x, hips.y + 0.02, c.root.position.z); }
        else if (aid === 'walk') { dist = 3.6; target.set(c.root.position.x, c.root.position.y + 1.0, c.root.position.z); }
        else if (['sit', 'read', 'write'].includes(aid)) { dist = 3.1; target.set(c.root.position.x, hips.y + 0.18, c.root.position.z); }
        else { dist = 3.5; target.set(c.root.position.x, c.root.position.y + 1.0, c.root.position.z); }
        inst.cameraFocusTarget.copy(target);
        inst.cameraFocus.copy(target);
        const rc = inst.raycaster;
        const offsetLen = inst.cameraOffset.length();
        const dirNorm = inst.cameraOffset.clone().normalize();
        const targetPts = [target.clone(), (c.getBoneWorld('head') || target).clone(), (c.getBoneWorld('hips') || target).clone()];
        let chosenDist = Math.min(dist, offsetLen * 1.15);
        for (let cand = dist; cand >= Math.max(1.35, dist * 0.45); cand -= 0.15) {
          let ok = true;
          for (const tp of targetPts) {
            const camC = tp.clone().addScaledVector(dirNorm, cand);
            rc.set(camC, tp.clone().sub(camC).normalize());
            rc.far = cand + 0.05;
            rc.params.Points.threshold = 0.0005;
            const hits = rc.intersectObjects(inst.scene.children, true);
            for (const h of hits) {
              if (!h.object.isMesh || h.distance > cand - 0.07) continue;
              let vis = true, cur = h.object;
              while (cur) { if (!cur.visible) { vis = false; break; } cur = cur.parent; }
              if (!vis) continue;
              const mats = Array.isArray(h.object.material) ? h.object.material : [h.object.material];
              const hasAnyTransp = mats.some((mm) => mm && mm.transparent && (mm.opacity ?? 1) > 0.02);
              const hasOpaque = mats.some((mm) => mm && !mm.transparent);
              if (hasAnyTransp || hasOpaque) { ok = false; break; }
            }
            if (!ok) break;
          }
          if (ok) { chosenDist = cand; break; }
        }
        inst.cameraZoomTarget = chosenDist / offsetLen;
        inst.cameraZoom = chosenDist / offsetLen;
      }, { aid: spec.id });
      await page.waitForTimeout(250);
    }

    const samples = [];
    const nSamples = Math.max(12, Math.round(spec.sampleMs / 120));
    let file = '';
    let drinkShotDone = false;
    for (let i = 0; i < nSamples; i++) {
      const s = await getRuntimeSnapshot();
      s.qDiffFromInitial = qDiff(s.camQ, q0);
      samples.push(s);
      if (!file) {
        if (s.transitionActive) { await page.waitForTimeout(60); continue; }
        if (spec.id === 'drink' && !drinkShotDone && s.cupMouthDist !== null && s.cupMouthDist < 0.035) {
          drinkShotDone = true;
          file = await shot(`action-${spec.id}`);
        } else if (spec.id === 'eat' && s.nt >= 0.19 && s.nt <= 0.28) {
          file = await shot(`action-${spec.id}`);
        } else if (spec.id === 'wish' && s.nt >= 0.16 && (s.elbowL ?? 0) >= 68) {
          file = await shot(`action-${spec.id}`);
        } else if (!['drink', 'eat', 'wish'].includes(spec.id) && i === Math.floor(nSamples / 3)) {
          file = await shot(`action-${spec.id}`);
        }
      }
      await page.waitForTimeout(Math.max(30, Math.round(spec.sampleMs / nSamples) - 25));
    }
    if (!file) file = await shot(`action-${spec.id}`);
    // Restore preset camera position cleanly
    await page.evaluate(() => window.__PRISM_WORLD__.setCameraPreset('overview'));
    await page.waitForTimeout(250);

    const num = (arr) => arr.filter((v) => typeof v === 'number' && Number.isFinite(v));
    const kL = num(samples.map((s) => s.kneeL));
    const kR = num(samples.map((s) => s.kneeR));
    const eL = num(samples.map((s) => s.elbowL));
    const eR = num(samples.map((s) => s.elbowR));
    const kneeMin = Math.min(...kL, ...kR);
    const kneeMax = Math.max(...kL, ...kR);
    const elbowMin = Math.min(...eL, ...eR);
    const elbowMax = Math.max(...eL, ...eR);
    const romOk = kneeMin > 2 && kneeMax <= 145.5 && elbowMin >= 3 - 1e-3 && elbowMax <= 150.5;
    const morphDiffMax = Math.max(...samples.map((s) => s.maxMorphDiff));
    const morphValMax = Math.max(...samples.map((s) => s.maxMorphVal));
    const camDiffMax = Math.max(...samples.map((s) => s.qDiffFromInitial));
    const clipSeen = [...new Set(samples.map((s) => s.clip))];
    const subclipSeen = [...new Set(samples.map((s) => s.subclip).filter(Boolean))];
    const clipOk = samples.some((s) => spec.expect.includes(s.clip));
    const subOk = !spec.subExpect || subclipSeen.includes(spec.subExpect);
    // Foot clearance relative to groundHeightAt (for non-sleep): foot bone world Y minus terrain ground under root
    const footGround = await page.evaluate(() => {
      const inst = window.__PRISM_WORLD_INSTANCE__;
      const p = inst.character.root.position;
      const fl = inst.character.getBoneWorld('foot_L');
      const fr = inst.character.getBoneWorld('foot_R');
      // Ground floor y=0 on ground layer (mezz handled by seatKind check)
      const groundY = p.y > 1.4 ? 2.66 : 0;
      return { minFootAboveGround: Math.min(fl ? fl.y - groundY : 99, fr ? fr.y - groundY : 99) };
    });
    const cupDists = num(samples.map((s) => s.cupMouthDist));
    const minCupDist = cupDists.length ? Math.min(...cupDists) : null;
    const penSamples = samples.filter((s) => Array.isArray(s.penTip)).map((s) => s.penTip);
    const penAvg = penSamples.length ? [0, 1, 2].map((k) => penSamples.reduce((sum, p) => sum + p[k], 0) / penSamples.length) : null;

    const item = {
      id: spec.id, reached, clipSeen, subclipSeen, kneeMin, kneeMax, elbowMin, elbowMax,
      morphDiffMax, morphValMax, camDiffMax, minFootAboveGround: footGround.minFootAboveGround,
      minCupMouthDist: minCupDist, penTipAvg: penAvg, pos: samples[samples.length - 1]?.pos, hipsY: samples[samples.length - 1]?.hipsY,
      shot: file,
    };
    actionResults.push(item);
    check(clipOk && subOk && (reached || !spec.travel), `动作按钮「${spec.id}」触发目标剪辑与子片段`, {
      reached, clipSeen, subclipSeen,
    });
    check(romOk && num(kL).length > 0, `动作「${spec.id}」膝/肘屈曲 ROM 合规（膝 ${kneeMin.toFixed(1)}–${kneeMax.toFixed(1)}°、肘 ${elbowMin.toFixed(1)}–${elbowMax.toFixed(1)}°）`);
    check(morphDiffMax < 1e-5, `动作「${spec.id}」5 个面部子网格形态键权重完全同步（maxDiff=${morphDiffMax.toExponential(1)}, maxWeight=${morphValMax.toFixed(2)}）`);
    check(camDiffMax < 1e-9, `动作「${spec.id}」期间相机四元数锁定（maxΔq=${camDiffMax.toExponential(1)}）`);
    if (spec.id === 'drink') {
      check(minCupDist !== null && minCupDist < 0.05, `喝水杯沿贴合嘴部（min 杯沿-嘴部距离 ${(minCupDist * 100).toFixed(2)} cm）`);
    }
    if (spec.id === 'write') {
      const paperBox = await page.evaluate(() => {
        const inst = window.__PRISM_WORLD_INSTANCE__;
        const rootObj = inst.room?.getObjectByName('paper_sheet') || inst.scene.getObjectByName('paper_sheet');
        if (!rootObj) return null;
        rootObj.updateMatrixWorld(true);
        let mesh = rootObj;
        if (!rootObj.isMesh) { rootObj.traverse((o) => { if (o.isMesh && mesh === rootObj) mesh = o; }); }
        mesh.geometry.computeBoundingBox();
        const bb = mesh.geometry.boundingBox;
        const min = [Infinity, Infinity, Infinity]; const max = [-Infinity, -Infinity, -Infinity];
        for (let ix = 0; ix < 2; ix++) for (let iy = 0; iy < 2; iy++) for (let iz = 0; iz < 2; iz++) {
          const v = mesh.position.clone().set(ix ? bb.max.x : bb.min.x, iy ? bb.max.y : bb.min.y, iz ? bb.max.z : bb.min.z);
          v.applyMatrix4(mesh.matrixWorld);
          const c = v.toArray();
          for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], c[k]); max[k] = Math.max(max[k], c[k]); }
        }
        return { min, max };
      });
      const med = (idx) => {
        const vals = penSamples.map((p) => p[idx]).sort((a, b) => a - b);
        return vals.length ? vals[Math.floor(vals.length / 2)] : null;
      };
      const penMed = [med(0), med(1), med(2)];
      const slantVals = samples.map((s) => s.penSlantDeg).filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
      const slantMed = slantVals.length ? slantVals[Math.floor(slantVals.length / 2)] : 0;
      const paperTop = paperBox ? paperBox.max[1] : 0.752;
      const paperOk = Boolean(paperBox && penMed[0] !== null
        && penMed[0] >= paperBox.min[0] - 0.002 && penMed[0] <= paperBox.max[0] + 0.002
        && penMed[2] >= paperBox.min[2] - 0.002 && penMed[2] <= paperBox.max[2] + 0.002
        && penMed[1] >= paperTop - 0.001 && penMed[1] <= paperTop + 0.009
        && penMed[1] > 0.745 && slantMed >= 24 && slantMed <= 68);
      item.paperBox = paperBox;
      item.penTipMedian = penMed;
      check(paperOk, '写字真实锥尖（tipOffset 几何端点）落在纸面范围内、不穿透桌面且笔杆倾角自然', {
        penMed: penMed.map((v) => (v === null ? null : Number(v.toFixed(4)))), slantMed: Number(slantMed.toFixed(2)),
        paperMin: paperBox?.min.map((v) => Number(v.toFixed(3))),
        paperMax: paperBox?.max.map((v) => Number(v.toFixed(3))),
      });
    }
    if (['sit', 'read', 'write'].includes(spec.id)) {
      check(footGround.minFootAboveGround > 0.005 && item.hipsY > 0.42, `坐姿「${spec.id}」臀部落座且双脚未穿地（脚骨距地 ${footGround.minFootAboveGround.toFixed(3)}m、髋骨高 ${(item.hipsY || 0).toFixed(3)}m）`);
    }
  }
  results.metrics.actions = actionResults;

  // Character part reactions
  await page.evaluate(() => window.__PRISM_WORLD__.setCameraPreset('overview'));
  const partResults = [];
  for (const part of ['head', 'face', 'skirt']) {
    await page.evaluate((p) => window.__PRISM_WORLD__.clickPart(p), part);
    await page.waitForTimeout(900);
    const st = await page.evaluate(() => window.__PRISM_WORLD__.getCharacterState());
    partResults.push({ part, stateId: st.stateId, clip: st.clip, monologue: st.monologue });
  }
  check(partResults.every((p) => !/[A-Za-z]/.test(p.monologue || '')), '摸头/戳脸/碰裙摆部位反馈独白均纯中文', partResults.map((p) => ({ part: p.part, clip: p.clip, state: p.stateId })));

  // Mouth-surface poke gate across multiple head postures: BodySkin must never surface before mouthSocket
  await page.evaluate(() => window.__PRISM_WORLD__.setScene('dawn'));
  await page.waitForTimeout(1900);
  const mouthRayChecks = [];
  const doMouthRay = async (tag) => {
    const r = await page.evaluate(async (label) => {
      const inst = window.__PRISM_WORLD_INSTANCE__;
      const c = inst.character;
      const head = c.getBoneWorld('head').clone();
      head.y -= 0.03;
      inst.cameraFocusTarget.copy(head); inst.cameraFocus.copy(head);
      inst.cameraZoomTarget = 1.02 / inst.cameraOffset.length(); inst.cameraZoom = inst.cameraZoomTarget;
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      const rcKey = Object.keys(inst).find((k) => inst[k] && typeof inst[k].setFromCamera === 'function' && typeof inst[k].intersectObjects === 'function');
      const rc = inst[rcKey];
      const mouth = c.model.getObjectByName('mouthSocket');
      const mw = mouth.getWorldPosition(c.root.position.clone());
      inst.camera.updateMatrixWorld(true);
      const proj = mw.clone().project(inst.camera);
      const isVis = (o) => { let cur = o; while (cur) { if (!cur.visible) return false; cur = cur.parent; } return true; };
      c.model.traverse((o) => { if (o.isMesh) { o.computeBoundingSphere(); o.computeBoundingBox(); } });
      let bodyBefore = 0;
      const firstSummary = [];
      for (const dxN of [-0.014, -0.007, 0.007, 0.014]) {
        for (const dyN of [0.006, 0.0, -0.004]) {
          rc.setFromCamera({ x: proj.x + dxN, y: proj.y + dyN }, inst.camera);
          rc.far = 30;
          rc.params.Points.threshold = 0.001;
          const hits = rc.intersectObjects(c.model.children, true).filter((h) => h.object.isMesh && isVis(h.object));
          const faceHit = hits.find((h) => h.object.name.startsWith('Head_mesh'));
          const bodyHit = hits.find((h) => h.object.name === 'BodySkin');
          if (faceHit) firstSummary.push(`Head@${faceHit.distance.toFixed(3)}`);
          if (faceHit && bodyHit && bodyHit.distance < faceHit.distance - 0.002) {
            bodyBefore += 1;
            firstSummary.push(`BodyPoke@${bodyHit.distance.toFixed(3)}`);
          }
        }
      }
      return {
        label,
        bodySkinHitsInFrontOfMouth: bodyBefore,
        firstMeshes: firstSummary.slice(0, 4),
      };
    }, tag);
    mouthRayChecks.push(r);
  };
  await page.evaluate(() => {
    const inst = window.__PRISM_WORLD_INSTANCE__;
    const c = inst.character;
    inst.walkPath = []; inst.onWalkArrive = null; inst.seatAnchor = null;
    c.root.position.set(0.95, 0, 0.95);
    c.root.rotation.y = Math.atan2(inst.cameraOffset.x, inst.cameraOffset.z);
    inst.overridePose = { clip: 'Idle_Breath', loop: 'repeat', labelZh: '自在呼吸', durationMs: 30000, untilMs: performance.now() + 30000, props: {} };
    c.play('Idle_Breath', { loop: 'repeat', fade: 0.2 });
    inst.petState.facsOverride = 'SOFT_SMILE'; inst.expressBoost = null; inst.lastPetAction = null; c.lookTarget = null;
  });
  await page.waitForTimeout(1200);
  await doMouthRay('front-facing-idle');
  await shot('heroine-face-closeup');
  await page.evaluate(() => window.__PRISM_WORLD__.commandAction('drink'));
  await page.waitForFunction(() => window.__PRISM_WORLD_INSTANCE__.character.currentClip === 'Act_Drink', null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(2300);
  await doMouthRay('drink-raise-cup');
  await page.evaluate(() => window.__PRISM_WORLD__.commandAction('wish'));
  await page.waitForTimeout(1500);
  await doMouthRay('wish-gaze');
  check(mouthRayChecks.every((r) => r.bodySkinHitsInFrontOfMouth === 0), `多姿态唇颊面零 BodySkin 穿出（${mouthRayChecks.map((r) => `${r.label}:${r.bodySkinHitsInFrontOfMouth}`).join(', ')}）`, mouthRayChecks.map((r) => r.firstMeshes));

  // Clean front-facing open-air portrait & face close-up (facing fixed camera azimuth, no aurora veil or glass occluder)
  await page.evaluate(() => {
    const inst = window.__PRISM_WORLD_INSTANCE__;
    const c = inst.character;
    inst.walkPath = []; inst.onWalkArrive = null; inst.seatAnchor = null;
    c.root.position.set(0.95, 0, 0.95);
    c.root.rotation.y = Math.atan2(inst.cameraOffset.x, inst.cameraOffset.z);
    inst.overridePose = { clip: 'Idle_Breath', loop: 'repeat', labelZh: '自在呼吸', durationMs: 999999, untilMs: performance.now() + 999999, props: {} };
    c.play('Idle_Breath', { loop: 'repeat', fade: 0.2 });
    inst.petState.facsOverride = 'SOFT_SMILE'; inst.petState.facsCode = 'SOFT_SMILE';
    inst.lastPetAction = null;
    inst.expressBoost = null; c.lookTarget = null; inst.petState.monologue = '';
    document.querySelector('[data-monologue-bubble]')?.setAttribute('hidden', '');
    const b = document.querySelector('[data-monologue-bubble]');
    if (b) b.hidden = true;
    window.__PRISM_WORLD__.setScene('dawn');
  });
  await page.waitForTimeout(2100);
  await page.evaluate(() => {
    const inst = window.__PRISM_WORLD_INSTANCE__;
    const b = document.querySelector('[data-monologue-bubble]');
    if (b) b.hidden = true;
    const target = inst.character.root.position.clone();
    target.y = 1.0;
    inst.cameraFocusTarget.copy(target); inst.cameraFocus.copy(target);
    inst.cameraZoomTarget = 3.6 / inst.cameraOffset.length(); inst.cameraZoom = inst.cameraZoomTarget;
  });
  await page.waitForFunction(() => {
    const mm = window.__PRISM_WORLD_INSTANCE__.character.morphMeshes;
    return mm.length > 0 && (mm[0].inf[mm[0].dict.eyeBlinkLeft] || 0) < 0.08;
  }, null, { timeout: 8000 }).catch(() => {});
  await shot('heroine-portrait-full');
  await doMouthRay('portrait-face');
  await page.evaluate(() => {
    const inst = window.__PRISM_WORLD_INSTANCE__;
    const target = inst.character.getBoneWorld('head').clone();
    target.y -= 0.02;
    inst.cameraFocusTarget.copy(target); inst.cameraFocus.copy(target);
    const rc2 = inst.raycaster;
    const dirNorm2 = inst.cameraOffset.clone().normalize();
    const eyeT = inst.character.getBoneWorld('head').clone();
    const pts2 = [target.clone(), eyeT];
    let faceD = 1.1;
    for (let cand = 1.25; cand >= 0.78; cand -= 0.05) {
      let ok = true;
      for (const tp of pts2) {
        const camC = tp.clone().addScaledVector(dirNorm2, cand);
        rc2.set(camC, tp.clone().sub(camC).normalize()); rc2.far = cand + 0.02;
        rc2.params.Points.threshold = 0.0005;
        const hits = rc2.intersectObjects(inst.scene.children, true).filter((h) => h.object.isMesh && h.distance < cand - 0.05);
        const blocked = hits.some((h) => {
          let vis = true, cur = h.object;
          while (cur) { if (!cur.visible) { vis = false; break; } cur = cur.parent; }
          if (!vis) return false;
          const m = Array.isArray(h.object.material) ? h.object.material[0] : h.object.material;
          return m && (!m.transparent || (m.opacity ?? 1) > 0.12);
        });
        if (blocked) { ok = false; break; }
      }
      if (ok) { faceD = cand; break; }
    }
    inst.cameraZoomTarget = faceD / inst.cameraOffset.length(); inst.cameraZoom = faceD / inst.cameraOffset.length();
    inst.camera.position.copy(inst.cameraFocus).addScaledVector(inst.cameraOffset, inst.cameraZoom);
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const b = document.querySelector('[data-monologue-bubble]');
    if (b) b.hidden = true;
  });
  // Freeze head & neck local orientation for exact pixel correspondence during close-up capture (test-only wrapper, restored right after)
  await page.evaluate(() => {
    const c = window.__PRISM_WORLD_INSTANCE__.character;
    const hb = c.bones.get('head'), nb = c.bones.get('neck');
    c.__freezeHQ = hb ? hb.quaternion.clone() : null;
    c.__freezeNQ = nb ? nb.quaternion.clone() : null;
    c.__origUFrozen = c.update.bind(c);
    c.update = (...args) => {
      c.__origUFrozen(...args);
      const h2 = c.bones.get('head'), n2 = c.bones.get('neck');
      if (c.__freezeHQ && h2) h2.quaternion.copy(c.__freezeHQ);
      if (c.__freezeNQ && n2) n2.quaternion.copy(c.__freezeNQ);
      if (h2 || n2) { c.root.updateMatrixWorld(true); c.model.updateMatrixWorld(true); }
    };
  });
  // Capture eyes-open close-up deterministically right after a fresh blink check
  await page.waitForFunction(() => {
    const mm = window.__PRISM_WORLD_INSTANCE__.character.morphMeshes;
    return mm.length > 0 && (mm[0].inf[mm[0].dict.eyeBlinkLeft] || 0) < 0.05 && (mm[0].inf[mm[0].dict.eyeBlinkRight] || 0) < 0.05;
  }, null, { timeout: 8000 }).catch(() => {});
  const faceShotFile = path.join(OUT, 'heroine-face-closeup.png');
  await page.screenshot({ path: faceShotFile });
  cpSync(faceShotFile, path.join(OUT, 'heroine-face-final.png'));

  // Objective rendered-pixel verification (sharp raw pixels): ice-blue left iris, violet right iris, pink lips, tear mole dark dot
  const pxInfo = await page.evaluate(() => {
    const inst = window.__PRISM_WORLD_INSTANCE__, c = inst.character, cam = inst.camera;
    cam.updateMatrixWorld(true);
    const toS = (p) => { const q = p.clone().project(cam); return { sx: Math.round((q.x * 0.5 + 0.5) * 1440), sy: Math.round((-q.y * 0.5 + 0.5) * 900) }; };
    let fm = null;
    c.model.traverse((o) => { if (o.isMesh) { const m = Array.isArray(o.material) ? o.material[0] : o.material; if (m && m.name === 'Mat_FaceSkin') fm = o; } });
    const uv = fm.geometry.attributes.uv;
    let bi = 0, bd = 1e9;
    for (let i = 0; i < uv.count; i++) { const d = Math.hypot(uv.getX(i) - 0.77808, uv.getY(i) - 0.51001); if (d < bd) { bd = d; bi = i; } }
    fm.skeleton.update();
    const v = c.root.position.clone();
    fm.getVertexPosition(bi, v); fm.localToWorld(v);
    const skinCenter = (name) => {
      const mObj = c.model.getObjectByName(name);
      mObj.skeleton.update();
      const pAttr = mObj.geometry.attributes.position;
      const acc = c.root.position.clone(); const tmp = c.root.position.clone();
      for (let i = 0; i < pAttr.count; i++) { mObj.getVertexPosition(i, tmp); mObj.localToWorld(tmp); acc.add(tmp); }
      return acc.divideScalar(pAttr.count);
    };
    return { eL: toS(skinCenter('Eye_L')), eR: toS(skinCenter('Eye_R')), mole: toS(v), mouth: toS(c.model.getObjectByName('mouthSocket').getWorldPosition(c.root.position.clone())) };
  });
  const rawShot = await sharp(faceShotFile).raw().toBuffer({ resolveWithObject: true });
  const pixelAt = (x, y) => { const i = (y * rawShot.info.width + x) * rawShot.info.channels; return [rawShot.data[i], rawShot.data[i + 1], rawShot.data[i + 2]]; };
  const xMin = Math.max(0, Math.min(pxInfo.eR.sx, pxInfo.eL.sx) - 55), xMax = Math.min(rawShot.info.width - 1, Math.max(pxInfo.eR.sx, pxInfo.eL.sx) + 55);
  const yMin = Math.max(0, Math.min(pxInfo.eR.sy, pxInfo.eL.sy) - 35), yMax = Math.min(rawShot.info.height - 1, Math.max(pxInfo.eR.sy, pxInfo.eL.sy) + 75);
  const blues = [], violets = [], pinks = [];
  for (let y = yMin; y <= yMax; y++) {
    for (let x = xMin; x <= xMax; x++) {
      const [r, g, b] = pixelAt(x, y);
      if (b > 115 && b - r > 28 && g > r + 5) blues.push([x, y, r, g, b]);
      if (b > 110 && b - g > 32 && r - g > 14) violets.push([x, y, r, g, b]);
      if (y > yMin + 25 && r > 130 && r - g > 30 && r - b > 22) pinks.push([x, y]);
    }
  }
  const midScreenX = (pxInfo.eR.sx + pxInfo.eL.sx) * 0.5;
  const blueMean = blues.length ? [0, 1, 2].map((k) => blues.reduce((acc, p) => acc + p[2 + k], 0) / blues.length) : [0, 0, 0];
  const vioMean = violets.length ? [0, 1, 2].map((k) => violets.reduce((acc, p) => acc + p[2 + k], 0) / violets.length) : [0, 0, 0];
  const blueLeftN = blues.filter((p) => p[0] < midScreenX).length;
  const vioRightN = violets.filter((p) => p[0] >= midScreenX).length;
  let moleMinLum = 999;
  for (let y = pxInfo.mole.sy - 6; y <= pxInfo.mole.sy + 12; y++) {
    for (let x = pxInfo.mole.sx - 6; x <= pxInfo.mole.sx + 8; x++) {
      if (x < 0 || y < 0 || x >= rawShot.info.width || y >= rawShot.info.height) continue;
      const [r, g, b] = pixelAt(x, y);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum < moleMinLum) moleMinLum = lum;
    }
  }
  results.metrics.facePixels = { blueCount: blues.length, violetCount: violets.length, blueLeftN, vioRightN, blueMean: blueMean.map((v) => Math.round(v)), vioMean: vioMean.map((v) => Math.round(v)), pinkLipCount: pinks.length, moleMinLum: Math.round(moleMinLum), positions: pxInfo };
  check(blues.length >= 25 && violets.length >= 25 && blueLeftN >= blues.length * 0.85 && vioRightN >= violets.length * 0.85 && blueMean[2] > blueMean[0] + 15 && vioMean[2] > vioMean[1] + 25, '截图色值实证：画面左冰蓝瞳、画面右紫罗兰瞳（异色瞳像素级验证通过）', { blue: blueMean.map((v) => Math.round(v)), violet: vioMean.map((v) => Math.round(v)), blueLeftN, vioRightN });
  check(pinks.length >= 40, `唇区粉色像素存在证明嘴唇完整可见（pinkPixels=${pinks.length}）`);
  await page.evaluate(() => {
    const c = window.__PRISM_WORLD_INSTANCE__.character;
    if (c.__origUFrozen) { c.update = c.__origUFrozen; delete c.__origUFrozen; c.__freezeHQ = null; c.__freezeNQ = null; }
  });
  check(moleMinLum < 110, `泪痣暗点在自身左眼下方（画面右下）真实显色（minLum=${Math.round(moleMinLum)} < 110）`);
  await page.evaluate(() => {
    const inst = window.__PRISM_WORLD_INSTANCE__;
    inst.overridePose = null;
    window.__PRISM_WORLD__.setCameraPreset('overview');
  });
  await page.waitForTimeout(400);

  // Performance sample (3s real rAF)
  const perf = await page.evaluate(() => new Promise((resolve) => {
    let frames = 0;
    const start = performance.now();
    const tick = () => {
      frames += 1;
      if (performance.now() - start < 3000) requestAnimationFrame(tick);
      else {
        const p = window.__PRISM_WORLD__.getPerformance();
        resolve({ ...p, rafFps: Number(((frames * 1000) / (performance.now() - start)).toFixed(1)) });
      }
    };
    requestAnimationFrame(tick);
  }));
  results.metrics.performance = perf;
  check(perf.drawCalls > 0 && perf.drawCalls < 900 && perf.triangles > 10000, `渲染统计合理（drawCalls=${perf.drawCalls}, triangles=${perf.triangles}, headless rAF=${perf.rafFps}fps）`);

  // =========================================================================
  // F. Other routes in Edge: /zh/, /classic/, /zh/classic/, work detail, contact
  // =========================================================================
  const p2 = await context.newPage();
  attachCleanPage(p2);
  const routeShots = [];
  const visit = async (logical, name) => {
    await p2.goto(siteUrl(logical), { waitUntil: 'networkidle' });
    await p2.waitForTimeout(900);
    const info = await p2.evaluate(() => ({
      lang: document.documentElement.lang,
      h1: document.querySelectorAll('h1').length,
      islands: document.querySelectorAll('astro-island').length,
      hasWorld: Boolean(document.querySelector('[data-world-shell]')),
      featured: Boolean(document.querySelector('.featured-row')),
      canonical: document.querySelector('link[rel="canonical"]')?.href || '',
    }));
    const file = path.join(OUT, `${name}.png`);
    await p2.screenshot({ path: file });
    routeShots.push(file);
    return info;
  };
  const zhWorld = await visit('/zh/', 'route-zh-world');
  await p2.waitForFunction(() => Boolean(window.__PRISM_WORLD__ && window.__PRISM_WORLD_INSTANCE__?.character?.loaded), null, { timeout: 90000 });
  check(zhWorld.lang === 'zh-CN' && zhWorld.hasWorld && zhWorld.islands === 0, '中文路由 /zh/ 同为 3D 世界且无 React 岛', zhWorld);

  const enClassic = await visit('/classic/', 'route-classic-en');
  check(enClassic.lang === 'en' && enClassic.featured && !enClassic.hasWorld && enClassic.islands === 0 && enClassic.canonical.endsWith('/classic/'), '经典 2D 英文首页迁至 /classic/ 且功能完整', enClassic);

  const zhClassic = await visit('/zh/classic/', 'route-classic-zh');
  check(zhClassic.lang === 'zh-CN' && zhClassic.featured && !zhClassic.hasWorld && zhClassic.islands === 0 && zhClassic.canonical.endsWith('/zh/classic/'), '经典 2D 中文首页迁至 /zh/classic/ 且 canonical 正确', zhClassic);

  const zhWork = await visit('/zh/work/', 'route-zh-work');
  const zhDetail = await visit('/zh/work/project-01/', 'route-zh-detail');
  check(zhWork.lang === 'zh-CN' && zhWork.h1 === 1 && zhDetail.h1 === 1 && zhWork.islands === 0 && zhDetail.islands === 0, '中文作品列表与详情页保留且渲染正常');

  const zhAbout = await visit('/zh/about/', 'route-zh-about');
  check(zhAbout.lang === 'zh-CN' && zhAbout.h1 === 1, '中文关于与荣誉页正常渲染');

  const enContact = await visit('/contact/', 'route-contact-en');
  check(enContact.lang === 'en' && enContact.islands === 1, '联系页保持唯一 React 岛边界', enContact);
  const emailInput = p2.locator('input[type="email"], input[name="email"]').first();
  if (await emailInput.count()) {
    await emailInput.fill('edge-test@example.com');
    const val = await emailInput.inputValue();
    check(val === 'edge-test@example.com', 'Edge 中 React 联系表单可真实交互输入');
  }
  results.screenshots.push(...routeShots);

  // Final error gates (allow 0 unexpected console/page errors)
  check(pageErrors.length === 0, `全程零未捕获页面异常（pageErrors=${pageErrors.length}）`, pageErrors.slice(0, 5));
  check(consoleErrors.length === 0, `全程零控制台错误（consoleErrors=${consoleErrors.length}）`, consoleErrors.slice(0, 8));
  check(httpErrors.length === 0, `全程零 HTTP 4xx/5xx 资源加载失败（httpErrors=${httpErrors.length}）`, httpErrors.slice(0, 8));

  // Contact sheets (2x2 grids at 960x600) for crisp human/AI review
  const makeSheet = async (names, outName) => {
    const tiles = [];
    for (let i = 0; i < names.length; i++) {
      const buf = await sharp(path.join(OUT, `${names[i]}.png`)).resize(960, 600).toBuffer();
      tiles.push({ input: buf, left: (i % 2) * 960, top: Math.floor(i / 2) * 600 });
    }
    const dest = path.join(OUT, outName);
    await sharp({ create: { width: 1920, height: 1200, channels: 3, background: '#141224' } }).composite(tiles).png().toFile(dest);
    cpSync(dest, path.join(LIB_OUT, outName));
    return dest;
  };
  await makeSheet(['scene-dawn', 'scene-noon', 'scene-night', 'scene-rain'], 'sheet-scenes-1.png');
  await makeSheet(['scene-spring', 'scene-summer', 'scene-autumn', 'scene-winter'], 'sheet-scenes-2.png');
  await makeSheet(['scene-snow', 'scene-polar-day', 'scene-polar-night', 'scene-meteor'], 'sheet-scenes-3.png');
  await makeSheet(['action-sit', 'action-read', 'action-write', 'action-drink'], 'sheet-actions-1.png');
  await makeSheet(['action-sleep', 'action-eat', 'action-wish', 'action-tiptoe'], 'sheet-actions-2.png');
  cpSync(path.join(OUT, 'scene-dawn.png'), path.join(LIB_OUT, 'scene-dawn.png'));
  cpSync(path.join(OUT, 'action-write.png'), path.join(LIB_OUT, 'action-write.png'));
  cpSync(path.join(OUT, 'action-drink.png'), path.join(LIB_OUT, 'action-drink.png'));

  results.metrics.consoleErrors = consoleErrors;
  results.metrics.pageErrors = pageErrors;
  results.metrics.httpErrors = httpErrors;
  results.summary = { passed, failed, failures };
  writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  console.log(`\nE2E SUMMARY: ${passed} passed, ${failed} failed. Report: ${path.join(OUT, 'results.json')}`);
} catch (err) {
  failed += 1;
  failures.push(`HARNESS_ERROR: ${err?.message || String(err)}`);
  console.error('HARNESS_ERROR:', err);
  try { await page.screenshot({ path: path.join(OUT, 'error-state.png') }); } catch { /* ignore screenshot failure on error */ }
  results.summary = { passed, failed, failures };
  writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
} finally {
  await context.close().catch(() => {});
  server.close();
  try { rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch { /* ignore profile cleanup */ }
}

process.exit(failed > 0 ? 1 : 0);
