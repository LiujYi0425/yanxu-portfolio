import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  SCENE_ORDER,
  SCENES,
  sceneSignature,
  ROOM_BOUNDS,
  MEZZANINE,
  STAIRS,
  STAIRS_WAYPOINTS,
  FURNITURE_AABBS,
  WALK_STATIONS,
  groundHeightAt,
  isWalkable,
  findPath,
  MORPH_NAMES,
  adaptFacsToMorphTargets,
  applyFacsToMesh,
  blinkCurveAt,
  FACS_PRESETS,
  PORTFOLIO_ENTRIES,
  getEntryByContainer,
  createUnlockState,
  unlockEntry,
  regionEffectForNode,
  PET_STATES,
  PET_STATE_MAP,
  PET_MONOLOGUES_ZH,
  PART_FEEDBACK,
  CLIP_FOR_STATE,
  GLB_CLIPS,
  createRng,
  createPetState,
  tickPet,
  triggerPetEvent,
  handlePetMessage,
} from '../../src/world/domain/index.ts';
import { createAudioEngine } from '../../src/world/audio.ts';

const readJson = async (rel) => JSON.parse(await readFile(new URL(rel, import.meta.url), 'utf8'));

const worksData = await readJson('../../src/content/works.json');
const aboutData = await readJson('../../src/content/about.json');
const archiveData = await readJson('../../src/content/archive.json');
const audioManifest = await readJson('../../public/world/audio/audio-manifest.json');

const HAS_LATIN = /[A-Za-z]/;
const NUMERALS_ZH = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const EXPECTED_SCENE_NAMES = ['清晨', '正午', '夜晚', '暴雨', '春天', '夏天', '秋天', '冬天', '雪天', '极昼', '极夜', '流星雨'];
const VALID_CLIPS = new Set([
  'Idle_Breath', 'Idle_LookAround', 'Idle_Stretch', 'Idle_Yawn', 'Idle_Daydream',
  'Act_Drink', 'Sit_Base', 'Read_Book', 'Write_Note', 'Sleep_Bed',
  'React_Touch', 'Walk_Locomotion', 'Reach_Use', 'Window_Gaze',
  'Idle_Tiptoe', 'Eat_Snack', 'Arrange_Books', 'Sleep_Turn', 'React_HeadPat',
  'React_Tsundere', 'Warm_Hands', 'Fan_Self', 'Piano_Air', 'Wish_Gesture',
]);
const P0_CLIPS = new Set([
  'Idle_Breath', 'Idle_LookAround', 'Idle_Stretch', 'Idle_Yawn', 'Idle_Daydream',
  'Act_Drink', 'Sit_Base', 'Read_Book', 'Write_Note', 'Sleep_Bed',
  'React_Touch', 'Walk_Locomotion', 'Reach_Use', 'Window_Gaze',
]);

