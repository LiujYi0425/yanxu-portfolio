/**
 * Strictly filtered Sketchfab reference matrix: every item's title or tag must match category whitelist.
 * Reference-only study downloads of public thumbnails (no model file redistribution).
 */
import { writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) PRISM-World-Lab/1.0 (local study)';
const ROOT = 'D:/PRISM-World-Lab/library/downloads/matrix-v2';
mkdirSync(ROOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SPEC = [
  { id: 'books', label: '精装书籍与书堆', queries: ['book', 'books stack', 'hardcover book', 'book stack'], must: /\b(books?|novel|hardcover|tome|textbook|booklet)\b/i, tags: ['book', 'books', 'book-stack'], forbid: /\b(girl|anime girl|woman|cyberpunk girl|bust|statue|character|helmet|weapon|room|storefront|shop)\b/i },
  { id: 'bed_bedding', label: '床架与亚麻床品褶皱', queries: ['bed', 'messy bed', 'bed with blanket', 'cozy bed'], must: /\b(bed|bedding|mattress|duvet|bedframe|bed frame|bunk bed)\b/i, tags: ['bed', 'bedding'], forbid: /dog bed|cat bed|flower bed|bedrock/i },
  { id: 'wardrobe', label: '衣柜与推拉柜体', queries: ['wardrobe', 'closet wardrobe', 'cabinet'], must: /\b(wardrobe|closet|armoire|cabinet|chest of drawers|cupboard)\b/i, tags: ['wardrobe', 'closet', 'cabinet'], forbid: /character|girl|knight|weapon/i },
  { id: 'armchair', label: '扶手单椅与木弯椅', queries: ['armchair', 'wooden armchair', 'wingback chair'], must: /\b(armchair|lounge chair|wingback|arm chair|accent chair|bergere|easy chair)\b/i, tags: ['armchair', 'chair'], forbid: /office chair|gaming chair|wheelchair|character|figure/i },
  { id: 'desk_lamp', label: '书桌面灯与台灯', queries: ['desk lamp', 'table lamp', 'banker lamp'], must: /\b(desk lamp|table lamp|lamp|reading lamp|banker)\b/i, tags: ['lamp', 'desklamp', 'table-lamp'], forbid: /lamppost|street lamp|lamprey|streetlight|girl|character|lighthouse/i },
  { id: 'pendant_lamp', label: '吊灯与玻璃灯罩', queries: ['pendant lamp', 'pendant light', 'chandelier', 'glass pendant'], must: /\b(pendant|chandelier|ceiling lamp|ceiling light|hanging lamp|hanging light|lantern ceiling)\b/i, tags: ['pendant-lamp', 'chandelier', 'pendant'], forbid: /character|girl|chandelier earring/i },
  { id: 'mug_cup', label: '水杯马克杯与茶具', queries: ['mug', 'ceramic mug', 'teacup', 'coffee mug'], must: /\b(mug|cup|teacup|coffee cup|teapot|kettle|mugs)\b/i, tags: ['mug', 'cup', 'teacup'], forbid: /character|girl|cuphead|trophy/i },
  { id: 'plant', label: '室内绿植与花盆', queries: ['potted plant', 'monstera', 'houseplant'], must: /\b(plant|monstera|potted|fern|bonsai|succulent|houseplant|pothos|ficus)\b/i, tags: ['plant', 'houseplant', 'monstera'], forbid: /power plant|industrial|zombie|factory/i },
  { id: 'rug', label: '圆形地毯与绒面织物', queries: ['round rug', 'carpet rug', 'fur rug'], must: /\b(rug|carpet|doormat|mat)\b/i, tags: ['rug', 'carpet'], forbid: /rugby|character|vehicle|car /i },
  { id: 'curtain', label: '窗帘纱帘褶皱', queries: ['curtain', 'curtains window', 'sheer curtain'], must: /\b(curtain|curtains|drapery|drapes|blind|blinds)\b/i, tags: ['curtain', 'curtains'], forbid: /stage curtain|character|concert|flag/i },
  { id: 'window', label: '拱形窗与窗框结构', queries: ['arched window', 'window frame', 'gothic window'], must: /\b(window|windows|windowframe|casement|arch window)\b/i, tags: ['window', 'window-frame'], forbid: /window sill cat|character|car window|windshield/i },
  { id: 'wall_art', label: '装饰画与相框', queries: ['picture frame', 'wall painting frame', 'photo frame'], must: /\b(frame|framed|painting|portrait frame|photo frame|picture frame|artwork)\b/i, tags: ['frame', 'picture-frame'], forbid: /window frame|door frame|eyeglasses|glasses|sunglasses|bicycle frame|character/i },
  { id: 'bookshelf', label: '书架与置物架', queries: ['bookshelf', 'bookcase', 'wooden bookshelf'], must: /\b(bookshelf|bookcase|bookshelves|shelf|shelving|etagere)\b/i, tags: ['bookshelf', 'bookcase'], forbid: /character|girl|weapon/i },
  { id: 'sculpture', label: '雕塑摆件与装饰艺术品', queries: ['abstract sculpture', 'ceramic sculpture', 'bust marble'], must: /\b(sculpture|statue|figurine|statuette|bust|ornament)\b/i, tags: ['sculpture', 'statue'], forbid: /character|cyber|weapon|anime girl/i },
  { id: 'perfume', label: '香水瓶与玻璃器皿', queries: ['perfume bottle', 'glass bottle', 'crystal decanter'], must: /\b(perfume|bottle|flacon|decanter|vial)\b/i, tags: ['perfume-bottle', 'perfume', 'bottle'], forbid: /wine rack|character|potions? character|bottlebrush/i },
  { id: 'clock', label: '钟表与怀表', queries: ['table clock', 'mantel clock', 'vintage clock'], must: /\b(clock|clocks|timepiece|pendulum clock|mantel clock|alarm clock)\b/i, tags: ['clock', 'mantel-clock'], forbid: /clock tower|character|watchtower/i },
  { id: 'pillow', label: '抱枕靠垫软包', queries: ['pillow', 'cushion', 'throw pillow'], must: /\b(pillow|pillows|cushion|cushions|bolster)\b/i, tags: ['pillow', 'cushion'], forbid: /character|girl|plushie|toy bear/i },
  { id: 'crystal', label: '水晶棱镜与发光晶体', queries: ['crystal', 'quartz crystal', 'glowing crystal'], must: /\b(crystal|crystals|quartz|gemstone|gem|prism|geode|amethyst)\b/i, tags: ['crystal', 'quartz', 'prism'], forbid: /crystal palace|crystalline entity character|character/i },
  { id: 'projector', label: '星盘投影灯与天文仪器', queries: ['planetarium', 'astrolabe', 'celestial globe', 'orrery'], must: /\b(planetarium|astrolabe|orrery|globe|telescope|celestial|armillary|astronomical|projector)\b/i, tags: ['planetarium', 'astrolabe', 'orrery', 'telescope'], forbid: /character|girl/i },
  { id: 'fireplace', label: '壁炉与炉火结构', queries: ['fireplace', 'modern fireplace', 'wood stove'], must: /\b(fireplace|hearth|wood stove|chimney fire|brazier|heater stove)\b/i, tags: ['fireplace', 'hearth'], forbid: /character|fireplace mascot|pokemon/i },
  { id: 'wind_chime', label: '风铃与悬吊铃饰', queries: ['wind chime', 'wind bell', 'chimes'], must: /\b(wind chime|windchime|wind bell|furin|chimes)\b/i, tags: ['wind-chime', 'windchime', 'chimes'], forbid: /character|bell character|animal crossing/i },
  { id: 'lantern', label: '灯笼与暖光提灯', queries: ['lantern', 'japanese lantern', 'paper lantern'], must: /\b(lantern|lanterns|lamp|chochin)\b/i, tags: ['lantern', 'lanterns'], forbid: /street lamp post|character|lantern fly/i },
  { id: 'bedside', label: '床头柜与边几', queries: ['nightstand', 'bedside table', 'side table'], must: /\b(nightstand|night stand|bedside table|side table|end table|bedside)\b/i, tags: ['nightstand', 'side-table', 'bedside-table'], forbid: /character|girl/i },
  { id: 'girl_character', label: '幻想少女角色服装与发型参考', queries: ['anime girl character', 'stylized girl character', 'fantasy girl'], must: /\b(girl|woman|female character|female character model|character girl|girl character)\b/i, tags: ['girl', 'female', 'character'], forbid: /street|city|room|car|weapon-only|mecha/i },
];

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}
async function dlImage(url, dest) {
  for (let a = 0; a < 3; a++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Referer: 'https://sketchfab.com/' } });
      if (!r.ok) throw new Error(String(r.status));
      const buf = Buffer.from(await r.arrayBuffer());
      mkdirSync(path.dirname(dest), { recursive: true });
      writeFileSync(dest, buf);
      return { bytes: buf.length, sha: createHash('sha256').update(buf).digest('hex') };
    } catch { await sleep(600 * (a + 1)); }
  }
  return null;
}
function matches(m, spec) {
  const title = m.name || '';
  const tagStr = (m.tags || []).map((t) => (t.name || '').toLowerCase()).join(' ');
  const catStr = (m.categories || []).map((c) => c.name || '').join(' ');
  const hay = `${title.toLowerCase()} ${tagStr}`;
  if (spec.forbid && spec.forbid.test(hay)) return false;
  return spec.must.test(title.toLowerCase()) || spec.must.test(tagStr) || spec.must.test(catStr.toLowerCase());
}

