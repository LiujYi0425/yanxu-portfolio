/**
 * Collect >=10 high-heat 3D reference thumbnails per object category from Sketchfab v3 public search API.
 * Saves images + provenance (title, author, likes, views, license, viewerUrl, SHA-256) to D:/PRISM-World-Lab.
 * Reference images are for local study & modeling reference only (never redistributed as site assets).
 */
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) PRISM-World-Lab/1.0 (local study)';
const ROOT = 'D:/PRISM-World-Lab/library/downloads/matrix';
mkdirSync(ROOT, { recursive: true });

export const CATEGORIES = [
  { id: 'books', label: '精装书籍与书堆', queries: ['hardcover book stack 3d', 'books collection 3d model'] },
  { id: 'bed_bedding', label: '床架与亚麻床品褶皱', queries: ['bed with blanket 3d', 'messy bed 3d'] },
  { id: 'wardrobe', label: '衣柜与推拉柜体', queries: ['wardrobe closet 3d', 'cabinet wooden 3d'] },
  { id: 'armchair', label: '扶手单椅与木弯椅', queries: ['wooden armchair 3d', 'mid century chair 3d'] },
  { id: 'desk_lamp', label: '书桌面灯与灯具', queries: ['desk lamp brass 3d', 'table lamp modern 3d'] },
  { id: 'pendant_lamp', label: '吊灯与玻璃灯罩', queries: ['pendant lamp glass 3d', 'chandelier crystal 3d'] },
  { id: 'mug_cup', label: '水杯马克杯与茶具', queries: ['ceramic mug 3d', 'coffee cup realistic 3d'] },
  { id: 'plant', label: '室内绿植与花盆', queries: ['potted plant realistic 3d', 'monstera plant 3d'] },
  { id: 'rug', label: '圆形羊毛地毯与织物', queries: ['round rug carpet 3d', 'fur rug 3d'] },
  { id: 'curtain', label: '窗帘纱帘褶皱', queries: ['curtains interior 3d', 'curtain cloth 3d'] },
  { id: 'window', label: '拱形窗与窗框结构', queries: ['arched window 3d', 'window frame 3d'] },
  { id: 'wall_art', label: '墙面装饰画与画框', queries: ['picture frame art 3d', 'wall painting frame 3d'] },
  { id: 'bookshelf', label: '书架与开放式置物架', queries: ['bookshelf 3d model', 'wooden shelf 3d'] },
  { id: 'sculpture', label: '雕塑摆件与抽象陈设', queries: ['sculpture abstract 3d', 'statue marble decor 3d'] },
  { id: 'perfume', label: '香水瓶与玻璃瓶器', queries: ['perfume bottle glass 3d', 'glass bottle 3d'] },
  { id: 'clock', label: '钟表与时间仪器', queries: ['clock vintage 3d', 'alarm clock 3d'] },
  { id: 'pillow', label: '抱枕靠垫软包', queries: ['cushion pillow 3d', 'throw pillow 3d'] },
  { id: 'crystal', label: '水晶棱镜与发光晶体', queries: ['crystal gem glowing 3d', 'quartz crystal 3d'] },
  { id: 'projector', label: '星空投影灯与星轨装置', queries: ['star projector lamp 3d', 'planetarium projector 3d'] },
  { id: 'fireplace', label: '壁炉与炉火造型', queries: ['fireplace modern 3d', 'hearth stone 3d'] },
  { id: 'wind_chime', label: '风铃与悬挂装饰', queries: ['wind chime 3d', 'glass wind bell 3d'] },
  { id: 'lantern', label: '灯笼与暖光提灯', queries: ['lantern paper 3d', 'lantern vintage 3d'] },
  { id: 'bedside', label: '床头柜与边几', queries: ['nightstand bedside table 3d', 'side table walnut 3d'] },
  { id: 'girl_character', label: '甜美幻想少女服装与发型造型', queries: ['anime girl character 3d', 'fantasy girl dress 3d'] },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}

async function downloadImage(url, dest) {
  if (existsSync(dest)) return { bytes: readFileSync(dest).length, sha: createHash('sha256').update(readFileSync(dest)).digest('hex') };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Referer: 'https://sketchfab.com/' } });
      if (!res.ok) throw new Error(String(res.status));
      const buf = Buffer.from(await res.arrayBuffer());
      mkdirSync(path.dirname(dest), { recursive: true });
      writeFileSync(dest, buf);
      return { bytes: buf.length, sha: createHash('sha256').update(buf).digest('hex') };
    } catch {
      await sleep(800 * (attempt + 1));
    }
  }
  return null;
}