test('场景：12 场景顺序、纯中文可见字段、独特转场与色彩参数齐全', () => {
  assert.deepEqual(SCENE_ORDER, [
    'dawn', 'noon', 'night', 'rain', 'spring', 'summer',
    'autumn', 'winter', 'snow', 'polar-day', 'polar-night', 'meteor',
  ]);
  SCENE_ORDER.forEach((id, i) => {
    const sc = SCENES[id];
    assert.ok(sc, `场景 ${id} 必须存在`);
    assert.equal(sc.id, id);
    assert.equal(sc.index, i);
    assert.equal(sc.numeralZh, NUMERALS_ZH[i]);
    assert.equal(sc.nameZh, EXPECTED_SCENE_NAMES[i]);
    for (const field of ['nameZh', 'subtitleZh', 'descZh', 'timeLabelZh', 'transitionNameZh']) {
      const val = field === 'transitionNameZh' ? sc.fx.transitionNameZh : sc[field];
      assert.ok(val && val.length >= 2, `${id}.${field} 非空`);
      assert.equal(HAS_LATIN.test(val), false, `${id}.${field} 含拉丁字母：${val}`);
    }
    assert.ok(sc.subtitleZh.length >= 4 && sc.subtitleZh.length <= 10);
    assert.match(sc.sky.zenith, /^#[0-9a-f]{6}$/i);
    assert.match(sc.sky.horizon, /^#[0-9a-f]{6}$/i);
    assert.match(sc.fx.accent, /^#[0-9a-f]{6}$/i);
    assert.equal(sc.sky.sunDir.length, 3);
    assert.ok(sc.particles.rain >= 0 && sc.particles.rain <= 1);
  });
});

test('场景：12 套灯具与陈设矩阵签名两两不同，夏冬、昼夜与粒子特征准确', () => {
  const sigs = SCENE_ORDER.map(sceneSignature);
  assert.equal(new Set(sigs).size, 12, '12 个场景 lights+props 签名必须互不相同');

  const summer = SCENES.summer.indoor;
  assert.equal(summer.props.summerFan, true);
  assert.equal(summer.props.winterHeater, false);
  assert.equal(summer.props.winterBlanket, false);
  assert.equal(summer.props.springFlowers, false);
  assert.equal(summer.props.autumnBranch, false);

  for (const id of ['winter', 'snow', 'polar-night']) {
    const { props } = SCENES[id].indoor;
    assert.equal(props.winterHeater, true, `${id} 电暖器开`);
    assert.equal(props.winterBlanket, true, `${id} 毛毯开`);
    assert.equal(props.summerFan, false, `${id} 夏扇关`);
    assert.equal(props.springFlowers, false, `${id} 春花关`);
  }
  assert.equal(SCENES.snow.indoor.props.snowGlobe, true);
  assert.equal(SCENES['polar-night'].indoor.props.snowGlobe, true);
  assert.equal(SCENES.spring.indoor.props.springFlowers, true);
  assert.equal(SCENES.autumn.indoor.props.autumnBranch, true);

  for (const k of ['ceiling', 'deskLamp', 'bedUnder']) {
    assert.ok(SCENES.noon.indoor.lights[k] < 0.1, `正午 ${k} 关`);
    assert.ok(SCENES.night.indoor.lights[k] > 0.2, `夜晚 ${k} 开`);
  }
  assert.ok(SCENES.rain.particles.rain > 0.5);
  assert.equal(SCENES.rain.particles.windowRain, true);
  assert.equal(SCENES.rain.particles.lightning, true);
  assert.ok(SCENES.snow.particles.snow > 0.5);
  assert.ok(SCENES.meteor.particles.meteors > 0.5);
  assert.ok(SCENES['polar-day'].particles.stars < 0.1);
  assert.ok(SCENES['polar-night'].particles.aurora > 0.5);
});

test('场景：每场景 preferredStates 都属于 32 个真实状态 ID，心情增减键合法', () => {
  const ids = new Set(PET_STATES.map((s) => s.id));
  assert.equal(ids.size, 32);
  const needKeys = new Set(['mood', 'energy', 'thirst', 'focus', 'curiosity', 'affinity']);
  for (const id of SCENE_ORDER) {
    const c = SCENES[id].character;
    assert.ok(c.preferredStates.length >= 3);
    for (const st of c.preferredStates) assert.ok(ids.has(st), `${id} 引用了不存在的状态 ${st}`);
    for (const k of Object.keys(c.moodDelta)) assert.ok(needKeys.has(k));
  }
});

test('作品集：23 项映射与真实内容 ID 对齐、默认全隐藏、文案零拉丁与占位诚实', () => {
  assert.equal(PORTFOLIO_ENTRIES.length, 23);
  const works = PORTFOLIO_ENTRIES.filter((e) => e.kind === 'work');
  const honors = PORTFOLIO_ENTRIES.filter((e) => e.kind === 'honor');
  const archives = PORTFOLIO_ENTRIES.filter((e) => e.kind === 'archive');
  assert.equal(works.length, 6);
  assert.equal(honors.length, 9);
  assert.equal(archives.length, 8);

  assert.deepEqual(new Set(works.map((e) => e.id)), new Set(worksData.items.map((w) => w.id)));
  assert.deepEqual(new Set(honors.map((e) => e.id)), new Set(aboutData.recognition.map((r) => r.id)));
  const archiveItems = archiveData.categories.flatMap((c) => c.items);
  assert.deepEqual(new Set(archives.map((e) => e.id)), new Set(archiveItems.map((i) => i.id)));

  const initial = createUnlockState();
  assert.equal(Object.keys(initial).length, 23);
  for (const v of Object.values(initial)) assert.equal(v, false);
  for (const e of PORTFOLIO_ENTRIES) {
    assert.equal(e.hiddenByDefault, true);
    for (const k of ['titleZh', 'summaryZh', 'metaZh', 'effectNameZh', 'bonusDescZh']) {
      assert.equal(HAS_LATIN.test(e[k]), false, `${e.id}.${k} 含拉丁字母：${e[k]}`);
    }
    assert.ok(e.titleZh.includes('占位') || e.summaryZh.includes('占位'), `${e.id} 必须保留占位语义`);
    assert.ok(e.summaryZh.length >= 30 && e.summaryZh.length <= 70);
    assert.ok(e.sfxTrigger in audioManifest.triggers, `${e.id} 音效触发键 ${e.sfxTrigger} 不在清单中`);
    assert.match(e.accentHex, /^#[0-9a-f]{6}$/i);
  }
  for (const e of works) {
    const item = worksData.items.find((w) => w.id === e.id);
    assert.equal(e.targetUrl, `/work/${item.slug}/`);
    assert.equal(e.previewImage, item.cover.src);
  }

  const containers15 = new Set([...works, ...honors].map((e) => e.containerNode));
  assert.ok(containers15.size >= 10);
  const effects15 = new Set([...works, ...honors].map((e) => e.effectType));
  assert.ok(effects15.size >= 12);
  assert.equal(new Set(archives.map((e) => e.artTextureIndex)).size, 8);
});

test('作品集：容器查找、幂等解锁、彩蛋场景 1.6 倍强度与地域差异化特效', () => {
  assert.equal(getEntryByContainer('product_podium')?.id, 'project-01');
  assert.equal(getEntryByContainer('product_podium_glass')?.id, 'project-01');
  assert.equal(getEntryByContainer(['some_child_mesh', 'wardrobe'])?.id, 'honor-06');
  assert.equal(PORTFOLIO_ENTRIES.find((e) => e.id === 'honor-06')?.openContainerFirst, 'wardrobe');

  const st0 = createUnlockState();
  const target = PORTFOLIO_ENTRIES.find((e) => e.bonusScene === 'meteor');
  const r1 = unlockEntry(st0, target.id, 'meteor');
  assert.equal(r1.intensity, 1.6);
  assert.equal(r1.alreadyUnlocked, false);
  assert.equal(r1.nextState[target.id], true);
  assert.equal(st0[target.id], false, '不得修改传入 state');
  assert.equal(r1.effectType, target.effectType);

  const r2 = unlockEntry(r1.nextState, target.id, 'noon');
  assert.equal(r2.alreadyUnlocked, true);
  assert.equal(r2.intensity, 1.0);
  assert.equal(r2.nextState[target.id], true);

  const nodes = [
    'bed', 'desk', 'desk_chair', 'bookshelf_main', 'window_curtain', 'mezz_lowtable',
    'wind_chime', 'water_basin', 'rug_main', 'plant_01', 'fireplace', 'mirror_floor',
    'portal_frame', 'wardrobe',
  ];
  const regions = new Set(nodes.map((n) => regionEffectForNode(n).regionId));
  assert.ok(regions.size >= 12);
  for (const n of nodes) {
    const r = regionEffectForNode(n);
    assert.equal(HAS_LATIN.test(r.labelZh + r.descZh + r.effectNameZh), false);
    assert.ok(r.sfxTrigger in audioManifest.triggers);
  }
});

test('布局：空间常量与楼梯路点符合共享空间契约', () => {
  assert.equal(ROOM_BOUNDS.minX, -4.5);
  assert.equal(MEZZANINE.y, 2.55);
  assert.equal(STAIRS.count, 15);
  assert.equal(STAIRS_WAYPOINTS.length, 18);
  assert.ok(FURNITURE_AABBS.some((b) => b.id === 'bed'));
  assert.ok(WALK_STATIONS.filter((s) => s.layer === 'ground').length >= 29);
  assert.ok(WALK_STATIONS.filter((s) => s.layer === 'mezz').length === 4);
});

const sampleSegmentClear = (path) => {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(dist / 0.05));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      if (!isWalkable(x, z)) return false;
      for (const f of FURNITURE_AABBS) {
        if (!f.isObstacle) continue;
        if (x > f.minX - 0.05 && x < f.maxX + 0.05 && z > f.minZ - 0.05 && z < f.maxZ + 0.05) return false;
      }
    }
  }
  return true;
};

test('寻路：出生点可达全部地面与半层站点、无家具穿透、楼梯高度连续单调', () => {
  const spawn = { x: 0, z: 0.8 };
  for (const st of WALK_STATIONS) {
    const path = findPath(spawn, { x: st.x, z: st.z }, { endLayer: st.layer, doorsOpen: true });
    assert.ok(path.length > 0, `站点 ${st.id} 不可达`);
    assert.ok(sampleSegmentClear(path), `站点 ${st.id} 路径穿透家具`);
    if (st.layer === 'mezz') {
      const stairSamples = path.filter((p) => Math.abs(p.x - STAIRS.centerX) < 0.24 && p.z <= 1.86 && p.z >= -2.62);
      assert.ok(stairSamples.length >= 12, `去 ${st.id} 必须经过楼梯踏面路点`);
      for (let i = 1; i < stairSamples.length; i++) {
        assert.ok(stairSamples[i].y >= stairSamples[i - 1].y - 1e-6, `楼梯 y 非单调：${st.id}`);
      }
      const maxY = Math.max(...path.map((p) => p.y));
      assert.ok(Math.abs(maxY - 2.55) < 1e-6);
      assert.ok(stairSamples.some((p) => p.y > 0.05 && p.y < 2.5), '必须经过楼梯中段高度而非瞬移');
    }
  }
  assert.ok(groundHeightAt(0.025, -2.3, 2.5) > 2.5);
});

test('寻路：推拉门关闭阻断室内到露台，开启后全通，关门时露台内部仍可连通', () => {
  const spawn = { x: 0, z: 0.8 };
  const terraceStations = WALK_STATIONS.filter((s) => s.x > 4.6);
  assert.ok(terraceStations.length >= 8);
  for (const st of terraceStations) {
    const closed = findPath(spawn, { x: st.x, z: st.z }, { doorsOpen: false, endLayer: 'ground' });
    assert.equal(closed.length, 0, `关门时室内不应到达露台站点 ${st.id}`);
    const open = findPath(spawn, { x: st.x, z: st.z }, { doorsOpen: true, endLayer: 'ground' });
    assert.ok(open.length > 0, `开门后应到达露台站点 ${st.id}`);
    assert.ok(sampleSegmentClear(open));
  }
  for (const st of terraceStations) {
    const inside = findPath({ x: 6.8, z: 0.05 }, { x: st.x, z: st.z }, { doorsOpen: false, startZone: 'terrace' });
    assert.ok(inside.length > 0, `关门时露台内部仍应可达 ${st.id}`);
    assert.ok(inside.every((p) => p.x >= 4.5));
  }
});

test('寻路：确定性随机抽取 20 对站点互达且均不穿透家具', () => {
  const rng = createRng(2026);
  let checked = 0;
  for (let k = 0; k < 20; k++) {
    const a = WALK_STATIONS[Math.floor(rng() * WALK_STATIONS.length)];
    let b = WALK_STATIONS[Math.floor(rng() * WALK_STATIONS.length)];
    if (a.id === b.id) b = WALK_STATIONS[(WALK_STATIONS.indexOf(a) + 3) % WALK_STATIONS.length];
    const path = findPath({ x: a.x, z: a.z }, { x: b.x, z: b.z }, { startLayer: a.layer, endLayer: b.layer, doorsOpen: true });
    assert.ok(path.length > 0, `${a.id} -> ${b.id} 应有路径`);
    assert.ok(sampleSegmentClear(path), `${a.id} -> ${b.id} 穿透家具`);
    checked++;
  }
  assert.equal(checked, 20);
});

test('FACS：AU 映射不翻倍、AU43 取 max、瞳孔缩放静息为 1、19 键齐全且截断', () => {
  const r = adaptFacsToMorphTargets({ AU12: 0.6, AU43: 0.5, Blush: 2, PupilDilate: 0 }, 0.8, true);
  assert.equal(r.morph.eyeBlinkLeft, 0.8);
  assert.equal(r.morph.eyeBlinkRight, 0.8);
  assert.equal(r.morph.mouthSmileLeft, 0.6);
  assert.equal(r.morph.mouthSmileRight, 0.6);
  assert.equal(r.uniforms.uBlush, 1);
  assert.equal(r.uniforms.uPupilScale, 1);
  for (const name of MORPH_NAMES) {
    assert.equal(typeof r.morph[name], 'number');
    assert.ok(r.morph[name] >= 0 && r.morph[name] <= 1);
  }
  assert.equal(MORPH_NAMES.length, 19);

  const approx = adaptFacsToMorphTargets({ AU17: 0.8, AU24: 0.6, AU18: 0.5 }, 0, false);
  assert.ok(approx.morph.lipPress <= 1 && approx.morph.mouthPucker <= 1);

  assert.ok(Object.keys(FACS_PRESETS).length >= 15);
  for (const p of Object.values(FACS_PRESETS)) {
    assert.equal(HAS_LATIN.test(p.nameZh), false);
  }
});

test('FACS：解析眨眼曲线 0–60 秒采样峰值达到 1 且平均闭眼度低于 0.08', () => {
  let max = 0;
  let sum = 0;
  let n = 0;
  for (let t = 0; t <= 60; t += 0.01) {
    const v = blinkCurveAt(t, 3);
    assert.ok(v >= 0 && v <= 1);
    max = Math.max(max, v);
    sum += v;
    n++;
  }
  assert.ok(max >= 0.99, `眨眼峰值应接近 1，实际 ${max}`);
  assert.ok(sum / n < 0.08, `平均闭眼度应 <0.08，实际 ${sum / n}`);
});

test('FACS：applyFacsToMesh 先把同一下标别名归并到 Map 再写，不重复累加', () => {
  const mesh = {
    morphTargetDictionary: { mouthSmileLeft: 0, AU12_L: 0, smileL: 0, mouthSmileRight: 1 },
    morphTargetInfluences: [0.11, 0.22, 0.33],
  };
  applyFacsToMesh([mesh], { mouthSmileLeft: 0.5, AU12_L: 0.5, smileL: 0.4 }, undefined);
  assert.equal(mesh.morphTargetInfluences[0], 0.5, '同一 index 多个别名不能累加翻倍');
  assert.equal(mesh.morphTargetInfluences[1], 0.22, '未提及的形变保持原值');
  const uniformTarget = {};
  applyFacsToMesh([mesh], { Blush: 0.4, PupilDilate: 0.2 }, uniformTarget);
  assert.ok(Math.abs(uniformTarget.blush - 0.4) < 1e-9);
  assert.ok(Math.abs(uniformTarget.pupilScale - 1.07) < 1e-9);
});

test('桌宠：32 状态、剪辑映射全部属于 24 个 GLB 剪辑、独白与部位反馈纯中文', () => {
  assert.equal(PET_STATES.length, 32);
  assert.equal(Object.keys(PET_STATE_MAP).length, 32);
  assert.equal(GLB_CLIPS.length, 24);
  for (const s of PET_STATES) {
    const m = CLIP_FOR_STATE[s.id];
    assert.ok(VALID_CLIPS.has(m.clip), `${s.id} 非法剪辑 ${m.clip}`);
    assert.ok(VALID_CLIPS.has(s.fallback) && P0_CLIPS.has(s.fallback), `${s.id} fallback 须在 P0 池内`);
    assert.ok(Array.isArray(s.lock) && s.lock.length === 2);
    assert.ok(s.durationMin <= s.durationMax);
  }
  assert.equal(CLIP_FOR_STATE.Sit.subclip, 'Sit_Idle');

  assert.ok(PET_MONOLOGUES_ZH.length >= 72);
  for (const line of PET_MONOLOGUES_ZH) assert.equal(HAS_LATIN.test(line), false, line);

  for (const part of ['head', 'skirt', 'hand', 'body', 'blank']) {
    const fb = PART_FEEDBACK[part];
    assert.ok(fb, `缺少部位 ${part}`);
    assert.ok(fb.textsZh.length >= 3);
    assert.equal(HAS_LATIN.test(fb.labelZh), false);
    for (const t of fb.textsZh) assert.equal(HAS_LATIN.test(t), false, t);
    assert.ok(VALID_CLIPS.has(fb.clip));
  }
});

test('桌宠：createRng 确定性、12 场景各仿真 10 分钟参数稳定且自主到访状态 ≥24', () => {
  const r1 = createRng(42);
  const r2 = createRng(42);
  for (let i = 0; i < 200; i++) assert.equal(r1(), r2());
  assert.notEqual(createRng(43)(), createRng(42)());

  const allVisited = new Set();
  const validIds = new Set(PET_STATES.map((s) => s.id));
  for (const scene of SCENE_ORDER) {
    let st = createPetState(1000 + SCENE_ORDER.indexOf(scene));
    const rng = createRng(2000 + SCENE_ORDER.indexOf(scene));
    for (let step = 0; step < 1200; step++) {
      const res = tickPet(st, 0.5, { scene, nowMs: step * 500, rng });
      st = res.state;
      assert.ok(validIds.has(st.stateId));
      assert.ok(res.action && VALID_CLIPS.has(res.action.clip), `动作剪辑必须合法：${res.action?.clip}`);
      assert.equal(HAS_LATIN.test(JSON.stringify(res.action.facs) ? st.monologue : ''), false);
      for (const key of ['mood', 'energy', 'thirst', 'focus', 'curiosity', 'affinity']) {
        assert.ok(Number.isFinite(st[key]) && st[key] >= 0 && st[key] <= 100, `${scene} 参数越界 ${key}=${st[key]}`);
      }
      if (res.action.soundEvent !== null) assert.ok(res.action.soundEvent in audioManifest.triggers);
      allVisited.add(st.stateId);
    }
  }
  assert.ok(allVisited.size >= 24, `10 分钟×12 场景到访状态应 ≥24，实际 ${allVisited.size}`);
});

test('桌宠：部位差异化反馈（摸头、戳脸、裙摆后撤、空白点地）与优先级抢占 epoch', () => {
  let st = createPetState(7);
  const rng = createRng(77);
  const head = triggerPetEvent(st, { type: 'tap', part: 'head' }, 10000, rng);
  assert.equal(head.changed, true);
  assert.equal(head.state.stateId, 'HeadPatReact');
  assert.ok(head.action.facs.Blush > 0.4);
  assert.equal(HAS_LATIN.test(head.state.monologue), false);

  st = triggerPetEvent(st, { type: 'tap', part: 'face', priority: 65 }, 12000, rng).state;
  assert.equal(st.stateId, 'ClickReact');

  const skirt = triggerPetEvent(st, { type: 'tap', part: 'skirt', priority: 70, point: [0, 0, 0] }, 15000, rng);
  assert.equal(skirt.action.clip, 'React_Tsundere');
  assert.equal(skirt.state.facsCode, 'TSUNDERE');

  const blank = triggerPetEvent(createPetState(9), { type: 'tap', part: 'blank', point: [-1.2, 0, 2.0], priority: 60 }, 20000, rng);
  assert.equal(blank.state.stateId, 'WalkToTarget');
  assert.ok(blank.action.moveTarget && Math.abs(blank.action.moveTarget.x + 1.2) < 1e-6);

  // 优先级 70 天气事件打断低优先级自主待机并递增 epoch。
  let idle = createPetState(11);
  idle = { ...idle, stateId: 'IdleBreath', priority: 20, lock: [0, 0] };
  const epochBefore = idle.epoch;
  const weather = triggerPetEvent(idle, { type: 'weather', scene: 'rain', priority: 70 }, 30000, createRng(5));
  assert.equal(weather.changed, true);
  assert.ok(weather.state.epoch > epochBefore);
  assert.equal(weather.state.scene, 'rain');
});

test('桌宠消息协议：21200/21300/21301/21302/21400 正常与未知目标平滑兜底', () => {
  const st = createPetState(21);
  const bad = handlePetMessage(st, { msg: 21200, data: { targetType: 'state', id: 'NotExistState' } }, { nowMs: 100 });
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'unknown_target');
  assert.equal(bad.state.stateId, 'IdleBreath');

  const ok = handlePetMessage(st, { msg: 21200, data: { targetType: 'state', id: 'StargazeWish' } }, { nowMs: 200 });
  assert.equal(ok.ok, true);
  assert.equal(ok.state.stateId, 'StargazeWish');

  const e1 = handlePetMessage(ok.state, { msg: 21300, data: { facsCode: 'SHY_SMILE' } }, { nowMs: 300 });
  assert.equal(e1.ok, true);
  assert.equal(e1.state.facsOverride, 'SHY_SMILE');
  const e2 = handlePetMessage(e1.state, { msg: 21301, data: {} }, { nowMs: 400 });
  assert.equal(e2.ok, true);
  assert.notEqual(e2.state.facsOverride, 'SHY_SMILE');
  const e3 = handlePetMessage(e2.state, { msg: 21302, data: {} }, { nowMs: 500 });
  assert.equal(e3.state.facsOverride, null);

  const sc = handlePetMessage(st, { msg: 21400, data: { scene: 'meteor' } }, { nowMs: 600 });
  assert.equal(sc.ok, true);
  assert.equal(sc.state.scene, 'meteor');

  const bubble = handlePetMessage(st, { msg: 21100, data: { text: '今晚的星星很好看' } }, { nowMs: 700 });
  assert.equal(bubble.ok, true);
  assert.equal(bubble.state.monologue, '今晚的星星很好看');
});

