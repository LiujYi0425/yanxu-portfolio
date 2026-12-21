import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8'));
const publicFile = (urlPath) => path.join(ROOT, 'public', urlPath.replace(/^\//, ''));
const COLORS = ['vermilion', 'azurite', 'gamboge', 'jade', 'mauve', 'indigo', 'ink'];
const CHROMATIC = COLORS.filter((c) => c !== 'ink');

const site = read('src/content/site.json');
const works = read('src/content/works.json');
const achievements = read('src/content/achievements.json');
const resume = read('src/content/resume.json');
const assets = read('src/content/assets.json');
const ui = read('src/content/ui.json');

function assertLocalized(value, label) {
  assert.ok(value && typeof value === 'object', `${label} must be an object`);
  for (const locale of ['zh', 'en']) {
    assert.ok(
      typeof value[locale] === 'string' && value[locale].trim().length > 0,
      `${label}.${locale} must be a non-empty string`,
    );
  }
}

function svgViewBox(relPath) {
  const file = publicFile(relPath);
  assert.ok(existsSync(file), `missing public asset: ${relPath}`);
  const head = readFileSync(file, 'utf8').slice(0, 400);
  const match = head.match(/viewBox="([^"]+)"/);
  assert.ok(match, `${relPath} has no viewBox`);
  return match[1];
}

/**
 * SVG sources are checked for an exact viewBox; raster replacements (PNG/JPG/WebP)
 * are accepted as long as the file exists and is non-trivial — keep them at the
 * documented aspect ratio when replacing artwork.
 */
function assertImageAspect(relPath, expectedViewBox) {
  const file = publicFile(relPath);
  assert.ok(existsSync(file), `missing public asset: ${relPath}`);
  assert.ok(statSync(file).size > 2000, `${relPath} looks empty`);
  if (relPath.toLowerCase().endsWith('.svg')) {
    assert.equal(svgViewBox(relPath), expectedViewBox, `${relPath} should use viewBox ${expectedViewBox}`);
  }
}

test('site: brand, navigation and six-pigment palette', () => {
  assertLocalized(site.brand.name, 'brand.name');
  assertLocalized(site.brand.role, 'brand.role');
  assert.equal(site.nav.length, 7, 'expected seven chapters');
  const ids = site.nav.map((item) => item.id);
  assert.deepEqual(ids, ['cover', 'preface', 'works', 'honors', 'vitae', 'archive', 'contact']);
  const navColors = new Set(site.nav.map((item) => item.color));
  for (const color of CHROMATIC) assert.ok(navColors.has(color), `nav should use ${color}`);
  assert.equal(site.hero.title.length, 2);
  assert.equal(site.marquee.length, 6);
  assert.equal(site.contact.topics.length, 4);
  assert.match(site.contact.email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  assert.ok(site.footer.palette.length >= 6, 'palette needs at least six pigments');
  assert.equal(new Set(site.footer.palette.map((c) => c.hex)).size, site.footer.palette.length);
  for (const chip of site.footer.palette) assert.match(chip.hex, /^#[0-9a-fA-F]{6}$/);
  assert.ok(site.hero.chips.length >= 3);
  for (const stat of site.hero.stats) assertLocalized(stat.label, 'hero.stat.label');
});

test('works: bilingual cases, 4:3 covers and valid links', () => {
  assert.ok(works.items.length >= 4, 'expected at least four case studies');
  const ids = works.items.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, 'work ids must be unique');
  const categoryIds = works.categories.map((c) => c.id);
  assert.equal(categoryIds[0], 'all');

  for (const work of works.items) {
    assert.ok(COLORS.includes(work.color), `${work.id}: invalid colour`);
    assert.ok(categoryIds.includes(work.category), `${work.id}: unknown category`);
    assert.ok(['wide', 'narrow'].includes(work.span));
    assert.match(work.index, /^\d{2}$/);
    assert.match(work.year, /^\d{4}$/);
    for (const key of ['title', 'subtitle', 'summary', 'coverAlt', 'role', 'timeline', 'challenge', 'approach', 'outcome']) {
      assertLocalized(work[key], `${work.id}.${key}`);
    }
    assert.ok(Array.isArray(work.tags) && work.tags.length >= 3, `${work.id}: tags`);
    assert.ok(work.metrics.length >= 2, `${work.id}: metrics`);
    for (const metric of work.metrics) {
      assert.ok(metric.value.trim().length > 0);
      assertLocalized(metric.label, `${work.id}.metric.label`);
    }
    assertImageAspect(work.cover, '0 0 1200 900');
    for (const link of work.links) {
      assertLocalized(link.label, `${work.id}.link.label`);
      assert.match(link.url, /^https:\/\//, `${work.id}: links must be https`);
      assert.equal(link.placeholder, true, 'demo links must be flagged placeholder');
    }
  }
  if (works.items.length > 1) {
    assert.ok(works.items.some((w) => w.span === 'wide'));
    assert.ok(works.items.some((w) => w.span === 'narrow'));
  }
});

test('achievements: featured honor and bilingual ledger entries', () => {
  assertLocalized(achievements.featured.title, 'featured.title');
  assertLocalized(achievements.featured.desc, 'featured.desc');
  assert.ok(achievements.featured.tags.length >= 2);
  assert.ok(achievements.items.length >= 1, 'expected at least one honor');
  const ids = new Set();
  for (const item of achievements.items) {
    assert.ok(!ids.has(item.id), `duplicate honor id ${item.id}`);
    ids.add(item.id);
    assert.match(item.year, /^\d{4}$/);
    assert.ok(['award', 'milestone', 'published'].includes(item.type));
    assert.ok(COLORS.includes(item.color));
    for (const key of ['title', 'org', 'project', 'note']) assertLocalized(item[key], `${item.id}.${key}`);
  }
});

test('resume: bilingual experience, education and toolkit', () => {
  assertLocalized(resume.summary, 'resume.summary');
  assert.ok(resume.experiences.length >= 4);
  for (const exp of resume.experiences) {
    assert.ok(COLORS.includes(exp.color));
    for (const key of ['role', 'org', 'location', 'desc']) assertLocalized(exp[key], `exp.${key}`);
    assert.ok(exp.points.length >= 2);
    exp.points.forEach((point, i) => assertLocalized(point, `exp.point.${i}`));
    assert.ok(exp.tags.length >= 2);
  }
  assert.ok(resume.education.length >= 2);
  for (const edu of resume.education) {
    for (const key of ['title', 'org', 'note']) assertLocalized(edu[key], `edu.${key}`);
  }
  assert.ok(resume.toolkit.length >= 3);
  for (const group of resume.toolkit) {
    assertLocalized(group.group, 'toolkit.group');
    assert.ok(group.items.length >= 3);
  }
});

test('archive: categories, files, media and aspect ratios', () => {
  assert.equal(assets.categories.length, 3);
  assert.deepEqual(assets.categories.map((c) => c.id), ['images', 'motion', 'ip']);
  const expectedRatio = { images: '4 / 5', motion: '16 / 9', ip: '1 / 1' };
  const expectedViewBox = { images: '0 0 800 1000', motion: '0 0 1280 720', ip: '0 0 800 800' };
  const allIds = new Set();

  for (const category of assets.categories) {
    assert.ok(category.items.length >= 1, `${category.id} needs at least one asset`);
    assert.equal(category.ratio, expectedRatio[category.id]);
    assert.ok(COLORS.includes(category.color));
    assertLocalized(category.title, `${category.id}.title`);
    assertLocalized(category.subtitle, `${category.id}.subtitle`);

    for (const item of category.items) {
      assert.ok(!allIds.has(item.id), `duplicate asset id ${item.id}`);
      allIds.add(item.id);
      assertLocalized(item.title, `${item.id}.title`);
      assertLocalized(item.note, `${item.id}.note`);
      assertLocalized(item.medium, `${item.id}.medium`);
      assert.ok(item.tags.length >= 2);

      if (category.id === 'motion') {
        assert.equal(item.kind, 'video');
        assertImageAspect(item.poster, expectedViewBox.motion);
        assert.ok(existsSync(publicFile(item.src)), `${item.id}: missing video file`);
        assert.ok(statSync(publicFile(item.src)).size > 20_000, `${item.id}: video too small`);
        assert.match(item.duration, /^\d{2}:\d{2}$/);
      } else {
        assert.equal(item.kind, category.id === 'images' ? 'image' : 'ip');
        assertImageAspect(item.src, expectedViewBox[category.id]);
        if (item.kind === 'ip') {
          assert.equal(item.palette.length, 4);
          for (const hex of item.palette) assert.match(hex, /^#[0-9a-fA-F]{6}$/);
        }
      }
    }
  }
});

test('ui dictionary: zh/en key parity and non-empty strings', () => {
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
});

test('public assets: icons, og cover, manifest, sitemap, font', () => {
  assert.ok(existsSync(publicFile('/favicon.svg')));
  assert.ok(statSync(publicFile('/og-cover.png')).size > 10_000);
  for (const icon of ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png']) {
    assert.ok(existsSync(publicFile(icon)), `missing ${icon}`);
  }
  const manifest = read('public/site.webmanifest');
  assert.equal(manifest.short_name, '砚序');
  assert.ok(manifest.icons.length >= 2);
  assert.match(readFileSync(publicFile('/robots.txt'), 'utf8'), /Sitemap:/);
  assert.match(readFileSync(publicFile('/sitemap.xml'), 'utf8'), /<urlset/);
  assert.ok(statSync(publicFile('/fonts/noto-serif-sc-var.woff2')).size > 100_000);
  assertImageAspect('/art/preface-plate.svg', '0 0 900 1200');
});

test('content only references local assets (no CDN image dependencies)', () => {
  const refs = [
    ...works.items.map((w) => w.cover),
    ...assets.categories.flatMap((c) => c.items.flatMap((i) => [i.src, i.poster].filter(Boolean))),
    site.preface.plate.src,
  ];
  for (const ref of refs) {
    assert.ok(ref.startsWith('/'), `${ref} should be a root-relative local asset`);
  }
});
