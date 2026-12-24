/**
 * 3D 世界（拾光棱室）资产与契约校验器（纯 Node.js 实现，兼容 Node 18/20/22/24，不导入 .ts 模块）。
 * 不修改 validate-content.mjs 的任何既有断言；本脚本只追加 3D 世界资产与约束守卫。
 */
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const errors = [];
let assertions = 0;
const check = (ok, msg) => {
  assertions += 1;
  if (!ok) errors.push(msg);
};
const pub = (rel) => path.join(PUBLIC, rel);
const srcText = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const NO_LATIN = /^[^A-Za-z]*$/;
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

function checkZh(value, label) {
  check(typeof value === 'string' && value.trim().length > 0, `${label}: must be non-empty string`);
  if (typeof value === 'string') check(NO_LATIN.test(value), `${label}: contains Latin letters (${value.slice(0, 40)})`);
}

function readGlbJson(file) {
  const buf = readFileSync(file);
  check(buf.readUInt32LE(0) === 0x46546c67, `${path.basename(file)}: invalid GLB magic`);
  const jsonLen = buf.readUInt32LE(12);
  check(buf.readUInt32LE(16) === 0x4e4f534a, `${path.basename(file)}: first chunk not JSON`);
  return JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
}

/* 1. Domain source presence & key contract strings (static text guards, CI-safe) */
const scenesTs = srcText('src/world/domain/scenes.ts');
const expectedSceneIds = ['dawn', 'noon', 'night', 'rain', 'spring', 'summer', 'autumn', 'winter', 'snow', 'polar-day', 'polar-night', 'meteor'];
expectedSceneIds.forEach((id) => check(scenesTs.includes(`'${id}'`), `scenes.ts missing scene id ${id}`));
['清晨', '正午', '夜晚', '暴雨', '春天', '夏天', '秋天', '冬天', '雪天', '极昼', '极夜', '流星雨'].forEach((zh) => {
  check(scenesTs.includes(zh), `scenes.ts missing Chinese scene name ${zh}`);
});