// ---------------------------------------------------------------------------
// Web Audio 运行时（轻量 mock）
// ---------------------------------------------------------------------------

class MockParam {
  constructor(v = 1) {
    this.value = v;
    this.ramps = [];
  }
  setValueAtTime(v) {
    this.value = v;
  }
  linearRampToValueAtTime(v, t) {
    this.value = v;
    this.ramps.push([v, t]);
  }
  setTargetAtTime(v) {
    this.value = v;
  }
}

class MockGain {
  constructor() {
    this.gain = new MockParam(1);
    this.connectedTo = [];
  }
  connect(n) {
    this.connectedTo.push(n);
    return n;
  }
  disconnect() {}
}

class MockSource {
  constructor(ctx) {
    this.ctx = ctx;
    this.buffer = null;
    this.loop = false;
    this.playbackRate = new MockParam(1);
    this.onended = null;
    this.startedCount = 0;
    this.stopTimes = [];
  }
  connect() {}
  disconnect() {}
  start() {
    this.startedCount += 1;
  }
  stop(t) {
    this.stopTimes.push(t);
  }
}

class MockAudioContext {
  static instances = [];
  static allSources = [];
  constructor() {
    this.currentTime = 0;
    this.state = 'suspended';
    this.destination = { kind: 'destination' };
    this.sources = [];
    this.gains = [];
    MockAudioContext.instances.push(this);
  }
  createGain() {
    const g = new MockGain();
    this.gains.push(g);
    return g;
  }
  createBufferSource() {
    const s = new MockSource(this);
    this.sources.push(s);
    MockAudioContext.allSources.push(s);
    return s;
  }
  decodeAudioData(_bytes, success) {
    const buf = { duration: 1, sampleRate: 44100 };
    if (typeof success === 'function') queueMicrotask(() => success(buf));
    return Promise.resolve(buf);
  }
  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
  suspend() {
    this.state = 'suspended';
    return Promise.resolve();
  }
  close() {
    this.state = 'closed';
    return Promise.resolve();
  }
}

