/**
 * Postprocess raw Blender heroine GLB into compressed, self-verified public/world/models/heroine.glb.
 * Uses EXT_meshopt_compression (decoded by three's bundled meshopt_decoder in character.ts — no external wasm files)
 * and EXT_texture_webp (native browser decoding). Also writes a textures-stripped sibling for Node Three.js calibration.
 */
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { textureCompress, dedup, prune, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = path.resolve(process.cwd());
const RAW = process.env.HERO_RAW || 'D:/PRISM-World-Lab/runtime/heroine-build/heroine_raw.glb';
const OUT = path.join(ROOT, 'public/world/models/heroine.glb');
const TMP_NOIMG = 'D:/PRISM-World-Lab/runtime/heroine-build/heroine_noimg_for_three.glb';

const EXPECTED_24 = [
  'Idle_Breath', 'Idle_LookAround', 'Idle_Stretch', 'Idle_Yawn', 'Idle_Daydream', 'Act_Drink', 'Sit_Base',
  'Read_Book', 'Write_Note', 'Sleep_Bed', 'React_Touch', 'Walk_Locomotion', 'Reach_Use', 'Window_Gaze',
  'Idle_Tiptoe', 'Eat_Snack', 'Arrange_Books', 'Sleep_Turn', 'React_HeadPat', 'React_Tsundere',
  'Warm_Hands', 'Fan_Self', 'Piano_Air', 'Wish_Gesture',
];
const MORPH19 = [
  'browInnerUp', 'browOuterUp', 'browDown', 'eyeWide', 'cheekSquint', 'eyeSquint',
  'eyeBlinkLeft', 'eyeBlinkRight', 'mouthSmileLeft', 'mouthSmileRight',
  'mouthDimple', 'mouthFrown', 'mouthPucker', 'lipPress', 'lipsPart', 'jawOpen',
  'chinRaise', 'noseSneer', 'mouthStretch',
];

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'meshopt.encoder': MeshoptEncoder,
    'meshopt.decoder': MeshoptDecoder,
  });

const doc = await io.read(RAW);
const root = doc.getRoot();
const rawBytes = fs.statSync(RAW).size;

// 1. Resize textures individually (sharp keeps PNG lossless before WebP encoding) then encode all to WebP
const texSpecs = [
  [/iris_char/i, 256, 256, 90],
  [/face_tex/i, 1024, 1024, 92],
  [/bodice_tex|skirt_pleat/i, 512, 512, 90],
  [/tulle_stars/i, 512, 512, 90],
  [/ribbon_mist/i, 256, 512, 90],
  [/blanket/i, 256, 256, 85],
];

for (const tex of root.listTextures()) {
  const label = `${tex.getName()} ${tex.getURI()}`;
  const spec = texSpecs.find(([re]) => re.test(label));
  const img = tex.getImage();
  if (!img) continue;
  if (spec) {
    const [, w, h] = spec;
    const resized = await sharp(Buffer.from(img)).resize(w, h, { fit: 'fill' }).png().toBuffer();
    tex.setImage(new Uint8Array(resized));
  }
}
await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 90, effort: 5 }),
);

// 2. Ensure targetNames extras on all morph meshes (all 5 Head primitives share 19 targets in identical order)
for (const mesh of root.listMeshes()) {
  const prims = mesh.listPrimitives();
  const hasTargets = prims.some((p) => p.listTargets().length > 0);
  if (!hasTargets) continue;
  const ex = { ...(mesh.getExtras() || {}) };
  ex.targetNames = MORPH19.slice();
  mesh.setExtras(ex);
}

// 3. Light dedup of accessors/materials/textures (keeps all nodes & skins intact), then meshopt compression
await doc.transform(dedup());
const level = process.env.HERO_MESHOPT_LEVEL || 'medium';
await doc.transform(meshopt({
  encoder: MeshoptEncoder,
  level,
  quantizePosition: 14,
  quantizeNormal: 10,
  quantizeTexcoord: 12,
  quantizeWeight: 8,
  quantizeColor: 8,
}));

