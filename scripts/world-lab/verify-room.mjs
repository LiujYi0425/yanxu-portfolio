/**
 * Verify room.glb structure, transforms, door swing directions, budgets, and art ledger.
 * Pure Node.js (no external runtime deps needed, works on Node 18/20/22/24).
 */
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const GLB_PATH = path.join(ROOT, 'public/world/models/room.glb');
const MANIFEST_PATH = path.join(ROOT, 'public/world/models/room-manifest.json');
const ART_DIR = path.join(ROOT, 'public/world/textures/art');

const errors = [];
let passed = 0;
const check = (ok, msg) => {
  if (ok) passed += 1;
  else errors.push(msg);
};

check(existsSync(GLB_PATH), 'room.glb missing');
check(existsSync(MANIFEST_PATH), 'room-manifest.json missing');
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

const buf = readFileSync(GLB_PATH);
check(buf.readUInt32LE(0) === 0x46546c67, 'GLB magic mismatch');
const jsonLen = buf.readUInt32LE(12);
const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));

const nodes = gltf.nodes || [];
const byName = new Map();
nodes.forEach((n, idx) => { if (n.name && !byName.has(n.name)) byName.set(n.name, idx); });

// World transform helpers (column-major mat4)
function composeTRS(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) {
  const [x, y, z, w] = q;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  const m = [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
  return m;
}
function mul(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}
function applyPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

const localMat = (idx) => {
  const n = nodes[idx];
  if (n.matrix) return n.matrix;
  return composeTRS(n.translation || [0, 0, 0], n.rotation || [0, 0, 0, 1], n.scale || [1, 1, 1]);
};
const parentOf = new Array(nodes.length).fill(-1);
nodes.forEach((n, i) => (n.children || []).forEach((c) => { parentOf[c] = i; }));
const worldCache = new Map();
function worldMat(idx) {
  if (worldCache.has(idx)) return worldCache.get(idx);
  const m = parentOf[idx] >= 0 ? mul(worldMat(parentOf[idx]), localMat(idx)) : localMat(idx);
  worldCache.set(idx, m);
  return m;
}
const bboxOfSubtree = (idx) => {
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  const visit = (i) => {
    const n = nodes[i];
    if (n.mesh !== undefined) {
      for (const prim of gltf.meshes[n.mesh].primitives || []) {
        const acc = gltf.accessors?.[prim.attributes?.POSITION];
        if (acc && acc.min && acc.max) {
          // 8 corners of local mesh bbox through world matrix (approximation good for node pivots)
          const m = worldMat(i);
          for (const x of [acc.min[0], acc.max[0]]) for (const y of [acc.min[1], acc.max[1]]) for (const z of [acc.min[2], acc.max[2]]) {
            const wp = applyPoint(m, [x, y, z]);
            for (let k = 0; k < 3; k += 1) { min[k] = Math.min(min[k], wp[k]); max[k] = Math.max(max[k], wp[k]); }
          }
        }
      }
    }
    (n.children || []).forEach(visit);
  };
  visit(idx);
  return { min, max, center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] };
};

const requiredNodes = [
  'bed', 'bed_under_glow', 'bed_pillow_1', 'bed_pillow_2', 'nightstand_n', 'nightstand_s', 'wardrobe',
  'wardrobe_door_1', 'wardrobe_door_2', 'wardrobe_door_3', 'wardrobe_door_4', 'mirror_floor', 'mirror_surface',
  'desk', 'desk_drawer_1', 'desk_drawer_2', 'desk_chair', 'desk_lamp', 'product_podium', 'wall_shelf_desk',
  'fireplace', 'fireplace_flame', 'read_chair', 'lamp_floor_read', 'table_side_read', 'star_lamp', 'rug_main',
  'bookshelf_main', 'frame_slot_01', 'frame_slot_02', 'frame_slot_03', 'frame_slot_04',
  'art_01', 'art_02', 'art_03', 'art_04', 'portal_frame', 'brand_pedestal', 'brand_crystal', 'plant_01',
  'projector', 'projector_screen', 'mezz_slab', 'mezz_rail_s', 'mezz_bookshelf', 'mezz_cushion', 'mezz_lowtable',
  'stair_zone', 'door_main', 'door_main_leaf', 'door_terrace', 'door_terrace_leaf_1', 'door_terrace_leaf_2',
  'arch_study', 'arch_garden', 'arch_workshop', 'terrace_table', 'tea_set', 'terrace_chair_1', 'terrace_chair_2',
  'water_basin', 'water_surface', 'wind_chime', 'amber_string_lights', 'winter_heater', 'winter_blanket_extra',
  'summer_fan', 'summer_fan_blades', 'spring_vase_flowers', 'autumn_leaf_branch', 'snow_globe',
  'curtain_sheer_1', 'curtain_sheer_2', 'window_curtain_wall', 'ceiling_cove',
];
for (let i = 1; i <= 24; i += 1) requiredNodes.push(`book_${String(i).padStart(2, '0')}`);
requiredNodes.forEach((n) => check(byName.has(n), `missing required node: ${n}`));

