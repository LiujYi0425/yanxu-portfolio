/**
 * Three.js runtime verification & prop grip calibration for heroine.glb.
 * Uses actual THREE.GLTFLoader + three's bundled MeshoptDecoder on the textures-stripped twin GLB
 * (decoded geometry/skins/morphs/animations identical to compressed hero GLB).
 */
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const ROOT = process.cwd();
const TMP_NOIMG = 'D:/PRISM-World-Lab/runtime/heroine-build/heroine_noimg_for_three.glb';
const PRELIM = 'D:/PRISM-World-Lab/runtime/heroine-build/heroine-manifest-prelim.json';
const OUT_MANIFEST = path.join(ROOT, 'public/world/models/heroine-manifest.json');

const buf = fs.readFileSync(TMP_NOIMG);
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

const gltf = await new Promise((resolve, reject) => {
  loader.parse(ab, '', resolve, reject);
});

const model = gltf.scene;
model.updateMatrixWorld(true);

const expected24 = [
  'Idle_Breath', 'Idle_LookAround', 'Idle_Stretch', 'Idle_Yawn', 'Idle_Daydream', 'Act_Drink', 'Sit_Base',
  'Read_Book', 'Write_Note', 'Sleep_Bed', 'React_Touch', 'Walk_Locomotion', 'Reach_Use', 'Window_Gaze',
  'Idle_Tiptoe', 'Eat_Snack', 'Arrange_Books', 'Sleep_Turn', 'React_HeadPat', 'React_Tsundere',
  'Warm_Hands', 'Fan_Self', 'Piano_Air', 'Wish_Gesture',
];
const clipMap = new Map(gltf.animations.map((c) => [c.name, c]));
const errs = [];
for (const n of expected24) if (!clipMap.has(n)) errs.push(`Three loader missing clip ${n}`);
if (gltf.animations.length !== 24) errs.push(`Three loaded ${gltf.animations.length} animations != 24`);

// Morph meshes count
const morphMeshes = [];
model.traverse((o) => {
  if (o.isMesh && o.morphTargetDictionary && o.morphTargetDictionary.mouthSmileLeft !== undefined) morphMeshes.push(o);
});
console.log('THREE_MORPH_MESHES', morphMeshes.length, 'targetKeys0=', Object.keys(morphMeshes[0]?.morphTargetDictionary || {}).length);
if (morphMeshes.length < 2) errs.push(`Expected multiple morph meshes (Head primitives), got ${morphMeshes.length}`);

// Socket parent check
for (const s of ['handSocketR', 'handSocketL', 'mouthSocket']) {
  const ob = model.getObjectByName(s);
  if (!ob) errs.push(`Missing socket ${s}`);
  else console.log('SOCKET', s, 'parent=', ob.parent?.name, 'type=', ob.type);
}

function worldPos(name) {
  const o = model.getObjectByName(name);
  if (!o) throw new Error('missing bone ' + name);
  return o.getWorldPosition(new THREE.Vector3());
}
function interiorDeg(a, j, b) {
  const v1 = a.clone().sub(j).normalize();
  const v2 = b.clone().sub(j).normalize();
  return THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(v1.dot(v2), -1, 1)));
}
const boneFlex = (ha, hb, hc) => {
  const A = worldPos(ha), J = worldPos(hb), B = worldPos(hc);
  return { interior: interiorDeg(A, J, B), flex: 180 - interiorDeg(A, J, B) };
};

