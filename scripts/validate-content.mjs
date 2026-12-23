/**
 * Validate PRISM v4 content JSON before build.
 * Usage: node scripts/validate-content.mjs [--strict]
 * Set ALLOW_PLACEHOLDERS=false (or --strict) to fail on placeholder markers for production.
 */
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8'));
const publicPath = (rootRel) => path.join(ROOT, 'public', rootRel.replace(/^\//, ''));
const allowPlaceholders = !(process.argv.includes('--strict') || process.env.ALLOW_PLACEHOLDERS === 'false');
const errors = [];
const PLACEHOLDER_RE = /[[\]【】]|\bYYYY\b|example\.com|example\.org/i;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function checkLocalized(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    errors.push(`${label}: must be { en, zh } object`);
    return;
  }
  for (const locale of ['en', 'zh']) {
    if (typeof value[locale] !== 'string' || value[locale].trim().length === 0) {
      errors.push(`${label}.${locale}: must be a non-empty string`);
    } else if (!allowPlaceholders && PLACEHOLDER_RE.test(value[locale])) {
      errors.push(`${label}.${locale}: placeholder marker still present (${value[locale].slice(0, 48)})`);
    }
  }
}

function checkString(value, label, required = true) {
  if (typeof value !== 'string' || (required && value.trim().length === 0)) {
    errors.push(`${label}: must be a non-empty string`);
    return;
  }
  if (!allowPlaceholders && PLACEHOLDER_RE.test(value)) errors.push(`${label}: placeholder marker still present`);
}

function checkFile(rootRel, label, minBytes = 1) {
  const file = publicPath(rootRel);
  if (!existsSync(file)) {
    errors.push(`${label}: missing public file ${rootRel}`);
    return;
  }
  if (statSync(file).size < minBytes) errors.push(`${label}: file ${rootRel} is unexpectedly small`);
}

const site = read('src/content/site.json');
const works = read('src/content/works.json');
const about = read('src/content/about.json');
const archive = read('src/content/archive.json');
const collections = read('src/content/collections.json');
const collaborate = read('src/content/collaborate.json');
const ui = read('src/content/ui.json');
const collectionIds = ['product', 'web', 'brand', 'motion'];

/* site */
for (const key of ['title', 'description']) checkLocalized(site.seo?.[key], `site.seo.${key}`);
for (const key of ['name', 'role', 'positioning', 'availability', 'location', 'status']) {
  checkLocalized(site.profile?.[key], `site.profile.${key}`);
}
if (typeof site.profile?.timezone !== 'string' || !site.profile.timezone) errors.push('site.profile.timezone missing');
if (!site.profile?.avatar || !existsSync(publicPath(site.profile.avatar))) errors.push('site.profile.avatar missing');
if (site.profile?.avatarAlt) checkLocalized(site.profile.avatarAlt, 'site.profile.avatarAlt'); else errors.push('site.profile.avatarAlt missing');
for (const key of ['kicker', 'lead', 'primaryCta', 'secondaryCta']) checkLocalized(site.hero?.[key], `site.hero.${key}`);
if (!Array.isArray(site.proof) || site.proof.length < 3) errors.push('site.proof: at least 3 items required');
else site.proof.forEach((p, i) => { checkString(p.value, `site.proof[${i}].value`); checkLocalized(p.label, `site.proof[${i}].label`); });
if (!Array.isArray(site.capabilitiesTeaser) || site.capabilitiesTeaser.length !== 3) errors.push('site.capabilitiesTeaser: exactly 3 pillars expected');
else site.capabilitiesTeaser.forEach((c, i) => { checkLocalized(c.title, `caps[${i}].title`); checkLocalized(c.desc, `caps[${i}].desc`); if (!c.href?.startsWith('/')) errors.push(`caps[${i}].href must be root-relative`); });
if (!Array.isArray(site.nav) || site.nav.length !== 3) errors.push('site.nav: expected Work/Archive/About');
const contact = site.contact ?? {};
for (const key of ['eyebrow', 'title', 'lead', 'responseTime']) checkLocalized(contact[key], `site.contact.${key}`);
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email ?? '')) errors.push('site.contact.email invalid');
if (!contact.cvUrl || !existsSync(publicPath(contact.cvUrl))) errors.push(`site.contact.cvUrl missing: ${contact.cvUrl}`);
const allowedTopics = ['work', 'project', 'hello', 'press'];
if (!Array.isArray(contact.topics) || contact.topics.length !== 4 || !allowedTopics.every((id, i) => contact.topics[i]?.id === id)) errors.push('site.contact.topics must be work/project/hello/press');
else contact.topics.forEach((t, i) => { if (!t.zh || !t.en) errors.push(`site.contact.topics[${i}] needs zh/en`); });
if (!Array.isArray(contact.socials) || contact.socials.length < 3) errors.push('site.contact.socials: at least 3 entries');
else contact.socials.forEach((s, i) => { checkLocalized(s.label, `social[${i}].label`); if (!s.url) errors.push(`social[${i}].url missing`); });
for (const key of ['statement', 'colophon']) checkLocalized(site.footer?.[key], `site.footer.${key}`);