// Manifest consistency
const sizeBytes = statSync(GLB_PATH).size;
check(sizeBytes <= 6.0 * 1024 * 1024, `room.glb size ${(sizeBytes / 1048576).toFixed(2)} MiB exceeds 6.0 MiB budget`);
check(sizeBytes === manifest.roomGlbBytes, 'manifest roomGlbBytes mismatch with actual file');
const primCount = (gltf.meshes || []).reduce((sum, m) => sum + (m.primitives || []).length, 0);
check(primCount <= 195, `room.glb primitives ${primCount} exceeds 195`);
check(manifest.primitiveCount === primCount, 'manifest primitiveCount mismatch');

// Bbox sanity checks on landmark nodes
const bedBb = bboxOfSubtree(byName.get('bed'));
check(bedBb.max[1] > 0.48 && bedBb.max[1] < 1.35, `bed bbox maxY unexpected: ${bedBb.max[1].toFixed(3)}`);
const mezzBb = bboxOfSubtree(byName.get('mezz_slab'));
check(Math.abs(mezzBb.max[1] - 2.55) < 0.04, `mezz_slab top y ${mezzBb.max[1].toFixed(3)} != 2.55±0.04`);

// Door swing direction simulation via Three rotation.y addition on local node
function rotatedCenterWithDelta(name, deltaRotY) {
  const idx = byName.get(name);
  const n = nodes[idx];
  // Build parent world matrix then apply new local rotation
  const q0 = n.rotation || [0, 0, 0, 1];
  // Multiply quaternion q0 * deltaY(θ)
  const th = deltaRotY;
  const dq = [0, Math.sin(th / 2), 0, Math.cos(th / 2)];
  const mulQ = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  const qn = mulQ(q0, dq);
  const lm = composeTRS(n.translation || [0, 0, 0], qn, n.scale || [1, 1, 1]);
  const pm = parentOf[idx] >= 0 ? worldMat(parentOf[idx]) : null;
  const wm = pm ? mul(pm, lm) : lm;
  // Leaf extends along local +X (for main) or local +/-Z (for wardrobe) — take a probe point on far end of leaf (0.6m along local offset direction)
  const bb = bboxOfSubtree(idx);
  // Sample 12 points inside bbox local? Use translation-independent local mesh center: compute centroid offset by inverse current matrix applied to bbox center
  const wm0 = worldMat(idx);
  // Inverse rigid transform approx via probing local origin offset:
  // Instead test leaf tip point in node local coords derived from manifest
  const probeLocal = name === 'door_main_leaf' ? [0.45, 1.0, 0] : null;
  if (probeLocal) return applyPoint(wm, probeLocal);
  // Wardrobe door: transform node center offset (compute bbox center in world minus translation at rest, then rotate offset vector)
  const c0 = bb.center;
  const p0 = applyPoint(wm0, [0, 0, 0]);
  const off = [c0[0] - p0[0], 0, c0[2] - p0[2]];
  const newP = applyPoint(wm, [0, 0, 0]);
  const len = Math.hypot(off[0], off[2]) || 0.3;
  // Find local direction by probing both +x and -x local points and picking closest direction to off
  const candX = applyPoint(wm, [len, 0, 0]);
  const candZ = applyPoint(wm, [0, 0, len]);
  const candN = applyPoint(wm, [-len, 0, 0]);
  const candNZ = applyPoint(wm, [0, 0, -len]);
  const best = [[candX, [1, 0, 0]], [candZ, [0, 0, 1]], [candN, [-1, 0, 0]], [candNZ, [0, 0, -1]]]
    .map(([pt, ax]) => {
      const v = [pt[0] - newP[0], 0, pt[2] - newP[2]];
      const vl = Math.hypot(v[0], v[2]) || 1;
      const dot = (v[0] / vl) * (off[0] / len) + (v[2] / vl) * (off[2] / len);
      return { pt, score: dot, ax };
    })
    .sort((a, b) => b.score - a.score)[0];
  void best;
  // Simpler and exact: rotate local bbox center using inverse of rest world matrix — compute via closed form 4x4 inverse on translation+rotation only
  return newP;
}