// Three runtime sampling per clip: fresh mixer per clip with single action to get exact normalized time sampling
const threeRomReport = {};
let nanCount = 0;
for (const name of expected24) {
  const clip = clipMap.get(name);
  if (!clip) continue;
  const mixer = new THREE.AnimationMixer(model);
  const action = mixer.clipAction(clip);
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  const dur = clip.duration;
  const N = Math.round(dur * 30);
  let minK = 999, maxK = -999, minE = 999, maxE = -999, maxNaN = 0;
  for (let k = 0; k <= N; k += 1) {
    mixer.setTime((k / N) * dur * 0.999999);
    model.updateMatrixWorld(true);
    const kL = boneFlex('thigh_L', 'shin_L', 'foot_L').flex;
    const kR = boneFlex('thigh_R', 'shin_R', 'foot_R').flex;
    const eL = boneFlex('upper_arm_L', 'forearm_L', 'hand_L').flex;
    const eR = boneFlex('upper_arm_R', 'forearm_R', 'hand_R').flex;
    minK = Math.min(minK, kL, kR); maxK = Math.max(maxK, kL, kR);
    minE = Math.min(minE, eL, eR); maxE = Math.max(maxE, eL, eR);
    model.traverse((o) => {
      if (o.isBone) {
        const p = o.getWorldPosition(new THREE.Vector3());
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) maxNaN += 1;
      }
    });
  }
  nanCount += maxNaN;
  threeRomReport[name] = { duration: +dur.toFixed(4), kneeFlex: [+minK.toFixed(2), +maxK.toFixed(2)], elbowFlex: [+minE.toFixed(2), +maxE.toFixed(2)] };
  if (minK <= 2.0 || maxK > 145.0 || minE < 3.0 || maxE > 150.0) errs.push(`Three runtime ROM fail on ${name}: knee ${minK.toFixed(2)}..${maxK.toFixed(2)} elbow ${minE.toFixed(2)}..${maxE.toFixed(2)}`);
}
if (nanCount > 0) errs.push(`NaN bone positions detected: ${nanCount}`);

// Helper to sample pose at exact normalized time nt on a clip (fresh action each call or cached action reset)
function makeSampler(clipName) {
  const clip = clipMap.get(clipName);
  const mixer = new THREE.AnimationMixer(model);
  const action = mixer.clipAction(clip);
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  const dur = clip.duration;
  return (nt) => {
    // setTime expects global mixer time scaled by action timeScale=1
    mixer.setTime(Math.max(0, Math.min(dur * 0.999999, nt * dur)));
    model.updateMatrixWorld(true);
  };
}

function socketTQ(side) {
  const ob = model.getObjectByName(side === 'R' ? 'handSocketR' : 'handSocketL');
  const p = ob.getWorldPosition(new THREE.Vector3());
  const q = ob.getWorldQuaternion(new THREE.Quaternion());
  return { p, q };
}

// Euler degrees to quaternion (Three default XYZ)
function eulerQDeg(degArr) {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(
    THREE.MathUtils.degToRad(degArr[0]),
    THREE.MathUtils.degToRad(degArr[1]),
    THREE.MathUtils.degToRad(degArr[2]),
    'XYZ',
  ));
}

// Simple Nelder-Mead minimizer
function nelderMead(fn, x0, stepScale, maxIter = 600, tol = 1e-8) {
  const n = x0.length;
  const steps = stepScale;
  const simplex = [x0.slice()];
  for (let i = 0; i < n; i += 1) {
    const x = x0.slice();
    x[i] += steps[i];
    simplex.push(x);
  }
  let vals = simplex.map(fn);
  for (let it = 0; it < maxIter; it += 1) {
    const pairs = simplex.map((s, i) => ({ s, v: vals[i] })).sort((a, b) => a.v - b.v);
    const S = pairs.map((p) => p.s);
    const V = pairs.map((p) => p.v);
    simplex.splice(0, simplex.length, ...S);
    vals = V;
    if (Math.abs(vals[n] - vals[0]) < tol) break;
    const centroid = new Array(n).fill(0);
    for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) centroid[j] += simplex[i][j] / n;
    const xr = centroid.map((c, j) => c + (c - simplex[n][j]));
    const fr = fn(xr);
    if (fr < vals[0]) {
      const xe = centroid.map((c, j) => c + 2 * (c - simplex[n][j]));
      const fe = fn(xe);
      if (fe < fr) { simplex[n] = xe; vals[n] = fe; } else { simplex[n] = xr; vals[n] = fr; }
    } else if (fr < vals[n - 1]) {
      simplex[n] = xr; vals[n] = fr;
    } else {
      const xc = centroid.map((c, j) => c + 0.5 * (simplex[n][j] - c));
      const fc = fn(xc);
      if (fc < vals[n]) { simplex[n] = xc; vals[n] = fc; } else {
        for (let i = 1; i <= n; i += 1) {
          simplex[i] = simplex[i].map((v, j) => simplex[0][j] + 0.5 * (v - simplex[0][j]));
          vals[i] = fn(simplex[i]);
        }
      }
    }
  }
  let best = 0;
  for (let i = 1; i <= n; i += 1) if (vals[i] < vals[best]) best = i;
  return { x: simplex[best], f: vals[best] };
}

