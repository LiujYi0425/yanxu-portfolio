/**
 * Fetch CC0 assets from Poly Haven official Public API for reference, lighting and materials.
 * Uses identifiable User-Agent per Poly Haven API ToS. Saves MD5 verification & provenance ledger.
 * All outputs go to D:/PRISM-World-Lab/library/cc0 and docs/world-lab/cc0-ledger.json.
 */
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const UA = 'PRISM-World-Lab/1.0 (https://liujyi0425.github.io/yanxu-portfolio/; portfolio 3D study)';
const ROOT = 'D:/PRISM-World-Lab/library/cc0';
mkdirSync(ROOT, { recursive: true });

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}
async function download(url, dest, expectedMd5) {
  mkdirSync(path.dirname(dest), { recursive: true });
  if (existsSync(dest)) {
    const buf = readFileSync(dest);
    if (!expectedMd5 || createHash('md5').update(buf).digest('hex') === expectedMd5) return { cached: true, bytes: buf.length };
  }
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`download ${url} -> ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (expectedMd5) {
    const md5 = createHash('md5').update(buf).digest('hex');
    if (md5 !== expectedMd5) throw new Error(`MD5 mismatch for ${dest}: got ${md5} expected ${expectedMd5}`);
  }
  writeFileSync(dest, buf);
  return { cached: false, bytes: buf.length };
}

// 1. Search catalog once per type
const [allHdris, allTextures, allModels] = await Promise.all([
  getJson('https://api.polyhaven.com/assets?t=hdris'),
  getJson('https://api.polyhaven.com/assets?t=textures'),
  getJson('https://api.polyhaven.com/assets?t=models'),
]);
console.log('catalog counts:', Object.keys(allHdris).length, 'hdri,', Object.keys(allTextures).length, 'tex,', Object.keys(allModels).length, 'models');

// Pick specific well-known HDRI ids if present, otherwise search by tags
const hdriWanted = [
  { id: 'kloofendal_48d_partly_cloudy_puresky', role: '晴朗正午与户外 PBR 反射' },
  { id: 'spruit_sunrise', role: '清晨低角度暖阳氛围' },
  { id: 'kloppenheim_02_puresky', role: '夜晚星空与极光场景环境光' },
  { id: 'lounge_loft', role: '室内暖色窗光反射基础（减少材质塑料感）' },
  { id: 'modern_couch_01', role: '室内陈设反射补充' },
];
const chosenHdris = [];
for (const item of hdriWanted) {
  let id = item.id;
  if (!allHdris[id]) {
    const hit = Object.entries(allHdris).find(([k, v]) => (k.includes('puresky') && v.attributes?.time_of_day) || k.includes('loft'));
    if (!hit) continue;
    id = hit[0];
  }
  chosenHdris.push({ id, role: item.role, info: allHdris[id] });
}

const texWanted = [
  { match: 'wood_floor', role: '胡桃木与橡木地板木纹', kw: (k) => /wood.*(floor|plank)|dark_wood|brown_planks/i.test(k) },
  { match: 'walnut_furniture', role: '深色胡桃木家具木纹', kw: (k) => /wood_cabinet|wooden_garage_door|wood_table|fine_wood|walnut/i.test(k) },
  { match: 'linen_fabric', role: '亚麻床品织物纹理', kw: (k) => /linen|cotton_fabric|woven_fabric|fabric_pattern/i.test(k) },
  { match: 'plaster_wall', role: '奶油色墙面矿物涂料肌理', kw: (k) => /plaster|stucco|beige_wall/i.test(k) },
  { match: 'carpet_wool', role: '羊毛地毯绒面纹理', kw: (k) => /carpet|wool|rug/i.test(k) },
  { match: 'marble_stone', role: '石材台面与鹅卵石肌理', kw: (k) => /marble|white_stone|terrazzo/i.test(k) },
];
const chosenTexs = [];
for (const t of texWanted) {
  const hit = Object.entries(allTextures).find(([k, v]) => t.kw(k, v));
  if (hit) chosenTexs.push({ id: hit[0], role: t.role, info: hit[1] });
}

const modelWanted = [
  { kw: (k) => /potted_plant|monstera|fern|plant_pot|calathea/i.test(k), role: '室内绿植参考' },
  { kw: (k) => /mug|coffee_cup|teacup|cup/i.test(k), role: '水杯与马克杯造型参考' },
  { kw: (k) => /vase|ceramic_pot|bottle/i.test(k), role: '陶瓷花瓶造型参考' },
  { kw: (k) => /book|hardcover/i.test(k), role: '精装书籍模型参考' },
  { kw: (k) => /armchair|lounge_chair|chair/i.test(k), role: '扶手椅造型参考' },
  { kw: (k) => /lamp|lantern/i.test(k), role: '灯具结构参考' },
];
const chosenModels = [];
const usedModelIds = new Set();
for (const m of modelWanted) {
  const entries = Object.entries(allModels).filter(([k]) => m.kw(k) && !usedModelIds.has(k));
  // Sort by popularity / download_count if present
  entries.sort((a, b) => (b[1].download_count || b[1].likes || 0) - (a[1].download_count || a[1].likes || 0));
  for (const [id, info] of entries.slice(0, 3)) {
    chosenModels.push({ id, role: m.role, info });
    usedModelIds.add(id);
  }
}

const ledger = [];
let downloadedBytes = 0;

for (const h of chosenHdris) {
  const files = await getJson(`https://api.polyhaven.com/files/${h.id}`);
  const leaf = files?.hdri?.['2k']?.hdr || files?.hdri?.['1k']?.hdr;
  if (!leaf) { console.log('no hdr leaf for', h.id, Object.keys(files)); continue; }
  const dest = path.join(ROOT, 'hdri', `${h.id}_2k.hdr`);
  const r = await download(leaf.url, dest, leaf.md5, leaf.size);
  downloadedBytes += r.bytes;
  ledger.push({ id: h.id, type: 'hdri', role: h.role, title: h.info.name, authors: h.info.authors, tags: h.info.tags, categories: h.info.categories, sourcePage: `https://polyhaven.com/a/${h.id}`, apiFileUrl: leaf.url, localPath: dest, bytes: r.bytes, md5: leaf.md5, license: 'CC0', credit: 'Poly Haven' });
  console.log('HDRI OK', h.id, r.bytes);
}