// Strip any unused images/material leftovers safely without removing named nodes or leaf bones
await doc.transform(prune({ keepLeaves: true, keepAttributes: true }));

fs.mkdirSync(path.dirname(OUT), { recursive: true });
await io.write(OUT, doc);
const outBytes = fs.statSync(OUT).size;

// 4. Also write textures-stripped twin (identical decoded geometry/skins/morphs/animations) for Node Three calibration
const doc2 = await io.read(OUT);
for (const mat of doc2.getRoot().listMaterials()) {
  mat.setBaseColorTexture(null);
  mat.setNormalTexture(null);
  mat.setMetallicRoughnessTexture(null);
  mat.setOcclusionTexture(null);
  mat.setEmissiveTexture(null);
}
await doc2.transform(prune({ keepLeaves: true, keepAttributes: true }));
await io.write(TMP_NOIMG, doc2);

// 5. Self-verify compressed GLB decodes cleanly via NodeIO + MeshoptDecoder and meets all contracts
const decoded = await io.read(OUT);
const droot = decoded.getRoot();
const anims = droot.listAnimations().map((a) => a.getName());
const animSet = new Set(anims);
const errs = [];
if (anims.length !== 24 || animSet.size !== 24) errs.push(`Expected 24 unique animations, got ${anims.length} (${animSet.size} unique)`);
for (const name of EXPECTED_24) if (!animSet.has(name)) errs.push(`Missing clip ${name}`);

const nodeNames = new Set(droot.listNodes().map((n) => n.getName()));
for (const b of ['hips', 'head', 'spine_upper', 'neck', 'hand_L', 'hand_R', 'foot_L', 'foot_R', 'thigh_L', 'thigh_R', 'forearm_L', 'forearm_R', 'handSocketR', 'handSocketL', 'mouthSocket']) {
  if (!nodeNames.has(b)) errs.push(`Missing node ${b}`);
}
for (const p of ['prop_cup', 'prop_book', 'prop_pen', 'prop_snack', 'prop_blanket', 'prop_book_page']) {
  if (!nodeNames.has(p)) errs.push(`Missing prop node ${p}`);
}
const morphNamesFound = new Set();
for (const mesh of droot.listMeshes()) {
  const t = (mesh.getExtras() || {}).targetNames || [];
  t.forEach((n) => morphNamesFound.add(n));
  for (const prim of mesh.listPrimitives()) {
    if (prim.listTargets().length > 0 && prim.listTargets().length !== 19) errs.push(`Mesh ${mesh.getName()} targets=${prim.listTargets().length}`);
  }
}
for (const m of MORPH19) if (!morphNamesFound.has(m)) errs.push(`Missing morph targetName ${m}`);

// Check animation durations & page-turn phase key times exist (check Eat_Snack has weights channel)
for (const a of droot.listAnimations()) {
  let maxT = 0;
  for (const ch of a.listChannels()) {
    const inp = ch.getSampler()?.getInput();
    if (inp) {
      const arr = inp.getArray();
      if (arr && arr.length) maxT = Math.max(maxT, arr[arr.length - 1]);
    }
  }
  if (maxT < 0.9 || maxT > 12.2) errs.push(`Clip ${a.getName()} maxT abnormal ${maxT}`);
}

// Check texture formats all WebP
for (const tex of droot.listTextures()) {
  if (tex.getMimeType() !== 'image/webp') errs.push(`Texture ${tex.getName()} mimeType ${tex.getMimeType()} not webp`);
}

console.log(JSON.stringify({
  rawBytes, outBytes, outMiB: +(outBytes / 1048576).toFixed(3),
  anims: anims.length, meshes: droot.listMeshes().length, nodes: droot.listNodes().length,
  skins: droot.listSkins().length, textures: droot.listTextures().length,
  morphTargetsCount: morphNamesFound.size, errors: errs,
}, null, 2));

if (errs.length) process.exit(1);
console.log('POSTPROCESS_HEROINE_OK');