const portfolioTs = srcText('src/world/domain/portfolio-map.ts');
const containerMatches = [...portfolioTs.matchAll(/containerNode:\s*['"]([a-zA-Z0-9_]+)['"]/g)].map((m) => m[1]);
const containerSet = [...new Set(containerMatches)];
check(containerSet.length >= 12, `portfolio-map.ts should declare at least 12 distinct containerNode values, got ${containerSet.length}`);

const petTs = srcText('src/world/domain/pet-fsm.ts');
check(petTs.includes('createPetState') && petTs.includes('tickPet'), 'pet-fsm.ts missing core functions');
const unitTest = srcText('tests/unit/world-domain.test.mjs');
check(unitTest.includes('node:test'), 'world-domain.test.mjs must use node:test');

/* 2. Room GLB and manifest */
const modelsDir = pub('world/models');
const roomGlbPath = path.join(modelsDir, 'room.glb');
const heroGlbPath = path.join(modelsDir, 'heroine.glb');
check(existsSync(roomGlbPath), 'room.glb missing');
if (existsSync(roomGlbPath)) {
  const size = statSync(roomGlbPath).size;
  check(size > 500_000 && size <= 6.2 * 1024 * 1024, `room.glb size ${kb(size)} outside 0.5–6.2 MiB budget`);
  const gltf = readGlbJson(roomGlbPath);
  const names = new Set((gltf.nodes || []).map((n) => n.name).filter(Boolean));
  const mustNodes = [
    'bed', 'wardrobe', 'wardrobe_door_1', 'wardrobe_door_2', 'wardrobe_door_3', 'wardrobe_door_4',
    'desk', 'desk_lamp', 'product_podium', 'fireplace', 'bookshelf_main', 'portal_frame',
    'frame_slot_01', 'frame_slot_02', 'frame_slot_03', 'frame_slot_04', 'art_01', 'art_02', 'art_03', 'art_04',
    'brand_pedestal', 'mirror_floor', 'door_main', 'door_main_leaf', 'door_terrace', 'door_terrace_leaf_1', 'door_terrace_leaf_2',
    'arch_study', 'arch_garden', 'arch_workshop', 'mezz_slab', 'stair_zone', 'water_basin', 'water_surface', 'wind_chime',
    'terrace_table', 'tea_set', 'window_curtain_wall', 'mezz_cushion', 'mezz_lowtable', 'mezz_bookshelf',
  ];
  mustNodes.forEach((n) => check(names.has(n), `room.glb missing interactive node ${n}`));
  const runtimeBuiltContainers = new Set(['frame_slot_05', 'frame_slot_06', 'frame_slot_07', 'frame_slot_08']);
  const engineSrcForContainers = srcText('src/world/engine.ts');
  containerSet.forEach((cn) => {
    const found = names.has(cn) || [...names].some((n) => n.startsWith(cn) || (cn.startsWith(n) && n.length >= 4));
    if (runtimeBuiltContainers.has(cn)) {
      check(engineSrcForContainers.includes('buildExtraArchiveFrames') && engineSrcForContainers.includes('slotNum = idx + 5'), `runtime container ${cn} must be constructed by engine.ts buildExtraArchiveFrames`);
    } else {
      check(found, `portfolio container "${cn}" not found in room.glb nodes`);
    }
  });
  const roomManifestPath = path.join(modelsDir, 'room-manifest.json');
  check(existsSync(roomManifestPath), 'room-manifest.json missing');
  if (existsSync(roomManifestPath)) {
    const rm = JSON.parse(readFileSync(roomManifestPath, 'utf8'));
    check(rm.roomGlbBytes === size, 'room-manifest roomGlbBytes mismatch');
    check(Array.isArray(rm.defaultHiddenNodes) && rm.defaultHiddenNodes.includes('art_01'), 'room-manifest defaultHiddenNodes should hide art_01');
  }
}

/* 3. Heroine GLB and manifest */
check(existsSync(heroGlbPath), 'heroine.glb missing');
if (existsSync(heroGlbPath)) {
  const size = statSync(heroGlbPath).size;
  check(size > 500_000 && size <= 6.0 * 1024 * 1024, `heroine.glb size ${kb(size)} outside 0.5–6.0 MiB budget`);
  const gltf = readGlbJson(heroGlbPath);
  const names = new Set((gltf.nodes || []).map((n) => n.name).filter(Boolean));
  ['hips', 'head', 'spine_upper', 'neck', 'hand_L', 'hand_R', 'foot_L', 'foot_R', 'thigh_L', 'thigh_R', 'forearm_L', 'forearm_R'].forEach((b) => {
    check(names.has(b), `heroine.glb missing bone ${b}`);
  });
  const p0 = [
    'Idle_Breath', 'Idle_LookAround', 'Idle_Stretch', 'Idle_Yawn', 'Idle_Daydream', 'Act_Drink', 'Sit_Base',
    'Read_Book', 'Write_Note', 'Sleep_Bed', 'React_Touch', 'Walk_Locomotion', 'Reach_Use', 'Window_Gaze',
  ];
  const all24 = [
    ...p0,
    'Idle_Tiptoe', 'Eat_Snack', 'Arrange_Books', 'Sleep_Turn', 'React_HeadPat', 'React_Tsundere',
    'Warm_Hands', 'Fan_Self', 'Piano_Air', 'Wish_Gesture',
  ];
  const animNames = (gltf.animations || []).map((a) => a.name);
  all24.forEach((c) => check(animNames.includes(c), `heroine.glb missing animation clip ${c}`));
  check(new Set(animNames).size === animNames.length, `heroine.glb animation names must be unique (${animNames.length} clips, ${new Set(animNames).size} unique)`);
  const morphNames = new Set();
  (gltf.meshes || []).forEach((m) => (m.extras?.targetNames || []).forEach((n) => morphNames.add(n)));
  ['browInnerUp', 'mouthSmileLeft', 'mouthSmileRight', 'eyeBlinkLeft', 'eyeBlinkRight', 'jawOpen', 'mouthPucker'].forEach((mn) => {
    check(morphNames.has(mn), `heroine.glb missing FACS morph target ${mn} in targetNames`);
  });
  ['prop_cup', 'prop_book', 'prop_pen'].forEach((p) => check(names.has(p), `heroine.glb missing prop node ${p}`));
  check(existsSync(path.join(modelsDir, 'heroine-manifest.json')), 'heroine-manifest.json missing');
}

/* 4. Audio manifest and files */
const audioDir = pub('world/audio');
const audioManifestPath = path.join(audioDir, 'audio-manifest.json');
check(existsSync(audioManifestPath), 'audio-manifest.json missing');
if (existsSync(audioManifestPath)) {
  const am = JSON.parse(readFileSync(audioManifestPath, 'utf8'));
  const amb = Object.entries(am.ambient || {});
  const sfx = Object.entries(am.sfx || {});
  check(amb.length === 12, `expected 12 ambient loops, got ${amb.length}`);
  check(amb.length + sfx.length >= 34, `expected at least 34 audio files total, got ${amb.length + sfx.length}`);
  [...amb, ...sfx].forEach(([id, item]) => {
    check(existsSync(path.join(audioDir, item.file)), `missing audio file ${item.file} for ${id}`);
    checkZh(item.zhLabel, `audio ${id} zhLabel`);
  });
  check(Object.keys(am.sceneAmbient || {}).length === 12, 'sceneAmbient must cover 12 scenes');
}

/* 5. Art textures & ledger */
const artDir = pub('world/textures/art');
for (let i = 1; i <= 8; i += 1) {
  const fn = `art-0${i}.jpg`;
  const p = path.join(artDir, fn);
  check(existsSync(p), `missing art ${fn}`);
  if (existsSync(p)) check(statSync(p).size > 10_000 && statSync(p).size <= 200 * 1024, `${fn} size outside 10–200 KB (${kb(statSync(p).size)})`);
}
const ledgerPath = path.join(artDir, 'art-ledger.json');
check(existsSync(ledgerPath), 'art-ledger.json missing');
if (existsSync(ledgerPath)) {
  const raw = JSON.parse(readFileSync(ledgerPath, 'utf8'));
  const items = Array.isArray(raw) ? raw : (raw.items || []);
  check(items.length === 8, `art-ledger should list 8 canonical artworks, got ${items.length}`);
  items.forEach((it) => {
    const f = path.join(artDir, it.file);
    if (it.sha256 && existsSync(f)) {
      check(createHash('sha256').update(readFileSync(f)).digest('hex') === it.sha256, `art SHA mismatch for ${it.file}`);
    }
    if (it.titleZh) checkZh(it.titleZh, `art ledger ${it.file} titleZh`);
  });
}

/* 6. Route shell checks */
const worldAstro = srcText('src/views/WorldView.astro');
check(worldAstro.includes('WorldLayout') && !worldAstro.includes('<astro-island'), 'WorldView must use WorldLayout without astro-islands');
check(srcText('src/pages/index.astro').includes('WorldView'), 'src/pages/index.astro must render WorldView');
check(srcText('src/pages/zh/index.astro').includes('WorldView'), 'src/pages/zh/index.astro must render WorldView');
check(existsSync(path.join(ROOT, 'src/pages/classic/index.astro')), 'missing src/pages/classic/index.astro');
check(existsSync(path.join(ROOT, 'src/pages/zh/classic/index.astro')), 'missing src/pages/zh/classic/index.astro');
const listDirs = existsSync(pub('world')) ? readdirSync(pub('world')) : [];
check(listDirs.includes('models') && listDirs.includes('audio') && listDirs.includes('textures'), 'public/world must contain models, audio, textures');

/* 7. Heroine rig, morphs, clip durations, compression, sockets & runtime wiring guards (additive) */
const EXPECTED_MORPHS = [
  'browInnerUp', 'browOuterUp', 'browDown', 'eyeWide', 'cheekSquint', 'eyeSquint',
  'eyeBlinkLeft', 'eyeBlinkRight', 'mouthSmileLeft', 'mouthSmileRight', 'mouthDimple',
  'mouthFrown', 'mouthPucker', 'lipPress', 'lipsPart', 'jawOpen', 'chinRaise', 'noseSneer', 'mouthStretch',
];
// Exact 19 FACS morph set emitted by hr_face.py
const hmPath = path.join(modelsDir, 'heroine-manifest.json');
if (existsSync(heroGlbPath) && existsSync(hmPath)) {
  const hm = JSON.parse(readFileSync(hmPath, 'utf8'));
  const gltf = readGlbJson(heroGlbPath);
  const nodeByName = new Map((gltf.nodes || []).map((n, i) => [n.name, { ...n, index: i }]));
  const parentOf = new Map();
  (gltf.nodes || []).forEach((n) => (n.children || []).forEach((c) => parentOf.set(gltf.nodes[c].name, n.name)));
  const names = new Set(nodeByName.keys());

  check(hm.version === 'hr-heroine-v1', 'heroine-manifest version should be hr-heroine-v1');
  check(Array.isArray(hm.morphNames) && hm.morphNames.length === 19, `heroine-manifest morphNames should have 19 entries, got ${hm.morphNames?.length}`);
  check(new Set(hm.morphNames || []).size === 19, 'heroine-manifest morphNames must be unique');
  check(Array.isArray(hm.rigBones) && hm.rigBones.length === 41, `heroine-manifest rigBones should list 41 bones, got ${hm.rigBones?.length}`);
  (hm.rigBones || []).forEach((b) => check(names.has(b), `heroine.glb missing rig bone from manifest: ${b}`));

  const morphMeshes = (gltf.meshes || []).filter((m) => (m.primitives || []).some((p) => Array.isArray(p.targets) && p.targets.length > 0));
  check(morphMeshes.length === 1, `expected 1 glTF mesh carrying morph primitives (5 material primitives), got ${morphMeshes.length}`);
  const morphPrimCount = morphMeshes.reduce((sum, m) => sum + m.primitives.filter((p) => Array.isArray(p.targets) && p.targets.length === 19).length, 0);
  check(morphPrimCount === 5, `expected 5 primitives with 19 morph targets each, got ${morphPrimCount}`);
  (hm.morphNames || []).forEach((mn) => {
    check(morphMeshes.every((m) => (m.extras?.targetNames || []).includes(mn)), `glTF morph mesh targetNames missing ${mn}`);
  });
  check(EXPECTED_MORPHS.length === 19 && EXPECTED_MORPHS.every((mn) => (hm.morphNames || []).includes(mn)), 'manifest morphNames must equal the exact 19 FACS target set');

  check(names.has('handSocketR') && parentOf.get('handSocketR') === 'hand_R', 'handSocketR must be a child of hand_R');
  check(names.has('handSocketL') && parentOf.get('handSocketL') === 'hand_L', 'handSocketL must be a child of hand_L');
  check(names.has('mouthSocket') && parentOf.get('mouthSocket') === 'head', 'mouthSocket must be a child of head');
  ['prop_cup', 'prop_book', 'prop_book_body', 'prop_book_page', 'prop_book_page_leaf', 'prop_pen', 'prop_snack', 'prop_blanket'].forEach((p) => {
    check(names.has(p), `heroine.glb missing prop/hierarchy node ${p}`);
  });

  check(Array.isArray(gltf.extensionsRequired) && gltf.extensionsRequired.includes('EXT_meshopt_compression'), 'heroine.glb must require EXT_meshopt_compression');
  check(Array.isArray(gltf.extensionsRequired) && gltf.extensionsRequired.includes('EXT_texture_webp'), 'heroine.glb must require EXT_texture_webp');
  check(Array.isArray(gltf.extensionsRequired) && gltf.extensionsRequired.includes('KHR_mesh_quantization'), 'heroine.glb must require KHR_mesh_quantization');

  const animByName = new Map((gltf.animations || []).map((a) => [a.name, a]));
  check((gltf.animations || []).length === 24, `heroine.glb must contain exactly 24 animations, got ${(gltf.animations || []).length}`);
  const all24Names = Object.keys(hm.clips || {});
  check(all24Names.length === 24, `heroine-manifest clips must have 24 entries, got ${all24Names.length}`);
  for (const [clipName, meta] of Object.entries(hm.clips || {})) {
    const anim = animByName.get(clipName);
    check(Boolean(anim), `manifest clip ${clipName} missing in GLB`);
    check(meta.loop === 'once' || meta.loop === 'repeat', `clip ${clipName} loop must be once|repeat`);
    if (anim) {
      const maxInput = Math.max(...anim.samplers.map((s) => (gltf.accessors[s.input]?.max || [0])[0]));
      check(Math.abs(maxInput - meta.duration) <= 0.02, `clip ${clipName} GLB max time ${maxInput} != manifest duration ${meta.duration}`);
    }
  }
  const expectedDurations = { Sit_Base: 6, Sleep_Bed: 12, Read_Book: 8, Write_Note: 8, Act_Drink: 4, Walk_Locomotion: 1.1, Wish_Gesture: 6 };
  for (const [clipName, dur] of Object.entries(expectedDurations)) {
    check(Math.abs((hm.clips?.[clipName]?.duration ?? -1) - dur) < 1e-3, `clip ${clipName} duration must be ${dur}s`);
  }
  const expectedSubclips = { Sit_Down: [0, 1.2], Sit_Idle: [1.2, 4.8], Stand_Up: [4.8, 6], Sleep_Enter: [0, 2.5], Sleep_Loop: [2.5, 12] };
  for (const [sub, range] of Object.entries(expectedSubclips)) {
    const got = hm.subclips?.[sub];
    check(Array.isArray(got) && got.length === 2 && Math.abs(got[0] - range[0]) < 1e-6 && Math.abs(got[1] - range[1]) < 1e-6, `subclip ${sub} must be [${range.join(', ')}]`);
  }
  check(typeof hm.walkSpeed === 'number' && hm.walkSpeed > 0.4 && hm.walkSpeed < 0.8, 'manifest walkSpeed must be a plausible m/s value');
  check(Array.isArray(hm.footstepPhase) && hm.footstepPhase.length === 2 && hm.footstepPhase[0] >= 0 && hm.footstepPhase[1] <= 1, 'manifest footstepPhase must be two normalized phases');
  for (const key of ['cup', 'pen', 'snack']) {
    const p = hm.props?.[key];
    check(Boolean(p && Array.isArray(p.gripOffset) && p.gripOffset.length === 3 && p.gripOffset.every((v) => Number.isFinite(v) && Math.abs(v) < 0.35)), `manifest props.${key}.gripOffset invalid`);
    check(Boolean(p && Array.isArray(p.gripEulerDeg) && p.gripEulerDeg.length === 3 && p.gripEulerDeg.every((v) => Number.isFinite(v) && Math.abs(v) <= 360)), `manifest props.${key}.gripEulerDeg invalid`);
  }
  check(hm.offlineAudit?.rigBoneCount === 41 && hm.offlineAudit?.clipsCount === 24, 'offlineAudit must confirm 41 bones and 24 clips');
  check(hm.threeRuntimeVerification?.animationsLoaded === 24 && hm.threeRuntimeVerification?.nanBones === 0, 'threeRuntimeVerification must confirm 24 animations with 0 NaN bones');
  check(hm.threeRuntimeVerification?.morphMeshesWithSmile === 5, 'threeRuntimeVerification must confirm 5 Three morph meshes');
}

const charTs = srcText('src/world/character.ts');
for (const token of ['MeshoptDecoder', 'setMeshoptDecoder', 'morphMeshes', "'Mat_FaceSkin'", '0.5667', 'prism-face-blush-v2-uvfix', 'enforceRomGuard', 'setPaperSurfaceY', 'starCoreBone']) {
  check(charTs.includes(token), `character.ts missing runtime guard/marker: ${token}`);
}
check(!charTs.includes('0.438'), 'character.ts must not retain the old wrong blush UV coordinate 0.438');
const engineTs = srcText('src/world/engine.ts');
for (const token of ['camera.quaternion.copy(this.cameraBaseQuat)', 'cameraBaseQuat', 'overlay', 'overlayClip', 'setPaperSurfaceY', 'alignAndPinToSeat']) {
  check(engineTs.includes(token), `engine.ts missing camera-lock/runtime wiring marker: ${token}`);
}
check(srcText('src/layouts/WorldLayout.astro').includes('hreflang="en"') && srcText('src/layouts/WorldLayout.astro').includes('/classic/'), 'WorldLayout must link English alternate to /classic/');
check(!srcText('src/views/WorldView.astro').includes("withBase('/work/')"), 'WorldView navigation must point to localized /zh/ routes, not English /work/');
check(existsSync(pub('robots.txt')) && !existsSync(path.join(ROOT, 'src/pages/robots.txt.ts')), 'robots.txt must remain a static public file (required by content.test.mjs)');

/* 8. Additive guards from multi-inspector review (8 sealed frame pairs, real pen cone tip, keyboard a11y, atrium FX) */
if (existsSync(hmPath)) {
  const hm2 = JSON.parse(readFileSync(hmPath, 'utf8'));
  const penTip = hm2.props?.pen?.tipOffset;
  check(Array.isArray(penTip) && penTip.length === 3 && penTip[1] < -0.05 && penTip[1] > -0.09, `manifest props.pen.tipOffset must point to real cone tip below origin (~-0.0705), got ${JSON.stringify(penTip)}`);
}
check(charTs.includes('tipOffset') && charTs.includes('tipOffWorld'), 'character.ts must compute and lock the real pen cone tip via manifest tipOffset');
check(engineTs.includes('HTMLButtonElement') && engineTs.includes('closest(\'button, a, select'), 'engine.ts keydown must ignore native buttons/links so Space/Enter activate controls once');
check(engineTs.includes('buildExtraArchiveFrames'), 'engine.ts must build the extra 4 archive frames (frame_slot_05..08 with art_05..08)');
check(engineTs.includes('CelestialAtriumFx'), 'engine.ts must integrate CelestialAtriumFx for in-view meteor/aurora/rain atrium FX');
check(existsSync(path.join(ROOT, 'src/world/celestial.ts')), 'src/world/celestial.ts module must exist');
check(engineTs.includes('gallery_wall_board_05_08') && engineTs.includes("art.name = 'art_0' + slotNum"), 'buildExtraArchiveFrames must create gallery board and independent art_05..08 meshes');
for (let i = 5; i <= 8; i += 1) {
  check(portfolioTs.includes(`containerNode: 'frame_slot_0${i}'`), `portfolio-map.ts archive item ${i} must bind frame_slot_0${i}`);
}

if (errors.length) {
  console.error(`World validation failed (${errors.length} of ${assertions} assertions):`);
  errors.slice(0, 80).forEach((e) => console.error(` - ${e}`));
  process.exit(1);
}
console.log(`World validation OK: ${assertions} assertions passed (pure JS, Node-22 CI safe).`);