const master = [];
let done = 0;

for (const cat of CATEGORIES) {
  const dir = path.join(ROOT, cat.id);
  mkdirSync(dir, { recursive: true });
  const seen = new Set();
  const items = [];
  for (const q of cat.queries) {
    if (items.length >= 14) break;
    const url = `https://api.sketchfab.com/v3/search?type=models&downloadable=true&sort_by=-likeCount&count=24&q=${encodeURIComponent(q)}`;
    try {
      const j = await getJson(url);
      const results = j.results || [];
      // sort by likeCount descending ourselves to guarantee highest heat
      results.sort((a, b) => (b.likeCount || 0) - (a.likeCount || 0));
      for (const m of results) {
        if (items.length >= 14) break;
        if (seen.has(m.uid)) continue;
        if ((m.likeCount || 0) < 3 && items.length >= 8) continue; // avoid very low-heat filler when possible
        seen.add(m.uid);
        items.push(m);
      }
    } catch (e) {
      console.log('search fail', cat.id, q, e.message);
    }
    await sleep(250);
  }

  const saved = [];
  // concurrency 4
  for (let i = 0; i < items.length; i += 4) {
    const chunk = items.slice(i, i + 4);
    const out = await Promise.all(chunk.map(async (m) => {
      const imgs = (m.thumbnails?.images || []).slice().sort((a, b) => (b.width || 0) - (a.width || 0));
      const pick = imgs.find((x) => (x.width || 0) >= 1024) || imgs[0];
      if (!pick) return null;
      const fileName = `${String(saved.length + i + 1).padStart(2, '0')}-${m.uid}.jpg`;
      const filePath = path.join(dir, fileName);
      const r = await downloadImage(pick.url, filePath);
      if (!r) return null;
      return {
        modelUid: m.uid,
        title: m.name,
        author: m.user?.username || m.user?.displayName || 'unknown',
        authorUrl: m.user?.profileUrl || '',
        likes: m.likeCount || 0,
        views: m.viewCount || 0,
        viewerUrl: m.viewerUrl || m.uri?.replace('api.sketchfab.com/v3/models', 'sketchfab.com/models') || `https://sketchfab.com/3d-models/${m.slug || ''}-${m.uid}`,
        license: m.license?.label || '未标注（默认保留全部权利，仅本地学习参考）',
        licenseUrl: m.license?.url || '',
        categories: (m.categories || []).map((c) => c.name),
        tags: (m.tags || []).slice(0, 8).map((t) => t.name || t),
        localThumbPath: filePath,
        thumbWidth: pick.width,
        thumbHeight: pick.height,
        sha256: r.sha,
        bytes: r.bytes,
        usage: '本地审美学习与建模结构参考，不直接作为网站公开素材分发',
      };
    }));
    for (const s of out) if (s) saved.push(s);
  }
  // sort saved by likes desc
  saved.sort((a, b) => b.likes - a.likes);
  const catRecord = {
    categoryId: cat.id,
    label: cat.label,
    referenceCount: saved.length,
    minHeatLikes: saved.length ? Math.min(...saved.map((s) => s.likes)) : 0,
    maxLikes: saved.length ? Math.max(...saved.map((s) => s.likes)) : 0,
    items: saved,
  };
  writeFileSync(path.join(dir, 'references.json'), JSON.stringify(catRecord, null, 2));
  master.push({ categoryId: cat.id, label: cat.label, count: saved.length, maxLikes: catRecord.maxLikes, minLikes: catRecord.minHeatLikes, items: saved });
  done += 1;
  console.log(`[${done}/${CATEGORIES.length}] ${cat.label} saved=${saved.length} likes max=${catRecord.maxLikes} min=${catRecord.minHeatLikes}`);
}

const summary = {
  source: 'Sketchfab v3 public search API (https://api.sketchfab.com/v3/search), sorted by -likeCount, downloadable=true',
  note: '缩略图版权归各创作者所有，仅下载至本地资料库作学习与建模结构分析参考，不进 Git、不上线分发；构建网站 3D 模型时遵循各自许可证重新建模与授权核对。',
  generatedAt: new Date().toISOString(),
  categoryCount: master.length,
  totalReferences: master.reduce((s, c) => s + c.count, 0),
  categoriesWithAtLeast10: master.filter((c) => c.count >= 10).length,
  categories: master,
};
writeFileSync('docs/world-lab/material-matrix-sketchfab.json', JSON.stringify(summary, null, 2));
console.log('MATRIX DONE categories', summary.categoryCount, '>=10 count', summary.categoriesWithAtLeast10, 'total refs', summary.totalReferences);