/* works */
if (!allowPlaceholders) { /* covered per field below */ }
const worksItems = works.items ?? [];
const categories = ['product', 'web', 'brand', 'motion'];
if (!Array.isArray(works.categories) || works.categories.map((c) => c.id).join(',') !== ['all', ...categories].join(',')) errors.push('works.categories must be all/product/web/brand/motion');
if (worksItems.length !== 6) errors.push('works.items: expected 6 items');
const slugs = new Set();
const featured = worksItems.filter((w) => w.featured === true);
if (featured.length !== 3) errors.push(`works.featured: expected exactly 3, got ${featured.length}`);
const tierCounts = worksItems.reduce((acc, w) => { acc[w.tier] = (acc[w.tier] ?? 0) + 1; return acc; }, {});
if (tierCounts.flagship !== 3 || tierCounts.compact !== 3) errors.push(`works.tier: expected 3 flagship + 3 compact, got ${JSON.stringify(tierCounts)}`);
const orders = new Set();
for (const work of worksItems) {
  const id = work.id || work.slug || 'unknown';
  if (!work.id || !work.slug || !SLUG_RE.test(work.slug)) errors.push(`${id}: slug must be lowercase kebab-case`);
  if (slugs.has(work.slug)) errors.push(`${id}: duplicate slug`);
  slugs.add(work.slug);
  if (orders.has(work.order)) errors.push(`${id}: duplicate order`);
  orders.add(work.order);
  if (!['flagship', 'compact'].includes(work.tier)) errors.push(`${id}: invalid tier`);
  if (!categories.includes(work.category)) errors.push(`${id}: invalid category`);
  for (const key of ['title', 'headline', 'summary', 'role', 'timeline']) checkLocalized(work[key], `${id}.${key}`);
  if (work.team) checkLocalized(work.team, `${id}.team`);
  if (!Array.isArray(work.stack) || work.stack.length < 2) errors.push(`${id}: stack needs at least 2 items`);
  if (!Array.isArray(work.metrics) || work.metrics.length < 1) errors.push(`${id}: metrics required`);
  else work.metrics.forEach((m, i) => { checkString(m.value, `${id}.metrics[${i}].value`); checkLocalized(m.label, `${id}.metrics[${i}].label`); if (m.note) checkLocalized(m.note, `${id}.metrics[${i}].note`); });
  checkFile(work.cover?.src, `${id}.cover`, 800);
  if (!work.cover?.alt || !work.cover?.width || !work.cover?.height) errors.push(`${id}.cover: src/alt/width/height required`);
  else checkLocalized(work.cover.alt, `${id}.cover.alt`);
  if (!Array.isArray(work.links) || work.links.length < 1) errors.push(`${id}.links: at least one link`);
  else work.links.forEach((l, i) => {
    checkLocalized(l.label, `${id}.links[${i}].label`);
    if (!['live', 'source', 'press'].includes(l.kind)) errors.push(`${id}.links[${i}].kind invalid`);
    if (!allowPlaceholders && l.placeholder) errors.push(`${id}.links[${i}]: placeholder link still flagged`);
    if (!allowPlaceholders && /example\.com/i.test(l.url ?? '')) errors.push(`${id}.links[${i}]: placeholder URL still present`);
    if (!/^https?:\/\//.test(l.url ?? '')) errors.push(`${id}.links[${i}].url must be http(s)`);
  });
  const sections = work.sections ?? {};
  for (const key of ['problem', 'constraints', 'outcome', 'outcomeNote', 'reflection']) checkLocalized(sections[key], `${id}.sections.${key}`);
  if (!Array.isArray(sections.decisions) || sections.decisions.length < (work.tier === 'flagship' ? 3 : 1)) errors.push(`${id}.sections.decisions: flagship needs 3, compact needs 1`);
  else sections.decisions.forEach((d, i) => ['title', 'tension', 'decision', 'why', 'evidence'].forEach((k) => checkLocalized(d[k], `${id}.decisions[${i}].${k}`)));
  for (const key of ['title', 'description']) checkLocalized(work.seo?.[key], `${id}.seo.${key}`);
  checkFile(work.seo?.ogImage, `${id}.seo.ogImage`, 5000);
}

/* about */
for (const key of ['eyebrow', 'title', 'lead', 'peopleLine', 'offClock', 'cvNote']) checkLocalized(about[key], `about.${key}`);
if (!Array.isArray(about.story) || about.story.length < 2) errors.push('about.story: at least 2 paragraphs');
else about.story.forEach((p, i) => checkLocalized(p, `about.story[${i}]`));
if (!Array.isArray(about.principles) || about.principles.length < 3) errors.push('about.principles: at least 3');
else about.principles.forEach((p, i) => { checkLocalized(p.title, `principles[${i}].title`); checkLocalized(p.desc, `principles[${i}].desc`); checkLocalized(p.evidence?.label, `principles[${i}].evidence.label`); if (!p.evidence?.href?.startsWith('/')) errors.push(`principles[${i}].evidence.href must be root-relative`); });
if (!Array.isArray(about.capabilities) || about.capabilities.length !== 3) errors.push('about.capabilities: exactly 3 groups');
else about.capabilities.forEach((g, i) => { checkLocalized(g.title, `capabilities[${i}].title`); checkLocalized(g.summary, `capabilities[${i}].summary`); if (!Array.isArray(g.items) || g.items.length < 3) errors.push(`capabilities[${i}].items: at least 3`); else g.items.forEach((it, j) => { checkLocalized(it.name, `capabilities[${i}].items[${j}].name`); checkLocalized(it.level, `capabilities[${i}].items[${j}].level`); checkLocalized(it.evidence, `capabilities[${i}].items[${j}].evidence`); }); });
if (!Array.isArray(about.experience) || about.experience.length !== 4) errors.push('about.experience: expected 4 roles');
else about.experience.forEach((e, i) => { checkString(e.period, `experience[${i}].period`); for (const k of ['role', 'org', 'location', 'desc']) checkLocalized(e[k], `experience[${i}].${k}`); if (!Array.isArray(e.points) || e.points.length < 2) errors.push(`experience[${i}].points need 2+`); else e.points.forEach((p, j) => checkLocalized(p, `experience[${i}].points[${j}]`)); if (!Array.isArray(e.tags) || e.tags.length < 2) errors.push(`experience[${i}].tags need 2+`); });
if (!Array.isArray(about.education) || about.education.length !== 2) errors.push('about.education: expected 2');
else about.education.forEach((e, i) => { checkString(e.period, `education[${i}].period`); for (const k of ['title', 'org', 'note']) checkLocalized(e[k], `education[${i}].${k}`); });
if (!Array.isArray(about.recognition) || about.recognition.length !== 9) errors.push('about.recognition: expected 9 (1 featured + 8)');
else {
  const ids = new Set();
  about.recognition.forEach((r, i) => { if (ids.has(r.id)) errors.push(`recognition[${i}]: duplicate id`); ids.add(r.id); if (!['award', 'milestone', 'published'].includes(r.type)) errors.push(`recognition[${i}].type invalid`); checkString(r.year, `recognition[${i}].year`); for (const k of ['title', 'org', 'project', 'note']) checkLocalized(r[k], `recognition[${i}].${k}`); });
}
if (!about.now || !Array.isArray(about.now.items) || about.now.items.length < 3) errors.push('about.now.items: at least 3');
else { checkLocalized(about.now.title, 'about.now.title'); about.now.items.forEach((p, i) => checkLocalized(p, `about.now.items[${i}]`)); }

/* archive */
checkLocalized(archive.intro, 'archive.intro');
const expectedArchive = { images: 4, motion: 2, ip: 2 };
const expectedRatios = { images: '4 / 5', motion: '16 / 9', ip: '1 / 1' };
const archiveIdsAll = new Set();
if (!Array.isArray(archive.categories) || archive.categories.map((c) => c.id).join(',') !== 'images,motion,ip') {
  errors.push('archive.categories must be images/motion/ip');
} else {
  archive.categories.forEach((cat) => {
    if (cat.items?.length !== expectedArchive[cat.id]) errors.push(`archive.${cat.id}: expected ${expectedArchive[cat.id]} items`);
    if (cat.ratio !== expectedRatios[cat.id]) errors.push(`archive.${cat.id}: ratio should be ${expectedRatios[cat.id]}`);
    checkLocalized(cat.title, `archive.${cat.id}.title`);
    checkLocalized(cat.subtitle, `archive.${cat.id}.subtitle`);
    const ids = new Set();
    (cat.items ?? []).forEach((it, i) => {
      if (ids.has(it.id)) errors.push(`archive.${cat.id}[${i}]: duplicate id`);
      ids.add(it.id);
      archiveIdsAll.add(it.id);
      const kind = cat.id === 'motion' ? 'video' : cat.id === 'ip' ? 'ip' : 'image';
      if (it.kind !== kind) errors.push(`archive.${it.id}: kind should be ${kind}`);
      for (const k of ['title', 'alt', 'medium', 'note']) checkLocalized(it[k], `archive.${it.id}.${k}`);
      if (!collectionIds.includes(it.collection)) errors.push(`archive.${it.id}.collection: must be product/web/brand/motion`);
      checkString(it.added, `archive.${it.id}.added`);
      for (const k of ['tools', 'provenance', 'license']) checkLocalized(it[k], `archive.${it.id}.${k}`);
      if (!it.width || !it.height) errors.push(`archive.${it.id}: width/height required`);
      checkFile(it.src, `archive.${it.id}.src`, 800);
      if (it.kind === 'video') {
        checkFile(it.poster, `archive.${it.id}.poster`, 800);
        if (!/^\d{2}:\d{2}$/.test(it.duration ?? '')) errors.push(`archive.${it.id}.duration should be mm:ss`);
      }
      if (it.kind === 'ip' && (!Array.isArray(it.palette) || it.palette.length !== 4)) errors.push(`archive.${it.id}.palette: 4 colours expected`);
      if (!Array.isArray(it.tags) || it.tags.length < 2) errors.push(`archive.${it.id}.tags: 2+ expected`);
    });
  });
}

/* collections (field hubs) */
if (!collections || typeof collections !== 'object') errors.push('collections.json: must be an object');
else {
  checkLocalized(collections.intro, 'collections.intro');
  if (!Array.isArray(collections.items) || collections.items.length !== 4) errors.push('collections.items: expected 4 field collections');
  else {
    const ids = new Set();
    const indexes = new Set();
    const referenced = new Set();
    collections.items.forEach((item, i) => {
      if (!collectionIds.includes(item.id)) errors.push(`collections[${i}].id: must be one of product/web/brand/motion`);
      if (ids.has(item.id)) errors.push(`collections[${i}].id: duplicate`);
      ids.add(item.id);
      if (!/^\d{2}$/.test(item.index ?? '')) errors.push(`collections[${i}].index: two digits required`);
      if (indexes.has(item.index)) errors.push(`collections[${i}].index: duplicate`);
      indexes.add(item.index);
      for (const k of ['title', 'summary', 'lead']) checkLocalized(item[k], `collections[${item.id}].${k}`);
      if (!Array.isArray(item.archiveIds) || item.archiveIds.length < 1) errors.push(`collections[${item.id}].archiveIds: at least one archive asset required`);
      else item.archiveIds.forEach((archiveId, j) => {
        if (!archiveIdsAll.has(archiveId)) errors.push(`collections[${item.id}].archiveIds[${j}]: unknown archive id ${archiveId}`);
        const inCollection = archive?.categories?.some?.((cat) => cat.items.some((it) => it.id === archiveId && it.collection === item.id));
        if (!inCollection) errors.push(`collections[${item.id}].archiveIds[${j}]: ${archiveId} must carry collection=${item.id}`);
        referenced.add(archiveId);
      });
    });
    if (collectionIds.some((id) => !ids.has(id))) errors.push('collections.items: must cover all four work categories');
    for (const archiveId of archiveIdsAll) if (!referenced.has(archiveId)) errors.push(`archive.${archiveId}: not referenced by a field collection`);
    // each archive item's collection must reference it from collections.archiveIds (caught above), and each category has works
    if (!Array.isArray(worksItems) || !collectionIds.every((id) => worksItems.some((w) => w.category === id))) errors.push('collections: every work category must have at least one work');
  }
}

/* collaborate (services / collaboration page) */
if (!collaborate || typeof collaborate !== 'object') errors.push('collaborate.json: must be an object');
else {
  for (const key of ['eyebrow', 'title', 'lead', 'status', 'prepareTitle', 'prepareLead', 'ctaTitle', 'ctaLead', 'ctaNote']) {
    checkLocalized(collaborate[key], `collaborate.${key}`);
  }
  const listCheck = (key, length, fields) => {
    if (!Array.isArray(collaborate[key]) || collaborate[key].length !== length) {
      errors.push(`collaborate.${key}: expected ${length} items`);
      return;
    }
    const ids = new Set();
    collaborate[key].forEach((entry, i) => {
      if (entry.id !== undefined) {
        if (!entry.id || ids.has(entry.id)) errors.push(`collaborate.${key}[${i}].id: missing or duplicate`);
        ids.add(entry.id);
      }
      if (entry.index !== undefined && !/^\d{2}$/.test(entry.index)) errors.push(`collaborate.${key}[${i}].index: two digits required`);
      for (const field of fields) {
        if (Array.isArray(entry[field])) entry[field].forEach((line, j) => checkLocalized(line, `collaborate.${key}[${i}].${field}[${j}]`));
        else checkLocalized(entry[field], `collaborate.${key}[${i}].${field}`);
      }
    });
  };
  if (!Array.isArray(collaborate.engagements) || collaborate.engagements.length !== 4) errors.push('collaborate.engagements: expected 4 items');
  else {
    const ids = new Set();
    collaborate.engagements.forEach((entry, i) => {
      if (!entry.id || ids.has(entry.id)) errors.push(`collaborate.engagements[${i}].id: missing or duplicate`);
      ids.add(entry.id);
      if (!/^\d{2}$/.test(entry.index ?? '')) errors.push(`collaborate.engagements[${i}].index: two digits required`);
      for (const field of ['title', 'summary', 'output']) checkLocalized(entry[field], `collaborate.engagements[${i}].${field}`);
    });
  }
  listCheck('process', 4, ['title', 'desc']);
  if (!Array.isArray(collaborate.checklist) || collaborate.checklist.length !== 4) errors.push('collaborate.checklist: expected 4 items');
  else collaborate.checklist.forEach((item, i) => checkLocalized(item, `collaborate.checklist[${i}]`));
  listCheck('faqs', 4, ['question', 'answer']);
}

/* UI dictionary parity */
const flatten = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([key, value]) => {
    const next = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) return flatten(value, next);
    return [[next, value]];
  });