const master = [];
for (const [idx, spec] of SPEC.entries()) {
  const pool = new Map();
  const urls = [
    ...spec.queries.map((q) => `https://api.sketchfab.com/v3/search?type=models&sort_by=-likeCount&count=50&q=${encodeURIComponent(q)}`),
    ...spec.tags.map((t) => `https://api.sketchfab.com/v3/search?type=models&sort_by=-likeCount&count=50&tags=${encodeURIComponent(t)}`),
  ];
  for (const url of urls) {
    try {
      const j = await getJson(url);
      for (const m of j.results || []) {
        if (pool.has(m.uid)) continue;
        if (!matches(m, spec)) continue;
        pool.set(m.uid, m);
      }
    } catch {
      // ignore failed page and back off
    }
    await sleep(150);
    if (pool.size >= 40) break;
  }
  const sorted = [...pool.values()].sort((a, b) => (b.likeCount || 0) - (a.likeCount || 0));
  const dir = path.join(ROOT, spec.id);
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const saved = [];
  for (let i = 0; i < sorted.length && saved.length < 14; i += 4) {
    const chunk = sorted.slice(i, i + 4);
    const got = await Promise.all(chunk.map(async (m, j) => {
      const imgs = (m.thumbnails?.images || []).slice().sort((a, b) => (b.width || 0) - (a.width || 0));
      const pick = imgs.find((x) => (x.width || 0) >= 800) || imgs[0];
      if (!pick) return null;
      const dest = path.join(dir, `${String(i + j + 1).padStart(2, '0')}-${m.uid}.jpg`);
      const r = await dlImage(pick.url, dest);
      if (!r) return null;
      return {
        modelUid: m.uid, title: m.name, author: m.user?.username || m.user?.displayName || '',
        likes: m.likeCount || 0, views: m.viewCount || 0, downloadableModel: !!m.isDownloadable,
        viewerUrl: m.viewerUrl || `https://sketchfab.com/3d-models/${m.slug}-${m.uid}`,
        license: m.license?.label || '默认保留全部权利（仅本地参考学习）', licenseUrl: m.license?.url || '',
        tags: (m.tags || []).slice(0, 8).map((t) => t.name || t), localThumbPath: dest, sha256: r.sha, bytes: r.bytes,
        usage: '仅本地审美与建模结构研究参考，不上传网站、不二次分发',
      };
    }));
    for (const g of got) if (g) saved.push(g);
  }
  saved.sort((a, b) => b.likes - a.likes);
  master.push({ categoryId: spec.id, label: spec.label, filterMustRegex: String(spec.must), filterForbidRegex: spec.forbid ? String(spec.forbid) : null, count: saved.length, maxLikes: saved[0]?.likes || 0, minLikes: saved[saved.length - 1]?.likes || 0, items: saved });
  console.log(`[${idx + 1}/24] ${spec.id} count=${saved.length} maxLikes=${saved[0]?.likes || 0} minLikes=${saved[saved.length - 1]?.likes || 0}`);
}
writeFileSync('docs/world-lab/material-matrix-sketchfab.json', JSON.stringify({
  version: 2, strictFilterApplied: true, source: 'Sketchfab v3 public search API sorted by -likeCount, strict title/tag whitelist + blacklist filter',
  note: '所有条目均经关键词白名单与黑名单过滤；缩略图仅供本地研究学习与建模结构参考，不上传网站、不进 Git。',
  generatedAt: new Date().toISOString(), categoryCount: master.length, totalReferences: master.reduce((s, c) => s + c.count, 0),
  categoriesWithAtLeast10: master.filter((c) => c.count >= 10).length, categories: master,
}, null, 2));
console.log('STRICT MATRIX DONE >=10:', master.filter((c) => c.count >= 10).length, '/ 24 total:', master.reduce((s, c) => s + c.count, 0));