// ---------------- Cup calibration ----------------
const sampleDrink = makeSampler('Act_Drink');
const cupNtSamples = [0.34, 0.38, 0.42, 0.46, 0.50, 0.56, 0.60, 0.65, 0.70, 0.76];

function cupRimStats(params) {
  const [gx, gy, gz, ex, ey, ez] = params;
  const gripOffset = new THREE.Vector3(gx, gy, gz);
  const le = [THREE.MathUtils.degToRad(ex), THREE.MathUtils.degToRad(ey), THREE.MathUtils.degToRad(ez)];
  let sumDist = 0, maxDist = 0, minDot = 10, minFaceClear = 10;
  const localRim = [];
  for (let j = 0; j < 24; j += 1) {
    const a = (2 * Math.PI * j) / 24;
    localRim.push(new THREE.Vector3(0.0385 * Math.cos(a), 0.048, 0.0385 * Math.sin(a)));
  }
  for (const nt of cupNtSamples) {
    sampleDrink(nt);
    const hp = socketTQ('R');
    const mouth = worldPos('mouthSocket');
    const headP = worldPos('head');
    const tiltSip = Math.sin(Math.max(0, Math.min(1, (nt - 0.22) / 0.56)) * Math.PI) * 0.75;
    const cupPos = hp.p.clone().add(gripOffset.clone().applyQuaternion(hp.q));
    const qLocal = new THREE.Quaternion().setFromEuler(new THREE.Euler(le[0] - tiltSip, le[1], le[2], 'XYZ'));
    const cupQ = hp.q.clone().multiply(qLocal);
    let bestD = 1e9;
    for (const rp of localRim) {
      const rw = rp.clone().applyQuaternion(cupQ).add(cupPos);
      const d = rw.distanceTo(mouth);
      if (d < bestD) bestD = d;
    }
    const cupUp = new THREE.Vector3(0, 1, 0).applyQuaternion(cupQ);
    const toMouth = mouth.clone().sub(cupPos).normalize();
    const dot = cupUp.dot(toMouth);
    sumDist += bestD * bestD;
    maxDist = Math.max(maxDist, bestD);
    minDot = Math.min(minDot, dot);
    // Keep cup away from penetrating head skull interior: distance from cup center to head center
    const headClear = cupPos.clone().add(new THREE.Vector3(0, 0.045, 0).applyQuaternion(cupQ)).distanceTo(headP);
    minFaceClear = Math.min(minFaceClear, headClear);
  }
  return { rms: Math.sqrt(sumDist / cupNtSamples.length), maxDist, minDot, minFaceClear };
}

function cupStatsExtended(params) {
  const s = cupRimStats(params);
  const [gx, gy, gz] = params;
  const gripR = Math.hypot(gx, gy, gz);
  // Compute min cupUp.y across samples
  let minUpY = 1;
  const le = params.slice(3, 6).map((d) => THREE.MathUtils.degToRad(d));
  for (const nt of cupNtSamples) {
    sampleDrink(nt);
    const hp = socketTQ('R');
    const tiltSip = Math.sin(Math.max(0, Math.min(1, (nt - 0.22) / 0.56)) * Math.PI) * 0.75;
    const cupQ = hp.q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(le[0] - tiltSip, le[1], le[2], 'XYZ')));
    const uy = new THREE.Vector3(0, 1, 0).applyQuaternion(cupQ).y;
    minUpY = Math.min(minUpY, uy);
  }
  return { ...s, minUpY, gripR };
}