for (const t of chosenTexs) {
  const files = await getJson(`https://api.polyhaven.com/files/${t.id}`);
  for (const kind of ['diff', 'nor_gl', 'rough']) {
    const leaf = files?.[kind]?.['1k']?.jpg;
    if (!leaf) { console.log('missing map', t.id, kind); continue; }
    const dest = path.join(ROOT, 'textures', `${t.id}_${kind}_1k.jpg`);
    const r = await download(leaf.url, dest, leaf.md5, leaf.size);
    downloadedBytes += r.bytes;
    ledger.push({ id: `${t.id}_${kind}`, assetId: t.id, type: 'texture-map', mapKind: kind, role: t.role, title: t.info.name, authors: t.info.authors, sourcePage: `https://polyhaven.com/a/${t.id}`, apiFileUrl: leaf.url, localPath: dest, bytes: r.bytes, md5: leaf.md5, license: 'CC0', credit: 'Poly Haven' });
  }
  console.log('TEX SET OK', t.id);
}

for (const m of chosenModels) {
  const files = await getJson(`https://api.polyhaven.com/files/${m.id}`);
  const leaf = files?.gltf?.['1k']?.gltf || files?.gltf?.['2k']?.gltf;
  if (!leaf) { console.log('no gltf leaf', m.id, Object.keys(files || {})); continue; }
  const subDir = path.join(ROOT, 'models', m.id);
  const dest = path.join(subDir, `${m.id}_1k.gltf`);
  const r = await download(leaf.url, dest, leaf.md5, leaf.size);
  downloadedBytes += r.bytes;
  // download included textures referenced by leaf.include
  const includes = [];
  if (leaf.include) {
    for (const [relPath, fInfo] of Object.entries(leaf.include)) {
      const incDest = path.join(subDir, relPath);
      await download(fInfo.url, incDest, fInfo.md5, fInfo.size);
      downloadedBytes += fInfo.size || 0;
      includes.push({ relPath, md5: fInfo.md5, bytes: fInfo.size });
    }
  }
  ledger.push({ id: m.id, type: 'model-gltf', role: m.role, title: m.info.name, authors: m.info.authors, tags: m.info.tags, categories: m.info.categories, downloadCount: m.info.download_count, sourcePage: `https://polyhaven.com/a/${m.id}`, apiFileUrl: leaf.url, localPath: dest, bytes: r.bytes, md5: leaf.md5, includes, license: 'CC0', credit: 'Poly Haven' });
  console.log('MODEL OK', m.id, r.bytes, 'includes', includes.length);
}

writeFileSync('docs/world-lab/cc0-ledger.json', JSON.stringify({ source: 'Poly Haven official Public API (https://api.polyhaven.com)', license: 'CC0 1.0 (https://polyhaven.com/license)', userAgentUsed: UA, generatedAt: new Date().toISOString(), count: ledger.length, items: ledger }, null, 2));
console.log('DONE ledger items', ledger.length, 'MB', (downloadedBytes / 1048576).toFixed(2));