test('音频运行时：子路径 URL 拼接、手势解锁、场景淡入淡出、静音与限流、销毁安全', async () => {
  const origWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const origFetch = globalThis.fetch;
  const origLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map();
  const fetchedUrls = [];

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: { AudioContext: MockAudioContext },
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    },
  });
  globalThis.fetch = async (url) => {
    fetchedUrls.push(String(url));
    if (String(url).endsWith('audio-manifest.json')) {
      return { ok: true, json: async () => audioManifest };
    }
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(32) };
  };

  try {
    const engine = createAudioEngine({ baseUrl: '/yanxu-portfolio/' });
    assert.equal(engine.isMuted(), false);

    // 解锁前调用安全且无声。
    engine.playTrigger('page-turn');
    engine.setScene('rain');
    assert.equal(MockAudioContext.allSources.length, 0);

    assert.equal(await engine.ready(), true);
    assert.ok(fetchedUrls.includes('/yanxu-portfolio/world/audio/audio-manifest.json'));

    await engine.unlock();
    assert.ok(MockAudioContext.instances.length === 1);
    const ctx = MockAudioContext.instances[0];

    // 解锁后自动为此前设定的 rain 场景播放循环环境声。
    await new Promise((r) => setTimeout(r, 20));
    const ambRain = ctx.sources.filter((s) => s.loop);
    assert.ok(ambRain.length >= 1, '解锁后应有循环环境声源');
    assert.ok(
      fetchedUrls.includes('/yanxu-portfolio/world/audio/amb-rain.ogg'),
      '音频文件 URL 必须拼子路径 /yanxu-portfolio/world/audio/',
    );
    assert.equal(fetchedUrls.some((u) => u === '/world/audio/amb-rain.ogg'), false);

    // 切场景创建新的 loop=true 环境源。
    engine.setScene('night');
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(ctx.sources.filter((s) => s.loop).length >= 2, '切换场景应创建新环境声源');
    assert.ok(fetchedUrls.includes('/yanxu-portfolio/world/audio/amb-night.ogg'));

    // 已解码音效同步起声（独立 GainNode + playbackRate 限幅）。
    const beforeOne = ctx.sources.length;
    engine.playTrigger('page-turn', { volume: 0.6, rate: 2.0 });
    assert.equal(ctx.sources.length, beforeOne + 1);
    assert.equal(ctx.sources[ctx.sources.length - 1].playbackRate.value, 1.4);

    // 同一 trigger 70ms 冷却 + 全局最多 8 个并发 voice：第 20 次快速播放被限流。
    const beforeBurst = ctx.sources.length;
    for (let i = 0; i < 20; i++) engine.playTrigger('particle-bloom');
    assert.ok(ctx.sources.length - beforeBurst <= 2, '同 trigger 连点应被冷却与 maxVoices 限流');

    const beforeGlobal = ctx.sources.length;
    const keys = Object.keys(audioManifest.triggers).filter((k) => k !== 'particle-bloom' && k !== 'page-turn');
    for (let i = 0; i < 40; i++) engine.playTrigger(keys[i % keys.length]);
    assert.ok(ctx.sources.length - beforeGlobal <= 8, '全局并发音效不得超过 8 个');

    // 静音后不创建任何新源，并持久化 localStorage。
    engine.setMuted(true);
    assert.equal(engine.isMuted(), true);
    assert.equal(store.get('prism:world:muted'), '1');
    const beforeMuted = ctx.sources.length;
    engine.playTrigger('star-core');
    engine.setScene('meteor');
    assert.equal(ctx.sources.length, beforeMuted);
    assert.equal(engine.toggleMuted(), false);

    // 销毁后再调用任意接口均安全无异常。
    engine.dispose();
    assert.equal(engine.isMuted(), false);
    engine.playTrigger('page-turn');
    engine.setScene('noon');
    engine.setMuted(true);
    engine.setVolume(0.5);
    engine.suspend();
    engine.resume();
    await engine.unlock();
    await engine.dispose();
  } finally {
    globalThis.fetch = origFetch;
    if (origWindow) Object.defineProperty(globalThis, 'window', origWindow);
    else delete globalThis.window;
    if (origLocalStorage) Object.defineProperty(globalThis, 'localStorage', origLocalStorage);
    else delete globalThis.localStorage;
  }
});