const flatEn = new Map(flatten(ui.en));
const flatZh = new Map(flatten(ui.zh));
if ([...flatEn.keys()].sort().join('|') !== [...flatZh.keys()].sort().join('|')) {
  errors.push('ui.json: en/zh key trees differ');
} else {
  for (const [key, value] of flatEn) {
    const other = flatZh.get(key);
    const checkOne = (entry, label) => {
      if (typeof entry === 'string') {
        if (!entry.trim()) errors.push(`ui ${label}.${key}: empty string`);
        else if (!allowPlaceholders && PLACEHOLDER_RE.test(entry)) errors.push(`ui ${label}.${key}: placeholder marker present`);
      } else if (Array.isArray(entry)) {
        if (!entry.length) errors.push(`ui ${label}.${key}: empty array`);
        entry.forEach((item, i) => {
          if (typeof item !== 'string' || !item.trim()) errors.push(`ui ${label}.${key}[${i}]: empty`);
          else if (!allowPlaceholders && PLACEHOLDER_RE.test(item)) errors.push(`ui ${label}.${key}[${i}]: placeholder marker present`);
        });
      }
    };
    checkOne(value, 'en');
    checkOne(other, 'zh');
  }
}

/* fonts + key static assets */
for (const [font, minBytes] of [['src/assets/fonts/noto-sans-sc-var.woff2', 50_000], ['src/assets/fonts/noto-serif-sc-accents.woff2', 8_000]]) {
  const fontFile = path.join(ROOT, font);
  if (!existsSync(fontFile) || statSync(fontFile).size < minBytes) errors.push(`font missing or too small: ${font}`);
}
if (!existsSync(path.join(ROOT, 'src/assets/textures/grain-160.png'))) errors.push('missing paper grain tile src/assets/textures/grain-160.png');

if (errors.length) {
  console.error(`Content validation failed (${errors.length} issue${errors.length === 1 ? '' : 's'}):`);
  errors.slice(0, 60).forEach((e) => console.error(` - ${e}`));
  if (errors.length > 60) console.error(` ... and ${errors.length - 60} more`);
  process.exit(1);
}
console.log(`Content OK: ${worksItems.length} works (3 flagship, 3 compact), ${about.recognition.length} recognition entries, 8 archive items, ${collections?.items?.length ?? 0} field collections, ${collaborate?.engagements?.length ?? 0} collaboration types, ${flatEn.size} UI strings, placeholders ${allowPlaceholders ? 'allowed (template)' : 'forbidden (strict)'}`);