function cupObj(params) {
  const s = cupStatsExtended(params);
  let pen = s.rms * s.rms * 10;
  if (s.minDot < 0.2) pen += (0.2 - s.minDot) * 0.05;
  // Prefer natural drinking cup tilt (cup axis at least ~25 deg above horizontal -> tilt from vertical <= 65 deg)
  if (s.minUpY < 0.38) pen += (0.38 - s.minUpY) ** 2 * 2.0;
  // Prefer cup held close to palm socket (bottom center within ~9cm of palm grip)
  if (s.gripR > 0.090) pen += (s.gripR - 0.090) ** 2 * 8.0;
  if (s.minFaceClear < 0.095) pen += (0.095 - s.minFaceClear) * 0.2;
  return pen;
}

{
  sampleDrink(0.5);
  const hp = socketTQ('R');
  const mouth = worldPos('mouthSocket');
  console.log('DRINK_POSE_AT_0.5 hp=', hp.p.toArray().map((v) => +v.toFixed(4)), 'hpEulerDeg=', new THREE.Euler().setFromQuaternion(hp.q, 'YXZ').toArray().slice(0, 3).map((r) => +(r * 180 / Math.PI).toFixed(1)), 'mouth=', mouth.toArray().map((v) => +v.toFixed(4)));
  console.log('CUP_STATS_AT_DEFAULT_0045', cupRimStats([0, 0.045, 0.025, 0, 0, 0]));
}
let bestCup = nelderMead(cupObj, [-0.04688, -0.0017, 0.07774, 63.947, 26.189, -5.327], [0.02, 0.02, 0.02, 18, 18, 18], 2000, 1e-12);
// Second refine pass
bestCup = nelderMead(cupObj, bestCup.x, [0.006, 0.006, 0.006, 5, 5, 5], 1200, 1e-12);
const cupStatsFinal = cupStatsExtended(bestCup.x);
const cupProp = {
  gripOffset: bestCup.x.slice(0, 3).map((v) => +v.toFixed(5)),
  gripEulerDeg: bestCup.x.slice(3, 6).map((v) => +v.toFixed(3)),
  tipOffset: [0, 0.048, 0],
};
console.log('CUP_CALIBRATED', JSON.stringify(cupProp), cupStatsFinal);

// ---------------- Pen calibration ----------------
// Measured GLB geometry: prop_pen group origin is barrel MIDPOINT; world-scale offsets along local Y are [-0.0705 (cone tip), +0.0705 (cap)].
// Grip point is placed at GRIP_LOCAL = (0, +0.018, 0) world-scale (0.0885 m above cone tip, 0.0525 m below cap) and locked exactly to handSocketR (hp.p).
const TIP_LOCAL = new THREE.Vector3(0, -0.0705, 0);
const GRIP_LOCAL = new THREE.Vector3(0, 0.018, 0);
const sampleWrite = makeSampler('Write_Note');
const writeNts = [0.02, 0.08, 0.15, 0.22, 0.30, 0.38, 0.60, 0.68, 0.78, 0.88, 0.97];
let sumHipsY = 0;
for (const nt of writeNts) { sampleWrite(nt); sumHipsY += worldPos('hips').y; }
const meanHipsY = sumHipsY / writeNts.length;
const rootYOffsetEngine = 0.515 - meanHipsY;
const paperWorldY = 0.752; // actual paper_sheet world top surface (0.7522)
const targetTipYLocal = paperWorldY + 0.0015 - rootYOffsetEngine;

function gForEuler(eul) {
  return GRIP_LOCAL.clone().applyQuaternion(eulerQDeg(eul)).negate();
}

