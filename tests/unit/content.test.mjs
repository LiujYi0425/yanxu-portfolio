import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8'));
const publicFile = (urlPath) => path.join(ROOT, 'public', urlPath.replace(/^\//, ''));
const ACCENTS = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'];
const EFFECTS = ['bloom', 'focus', 'ripple', 'spring', 'slide', 'flow'];

const site = read('src/content/site.json');
const works = read('src/content/works.json');
const achievements = read('src/content/achievements.json');
const resume = read('src/content/resume.json');
const assets = read('src/content/assets.json');
const ui = read('src/content/ui.json');

function assertLocalized(value, label) {
  assert.ok(value && typeof value === 'object', `${label} must be an object`);
  for (const locale of ['zh', 'en']) {
    assert.ok(typeof value[locale] === 'string' && value[locale].trim().length > 0, `${label}.${locale} must be non-empty`);
  }
}

function assertPlaceholder(value, label) {
  assertLocalized(value, label);
  for (const locale of ['zh', 'en']) {
    assert.ok(/[[\]【】]|YYYY|example/.test(value[locale]), `${label}.${locale} should be an obvious placeholder: ${value[locale]}`);
  }
}

function svgViewBox(relPath) {
  const file = publicFile(relPath);
  assert.ok(existsSync(file), `missing public asset: ${relPath}`);
  const head = readFileSync(file, 'utf8').slice(0, 300);
  const match = head.match(/viewBox="([^"]+)"/);
  assert.ok(match, `${relPath} has no viewBox`);
  return match[1];
}

function assertSvgArt(relPath, viewBox, { allowText = false } = {}) {
  const file = publicFile(relPath);
  assert.ok(existsSync(file), `missing public asset: ${relPath}`);
  assert.ok(statSync(file).size > 1000, `${relPath} looks empty`);
  assert.equal(svgViewBox(relPath), viewBox, `${relPath} should use viewBox ${viewBox}`);
  const body = readFileSync(file, 'utf8');
  assert.ok(!/<image\b/i.test(body), `${relPath} should not embed raster/AI images`);
  if (!allowText) assert.ok(!/<text\b/i.test(body), `${relPath} should not bake UI text into artwork`);
}

test('site: PRISM light template, seven visible chapters and placeholder copy', () => {
  assert.equal(site.brand.mark, 'PRISM');
  assertPlaceholder(site.brand.name, 'brand.name');
  assertPlaceholder(site.hero.titleName, 'hero.titleName');
  assertPlaceholder(site.hero.kicker, 'hero.kicker');
  assertPlaceholder(site.hero.lead, 'hero.lead');
  assert.deepEqual(site.nav.map((n) => n.id), ['home', 'work', 'honors', 'about', 'journey', 'vault', 'contact']);
  for (const item of site.nav) {
    assert.ok(item.zh.trim() && item.en.trim());
  }
  assert.equal(site.ticker.length, 6);
  for (const item of site.ticker) assertPlaceholder(item, 'ticker item');
  assert.equal(site.hero.floatingTags.length, 3);
  assert.equal(site.hero.statusChip.zh, '[ 状态占位 ]');
  assert.equal(site.about.skills.length, 6);
  assert.deepEqual(site.about.skills.map((skill) => skill.accent), ACCENTS.slice(0, 6));
  for (const skill of site.about.skills) {
    assertPlaceholder(skill.title, `${skill.id}.title`);
    assertPlaceholder(skill.desc, `${skill.id}.desc`);
    assert.ok(skill.tags.length >= 2);
  }
  assert.equal(site.about.paragraphs.length, 2);
  assertPlaceholder(site.about.paragraphs[0], 'about paragraph');
  assertSvgArt(site.about.avatar, '0 0 700 700');
  assert.equal(site.contact.topics.length, 4);
  assert.deepEqual(site.contact.topics.map((t) => t.id), ['work', 'project', 'hello', 'press']);
  assert.match(site.contact.email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  assert.match(site.contact.email, /example\.com$/);
  assert.ok(site.contact.socials.length >= 3);
  for (const social of site.contact.socials) {
    assert.equal(social.placeholder, true, 'demo social links must be flagged placeholder');
    assert.ok(social.url.startsWith('https://example.com/'), 'demo social url must be an example.com placeholder');
  }
  assertPlaceholder(site.footer.statement, 'footer.statement');
});

test('works: six placeholder case studies with bloom/focus/ripple/spring/slide/flow effects', () => {
  assert.equal(works.items.length, 6);
  assert.deepEqual(works.categories.map((c) => c.id), ['all', 'product', 'web', 'brand', 'motion']);
  assert.equal(new Set(works.items.map((item) => item.id)).size, 6);
  assert.deepEqual([...new Set(works.items.map((item) => item.accent))].sort(), ACCENTS.slice(0, 6));
  assert.deepEqual(works.items.map((item) => item.effect), EFFECTS);
  for (const work of works.items) {
    assert.ok(works.categories.some((category) => category.id === work.category && category.id !== 'all'));
    assert.ok(['wide', 'narrow'].includes(work.span));
    assert.match(work.index, /^\d{2}$/);
    for (const key of ['title', 'subtitle', 'summary', 'coverAlt', 'role', 'challenge', 'approach', 'outcome']) {
      assertPlaceholder(work[key], `${work.id}.${key}`);
    }
    assert.equal(work.timeline.zh, '[ 起止时间 · 周期 ]');
    assert.equal(work.year, '[ YYYY ]');
    assert.ok(work.tags.length >= 3);
    assert.equal(work.metrics.length, 2);
    for (const metric of work.metrics) {
      assert.equal(metric.value, '[ 数据 ]');
      assertPlaceholder(metric.label, `${work.id}.metric.label`);
    }
    assertSvgArt(work.cover, '0 0 1200 900');
    assert.ok(work.links.length >= 1);
    for (const link of work.links) {
      assert.ok(link.url.startsWith('https://example.com/'), 'work link must be an example.com placeholder');
      assert.equal(link.placeholder, true);
    }
  }
  assert.ok(works.items.some((w) => w.span === 'wide'));
  assert.ok(works.items.some((w) => w.span === 'narrow'));
});

test('achievements: featured honor plus eight fully-visible ledger entries cycling a1–a7', () => {
  assert.equal(achievements.featured.accent, 'a1');
  assertPlaceholder(achievements.featured.badge, 'featured.badge');
  assertPlaceholder(achievements.featured.title, 'featured.title');
  assertPlaceholder(achievements.featured.desc, 'featured.desc');
  assert.equal(achievements.featured.year, '[ YYYY ]');
  assert.equal(achievements.items.length, 8);
  const ids = new Set();
  const counts = { award: 0, milestone: 0, published: 0 };
  for (const item of achievements.items) {
    assert.ok(!ids.has(item.id));
    ids.add(item.id);
    assert.ok(ACCENTS.includes(item.accent));
    counts[item.type] += 1;
    assert.equal(item.year, '[ YYYY ]');
    for (const key of ['title', 'org', 'project', 'note']) assertPlaceholder(item[key], `${item.id}.${key}`);
  }
  assert.deepEqual(counts, { award: 4, milestone: 2, published: 2 });
  assert.deepEqual(achievements.items.map((item) => item.accent), ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a1']);
});

test('resume: placeholder experience, education and toolkit that print as a CV', () => {
  assertPlaceholder(resume.summary, 'resume.summary');
  assert.equal(resume.experiences.length, 4);
  assert.deepEqual(resume.experiences.map((exp) => exp.accent), ['a1', 'a2', 'a3', 'a4']);
  for (const exp of resume.experiences) {
    assert.equal(exp.period, '[ 起止时间 ]');
    for (const key of ['role', 'org', 'location', 'desc']) assertPlaceholder(exp[key], `exp.${key}`);
    assert.ok(exp.points.length >= 2);
    exp.points.forEach((point, i) => assertPlaceholder(point, `exp.point.${i}`));
    assert.ok(exp.tags.length >= 2);
  }
  assert.equal(resume.education.length, 2);
  for (const edu of resume.education) {
    for (const key of ['title', 'org', 'note']) assertPlaceholder(edu[key], `edu.${key}`);
  }
  assert.equal(resume.toolkit.length, 4);
  for (const group of resume.toolkit) {
    assertPlaceholder(group.group, 'toolkit.group');
    assert.ok(group.items.length >= 3);
  }
});

test('archive: three visible asset categories with correct aspect ratios and local files', () => {
  assert.equal(assets.categories.length, 3);
  assert.deepEqual(assets.categories.map((c) => c.id), ['images', 'motion', 'ip']);
  const expected = {
    images: { count: 4, ratio: '4 / 5', viewBox: '0 0 800 1000', kind: 'image' },
    motion: { count: 2, ratio: '16 / 9', viewBox: '0 0 1280 720', kind: 'video' },
    ip: { count: 2, ratio: '1 / 1', viewBox: '0 0 800 800', kind: 'ip' },
  };
  const allIds = new Set();
  for (const category of assets.categories) {
    const spec = expected[category.id];
    assert.equal(category.items.length, spec.count, `${category.id} placeholder count`);
    assert.equal(category.ratio, spec.ratio);
    assert.ok(ACCENTS.includes(category.accent));
    assertLocalized(category.title, `${category.id}.title`);
    assertPlaceholder(category.subtitle, `${category.id}.subtitle`);
    for (const item of category.items) {
      assert.ok(!allIds.has(item.id));
      allIds.add(item.id);
      assert.equal(item.kind, spec.kind);
      assertPlaceholder(item.title, `${item.id}.title`);
      assertPlaceholder(item.alt, `${item.id}.alt`);
      assertPlaceholder(item.note, `${item.id}.note`);
      assert.equal(item.year, '[ YYYY ]');
      assert.ok(item.tags.length >= 2);
      if (item.kind === 'video') {
        assertSvgArt(item.poster, spec.viewBox);
        assert.ok(existsSync(publicFile(item.src)), `${item.id}: missing video`);
        assert.ok(statSync(publicFile(item.src)).size > 20_000, `${item.id}: video too small`);
        assert.match(item.duration, /^\d{2}:\d{2}$/);
      } else {
        assertSvgArt(item.src, spec.viewBox);
        if (item.kind === 'ip') {
          assert.equal(item.palette.length, 4);
          for (const hex of item.palette) assert.match(hex, /^#[0-9a-fA-F]{6}$/);
        }
      }
    }
  }
});

test('ui dictionary: zh/en key parity, accent glyphs, cookie prefs and non-empty strings', () => {
  const flatten = (obj, prefix = '') =>
    Object.entries(obj).flatMap(([key, value]) => {
      const next = prefix ? `${prefix}.${key}` : key;
      if (Array.isArray(value)) return [[next, value]];
      if (value && typeof value === 'object') return flatten(value, next);
      return [[next, value]];
    });
  const zh = new Map(flatten(ui.zh));
  const en = new Map(flatten(ui.en));
  assert.deepEqual([...zh.keys()].sort(), [...en.keys()].sort(), 'zh/en keys must match');
  for (const [key, value] of zh) {
    if (Array.isArray(value)) {
      assert.ok(value.length > 0, `${key} should not be empty`);
      for (const entry of value) assert.ok(typeof entry === 'string' && entry.trim(), `${key} contains an empty string`);
    } else {
      assert.ok(typeof value === 'string' && value.trim(), `zh.${key} is empty`);
    }
    const counterpart = en.get(key);
    if (Array.isArray(counterpart)) {
      for (const entry of counterpart) assert.ok(typeof entry === 'string' && entry.trim(), `en.${key} empty`);
    } else {
      assert.ok(typeof counterpart === 'string' && counterpart.trim(), `en.${key} is empty`);
    }
  }
  assert.equal(ui.zh.privacy.body.length, 4);
  assert.equal(ui.en.privacy.body.length, 4);
  assert.ok(ui.zh.cookie.text.includes('Cookie'));
  for (const key of ['folio', 'work', 'honors', 'about', 'journey', 'vault', 'contact', 'cookie', 'footer']) {
    assert.ok(ui.zh.accents[key]?.trim(), `zh accents.${key}`);
    assert.ok(ui.en.accents[key]?.trim(), `en accents.${key}`);
  }
  for (const mood of ['oat', 'porcelain', 'clay']) {
    assert.ok(ui.en.mood[mood]?.trim() && ui.zh.mood[mood]?.trim());
  }
  for (const key of ['customize', 'prefsTitle', 'prefsBody', 'prefsEssential', 'prefsLocal', 'prefsNoTrack', 'collapse']) {
    assert.ok(ui.en.cookie[key]?.trim() && ui.zh.cookie[key]?.trim(), `cookie.${key}`);
  }
});

test('public assets: light PRISM icons, OG, manifest, sitemap and both font subsets', () => {
  assert.ok(existsSync(publicFile('/favicon.svg')));
  assert.ok(statSync(publicFile('/og-cover.png')).size > 10_000);
  assertSvgArt('/og-cover.svg', '0 0 1200 630', { allowText: true });
  for (const icon of ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png']) {
    assert.ok(existsSync(publicFile(icon)), `missing ${icon}`);
  }
  const manifest = read('public/site.webmanifest');
  assert.equal(manifest.short_name, 'PRISM');
  assert.equal(manifest.theme_color, '#F3EEE5');
  assert.ok(manifest.icons.length >= 2);
  assert.ok(readFileSync(publicFile('/robots.txt'), 'utf8').includes('Sitemap: https://example.com/sitemap.xml'));
  assert.ok(readFileSync(publicFile('/sitemap.xml'), 'utf8').includes('<loc>https://example.com/</loc>'));
  assert.ok(statSync(publicFile('/fonts/noto-sans-sc-var.woff2')).size > 100_000);
  assert.ok(statSync(publicFile('/fonts/noto-serif-sc-accents.woff2')).size > 10_000);
  assert.ok(!existsSync(publicFile('/fonts/noto-serif-sc-var.woff2')), 'old full serif subset should be removed');
});

test('all artwork is original local pastel SVG and content references stay local', () => {
  const refs = [
    ...works.items.map((w) => w.cover),
    ...assets.categories.flatMap((c) => c.items.flatMap((i) => [i.src, i.poster].filter(Boolean))),
    site.about.avatar,
  ];
  for (const ref of refs) {
    assert.ok(ref.startsWith('/'), `${ref} should be a root-relative local asset`);
    assert.ok(!/^https?:/i.test(ref));
    assert.ok(existsSync(publicFile(ref)), `missing ${ref}`);
  }
  const tokens = readFileSync(path.join(ROOT, 'src/styles/tokens.css'), 'utf8');
  assert.match(tokens, /--bg: #F3EEE5/);
  assert.match(tokens, /--bg: #F5F6F2/);
  assert.match(tokens, /--bg: #F4EDE3/);
  assert.ok(!/#070818/.test(tokens), 'dark v2 background should be gone');
});