// Exact door probe using local mesh bounding centroid via inverse of rest world matrix
function invRigid(m) {
  // general 4x4 inverse via Gauss-Jordan for small scale
  const a = Array.from({ length: 4 }, (_, r) => Array.from({ length: 8 }, (_, c) => (c < 4 ? m[c * 4 + r] : (c - 4 === r ? 1 : 0))));
  for (let i = 0; i < 4; i += 1) {
    let piv = i;
    for (let r = i + 1; r < 4; r += 1) if (Math.abs(a[r][i]) > Math.abs(a[piv][i])) piv = r;
    [a[i], a[piv]] = [a[piv], a[i]];
    const d = a[i][i] || 1e-12;
    for (let c = 0; c < 8; c += 1) a[i][c] /= d;
    for (let r = 0; r < 4; r += 1) if (r !== i) {
      const f = a[r][i];
      for (let c = 0; c < 8; c += 1) a[r][c] -= f * a[i][c];
    }
  }
  const out = [];
  for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) out.push(a[r][c + 4]);
  return out;
}

function doorOpenCenterX(name, angleRad) {
  const idx = byName.get(name);
  const bb = bboxOfSubtree(idx);
  const inv0 = invRigid(worldMat(idx));
  const localCenter = applyPoint(inv0, bb.center);
  const n = nodes[idx];
  const th = angleRad;
  const dq = [0, Math.sin(th / 2), 0, Math.cos(th / 2)];
  const q0 = n.rotation || [0, 0, 0, 1];
  const qn = [
    q0[3] * dq[0] + q0[0] * dq[3] + q0[1] * dq[2] - q0[2] * dq[1],
    q0[3] * dq[1] - q0[0] * dq[2] + q0[1] * dq[3] + q0[2] * dq[0],
    q0[3] * dq[2] + q0[0] * dq[1] - q0[1] * dq[0] + q0[2] * dq[3],
    q0[3] * dq[3] - q0[0] * dq[0] - q0[1] * dq[1] - q0[2] * dq[2],
  ];
  const lm = composeTRS(n.translation || [0, 0, 0], qn, n.scale || [1, 1, 1]);
  const wm = parentOf[idx] >= 0 ? mul(worldMat(parentOf[idx]), lm) : lm;
  return applyPoint(wm, localCenter);
}

for (let i = 1; i <= 4; i += 1) {
  const name = `wardrobe_door_${i}`;
  if (byName.has(name)) {
    const angle = (manifest.doorSign?.[name] ?? (i % 2 ? 1 : -1)) * 1.13;
    const c = doorOpenCenterX(name, angle);
    check(c[0] > -3.88, `wardrobe door ${name} swings outside room (x=${c[0].toFixed(3)} after open angle ${angle})`);
  }
}
if (byName.has('door_main_leaf')) {
  const openAngle = manifest.animations?.door_main_leaf?.openAngleY ?? 1.5708;
  const cClosed = doorOpenCenterX('door_main_leaf', 0);
  const cOpen = doorOpenCenterX('door_main_leaf', openAngle);
  check(cOpen[2] < cClosed[2] - 0.2, `door_main_leaf should swing inward (-z into room): closedZ=${cClosed[2].toFixed(3)} openZ=${cOpen[2].toFixed(3)}`);
}

// Art ledger check
const artFiles = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `art-0${i}.jpg`);
const extraInPublic = [];
if (existsSync(ART_DIR)) {
  const fsMod = readFileSync;
  void fsMod;
}
for (const fn of artFiles) {
  const p = path.join(ART_DIR, fn);
  check(existsSync(p), `missing artwork ${fn}`);
  if (existsSync(p)) check(statSync(p).size < 260 * 1024, `${fn} exceeds 260 KB`);
}
void extraInPublic;
void rotatedCenterWithDelta;

if (errors.length) {
  console.error(`Room verification FAILED (${errors.length} errors, ${passed} passed):`);
  errors.slice(0, 40).forEach((e) => console.error(' - ' + e));
  process.exit(1);
}
console.log(`Room verification OK: ${passed} assertions passed. size=${(sizeBytes / 1048576).toFixed(2)} MiB, nodes=${nodes.length}, primitives=${primCount}, triangles=${manifest.triangleCount}.`);