function penEvalEuler(eul) {
  let sumErrY2 = 0;
  let slantMin = 999, slantMax = -999, slantSum = 0;
  for (const nt of writeNts) {
    sampleWrite(nt);
    const hp = socketTQ('R');
    const g = gForEuler(eul);
    const penPos = hp.p.clone().add(g.clone().applyQuaternion(hp.q));
    const qPen = hp.q.clone().multiply(eulerQDeg(eul));
    const tipW = penPos.clone().add(TIP_LOCAL.clone().applyQuaternion(qPen));
    const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(qPen);
    const slant = Math.atan2(dir.y, Math.hypot(dir.x, dir.z)) * 180 / Math.PI;
    slantMin = Math.min(slantMin, slant);
    slantMax = Math.max(slantMax, slant);
    slantSum += slant;
    sumErrY2 += (tipW.y - targetTipYLocal) ** 2;
  }
  const rmsY = Math.sqrt(sumErrY2 / writeNts.length);
  const meanSlant = slantSum / writeNts.length;
  let penErr = rmsY * rmsY * 120;
  if (slantMin < 34) penErr += Math.pow(34 - slantMin, 2) * 0.03;
  if (slantMax > 60) penErr += Math.pow(slantMax - 60, 2) * 0.01;
  penErr += Math.pow(meanSlant - 42, 2) * 0.0003;
  return { rmsY, rmsGrip: 0, slantMin, slantMax, meanSlant, penErr };
}

let pResE = nelderMead((p) => penEvalEuler(p).penErr, [5, 90, 63], [20, 25, 25], 1200, 1e-10);
pResE = nelderMead((p) => penEvalEuler(p).penErr, pResE.x, [6, 6, 6], 1000, 1e-12);
const gPenFinal = gForEuler(pResE.x);
const penStatsFinal = penEvalEuler(pResE.x);
const penProp = {
  gripOffset: gPenFinal.toArray().map((v) => +v.toFixed(5)),
  gripEulerDeg: pResE.x.slice(0, 3).map((v) => +v.toFixed(3)),
  tipOffset: TIP_LOCAL.toArray(),
};
if (!(penStatsFinal.rmsY < 0.015 && penStatsFinal.slantMin >= 27 && penStatsFinal.slantMax <= 57)) {
  console.warn('PEN_CALIBRATION_WARN range residual', JSON.stringify(penStatsFinal));
}
console.log('PEN_CALIBRATED', JSON.stringify(penProp), { rmsY: penStatsFinal.rmsY, rmsGrip: penStatsFinal.rmsGrip, targetTipYLocal });

// ---------------- Snack calibration (bite nt=0.23 center at mouthSocket) ----------------
const sampleEat = makeSampler('Eat_Snack');
sampleEat(0.22);
{
  // average over 0.21..0.25
  const gSum = new THREE.Vector3();
  for (const nt of [0.21, 0.22, 0.23, 0.24, 0.25]) {
    sampleEat(nt);
    const hp = socketTQ('R');
    const target = worldPos('mouthSocket');
    const gi = target.clone().sub(hp.p).applyQuaternion(hp.q.clone().invert());
    gSum.add(gi);
  }
  gSum.divideScalar(5);
  var snackProp = { gripOffset: [gSum.x, gSum.y, gSum.z].map((v) => +v.toFixed(5)), gripEulerDeg: [0, 0, 0] };
}
console.log('SNACK_CALIBRATED', JSON.stringify(snackProp));

const prelim = JSON.parse(fs.readFileSync(PRELIM, 'utf8'));
const manifest = {
  ...prelim,
  walkSpeed: +(prelim.walkSpeed || 0.5758).toFixed(4),
  footstepPhase: [0.08, 0.58],
  props: {
    cup: cupProp,
    pen: penProp,
    snack: snackProp,
  },
  placement: {
    ...(prelim.placement || {}),
    seatContactLocalY: 0.505,
    sleepContactLocalY: 0.45,
  },
  threeRuntimeVerification: {
    animationsLoaded: gltf.animations.length,
    morphMeshesWithSmile: morphMeshes.length,
    nanBones: nanCount,
    romReport: threeRomReport,
    cupFit: cupStatsFinal,
  },
};

fs.mkdirSync(path.dirname(OUT_MANIFEST), { recursive: true });
fs.writeFileSync(OUT_MANIFEST, JSON.stringify(manifest, null, 2), 'utf8');
console.log('THREE_ROM_SUMMARY', JSON.stringify(threeRomReport));

if (errs.length) {
  console.error('THREE_VERIFY_ERRORS', errs);
  process.exit(1);
}
console.log('CALIBRATE_HEROINE_OK');
