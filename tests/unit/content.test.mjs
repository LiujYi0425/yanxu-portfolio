import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8'));
const publicFile = (urlPath) => path.join(ROOT, 'public', urlPath.replace(/^\//, ''));
const srcFile = (rel) => path.join(ROOT, rel);
const PLACEHOLDER = /[[\]【】]|YYYY|example\.com|example\.org/;

const site = read('src/content/site.json');
const works = read('src/content/works.json');
const about = read('src/content/about.json');
const archive = read('src/content/archive.json');
const collections = read('src/content/collections.json');
const collaborate = read('src/content/collaborate.json');
const ui = read('src/content/ui.json');

function assertLocalized(value, label) {
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), `${label} must be an object`);
  for (const locale of ['zh', 'en']) {
    assert.ok(typeof value[locale] === 'string' && value[locale].trim().length > 0, `${label}.${locale} must be non-empty`);
  }
}

function assertPlaceholder(value, label) {
  assertLocalized(value, label);
  for (const locale of ['zh', 'en']) {
    assert.ok(PLACEHOLDER.test(value[locale]), `${label}.${locale} should contain an obvious placeholder marker`);
  }
}

function assertPlainPlaceholder(value, label) {
  assert.ok(typeof value === 'string' && value.trim().length > 0, `${label} must be a non-empty string`);
  assert.ok(PLACEHOLDER.test(value), `${label} should contain an obvious placeholder marker: ${value}`);
}

function svgViewBox(relPath) {
  const file = publicFile(relPath);
  assert.ok(existsSync(file), `missing public asset: ${relPath}`);
  const head = readFileSync(file, 'utf8').slice(0, 400);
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

function jpegSize(relPath) {
  const buffer = readFileSync(publicFile(relPath));
  assert.equal(buffer[0], 0xff, `${relPath} is not JPEG`);
  assert.equal(buffer[1], 0xd8, `${relPath} is not JPEG`);
  let offset = 2;
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) { offset += 1; continue; }
    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xc3) {
      return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
    }
    offset += 2 + length;
  }
  throw new Error(`${relPath} has no SOF marker`);
}

function pngSize(relPath) {
  const buffer = readFileSync(srcFile(relPath));
  assert.equal(buffer.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${relPath} is not PNG`);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

test('site: PRISM template, three navigation chapters and placeholder profile copy', () => {
  assert.equal(site.brand.mark, 'PRISM');
  assertPlaceholder(site.brand.legalName, 'brand.legalName');
  assertPlaceholder(site.seo.title, 'seo.title');
  assertPlaceholder(site.seo.description, 'seo.description');
  assert.equal(site.profile.avatar, '/art/avatar-glass.svg');
  for (const key of ['name', 'role', 'positioning', 'availability', 'location', 'status', 'avatarAlt']) {
    assertPlaceholder(site.profile[key], `profile.${key}`);
  }
  assert.equal(site.profile.timezone, '[ UTC+8 ]');
  assertPlaceholder(site.hero.kicker, 'hero.kicker');
  assertPlaceholder(site.hero.lead, 'hero.lead');
  assert.ok(site.hero.primaryCta.en && site.hero.primaryCta.zh && site.hero.secondaryCta.en && site.hero.secondaryCta.zh);

  assert.deepEqual(site.nav.map((item) => item.id), ['work', 'archive', 'about']);
  assert.deepEqual(site.nav.map((item) => item.href), ['/work/', '/archive/', '/about/']);
  for (const item of site.nav) assert.ok(item.zh.trim() && item.en.trim());

  assert.equal(site.proof.length, 4);
  for (const [i, item] of site.proof.entries()) {
    assertPlainPlaceholder(item.value, `proof[${i}].value`);
    assertPlaceholder(item.label, `proof[${i}].label`);
  }

  assert.equal(site.capabilitiesTeaser.length, 3);
  for (const [i, item] of site.capabilitiesTeaser.entries()) {
    assert.match(item.index, /^\d{2}$/);
    assertPlaceholder(item.title, `capabilitiesTeaser[${i}].title`);
    assertPlaceholder(item.desc, `capabilitiesTeaser[${i}].desc`);
    assert.ok(item.href.startsWith('/'), `capabilitiesTeaser[${i}].href must be root-relative`);
  }
  assert.deepEqual(site.capabilitiesTeaser.map((item) => item.href), ['/work/?category=product', '/work/?category=web', '/about/#capabilities']);

  assertLocalized(site.contact.eyebrow, 'contact.eyebrow');
  for (const key of ['title', 'lead', 'responseTime']) assertPlaceholder(site.contact[key], `contact.${key}`);
  assert.match(site.contact.email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  assert.match(site.contact.email, /example\.com$/);
  assert.equal(site.contact.cvUrl, '/cv/placeholder-cv.pdf');
  assert.deepEqual(site.contact.topics.map((topic) => topic.id), ['work', 'project', 'hello', 'press']);
  for (const topic of site.contact.topics) assert.ok(topic.zh.trim() && topic.en.trim());
  assert.equal(site.contact.socials.length, 3);
  for (const social of site.contact.socials) {
    assert.equal(social.placeholder, true, 'demo social links must be flagged placeholder');
    assert.ok(social.url.startsWith('https://example.com/'), 'demo social URL must stay an example.com placeholder');
  }
  assertPlaceholder(site.footer.statement, 'footer.statement');
  assert.ok(site.footer.colophon.en.length > 20 && site.footer.colophon.zh.length > 10);
});

test('works: six case studies (3 flagship + 3 compact), structured decisions and placeholder links', () => {
  assert.equal(works.items.length, 6);
  assert.deepEqual(works.categories.map((category) => category.id), ['all', 'product', 'web', 'brand', 'motion']);
  assert.deepEqual(works.items.map((work) => work.order), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(works.items.map((work) => work.slug), ['project-01', 'project-02', 'project-03', 'project-04', 'project-05', 'project-06']);
  assert.equal(new Set(works.items.map((work) => work.id)).size, 6);
  assert.equal(new Set(works.items.map((work) => work.slug)).size, 6);
  assert.deepEqual(works.items.map((work) => work.tier), ['flagship', 'flagship', 'flagship', 'compact', 'compact', 'compact']);
  assert.deepEqual(works.items.filter((work) => work.featured).map((work) => work.slug), ['project-01', 'project-02', 'project-03']);
  assert.equal(new Set(works.items.map((work) => work.category)).size, 4);
  assert.ok(works.items.some((work) => work.tier === 'flagship' && work.category === 'product'));

  for (const work of works.items) {
    assert.ok(works.categories.some((category) => category.id === work.category && category.id !== 'all'));
    for (const key of ['title', 'headline', 'summary', 'role', 'team', 'timeline']) {
      assertPlaceholder(work[key], `${work.id}.${key}`);
    }
    assert.equal(work.year, '[ YYYY ]');
    assert.ok(Array.isArray(work.stack) && work.stack.length === 3);
    for (const item of work.stack) assertPlainPlaceholder(item, `${work.id}.stack`);

    assert.equal(work.metrics.length, 3);
    for (const [i, metric] of work.metrics.entries()) {
      assertPlainPlaceholder(metric.value, `${work.id}.metrics[${i}].value`);
      assertPlaceholder(metric.label, `${work.id}.metrics[${i}].label`);
      assertPlaceholder(metric.note, `${work.id}.metrics[${i}].note`);
    }

    assert.ok(work.cover.src.startsWith('/works/slot-'));
    assert.equal(work.cover.width, 1200);
    assert.equal(work.cover.height, 900);
    assertPlaceholder(work.cover.alt, `${work.id}.cover.alt`);
    assertSvgArt(work.cover.src, '0 0 1200 900');

    assert.equal(work.links.length, 2);
    for (const link of work.links) {
      assert.equal(link.placeholder, true);
      assert.ok(link.url.startsWith('https://example.com/'));
    }

    const sections = work.sections;
    for (const key of ['problem', 'constraints', 'outcome', 'outcomeNote', 'reflection']) {
      assertPlaceholder(sections[key], `${work.id}.sections.${key}`);
    }
    assert.equal(sections.decisions.length, work.tier === 'flagship' ? 3 : 1, `${work.id} decision count`);
    sections.decisions.forEach((decision, i) => {
      for (const key of ['title', 'tension', 'decision', 'why', 'evidence']) {
        assertPlaceholder(decision[key], `${work.id}.decisions[${i}].${key}`);
      }
    });

    assert.ok(Array.isArray(work.gallery));
    assertPlaceholder(work.seo.title, `${work.id}.seo.title`);
    assertPlaceholder(work.seo.description, `${work.id}.seo.description`);
    assert.equal(work.seo.ogImage, `/og/og-project-0${work.order}.jpg`);
  }
});

test('about: story, four principles, capability matrix, four roles, education and nine recognitions', () => {
  assertLocalized(about.eyebrow, 'about.eyebrow');
  for (const key of ['title', 'lead', 'peopleLine', 'offClock', 'cvNote']) assertPlaceholder(about[key], `about.${key}`);
  assert.equal(about.story.length, 3);
  about.story.forEach((paragraph, i) => assertPlaceholder(paragraph, `about.story[${i}]`));

  assert.equal(about.principles.length, 4);
  about.principles.forEach((principle, i) => {
    assertPlaceholder(principle.title, `principles[${i}].title`);
    assertPlaceholder(principle.desc, `principles[${i}].desc`);
    assertLocalized(principle.evidence.label, `principles[${i}].evidence.label`);
    assert.ok(principle.evidence.href.startsWith('/'), `principles[${i}].evidence.href must be root-relative`);
  });

  assert.deepEqual(about.capabilities.map((group) => group.id), ['design', 'engineering', 'collaboration']);
  assert.deepEqual(about.capabilities.map((group) => group.items.length), [4, 4, 3]);
  for (const [i, group] of about.capabilities.entries()) {
    assertLocalized(group.title, `capabilities[${i}].title`);
    assertPlaceholder(group.summary, `capabilities[${i}].summary`);
    for (const [j, item] of group.items.entries()) {
      assertPlaceholder(item.name, `capabilities[${i}].items[${j}].name`);
      assertLocalized(item.level, `capabilities[${i}].items[${j}].level`);
      assertPlaceholder(item.evidence, `capabilities[${i}].items[${j}].evidence`);
    }
  }

  assert.equal(about.experience.length, 4);
  for (const [i, role] of about.experience.entries()) {
    assertPlainPlaceholder(role.period, `experience[${i}].period`);
    for (const key of ['role', 'org', 'location', 'desc']) assertPlaceholder(role[key], `experience[${i}].${key}`);
    assert.ok(role.points.length >= 2);
    role.points.forEach((point, j) => assertPlaceholder(point, `experience[${i}].points[${j}]`));
    assert.ok(role.tags.length >= 2);
  }

  assert.equal(about.education.length, 2);
  for (const [i, item] of about.education.entries()) {
    assertPlainPlaceholder(item.period, `education[${i}].period`);
    for (const key of ['title', 'org', 'note']) assertPlaceholder(item[key], `education[${i}].${key}`);
  }

  assert.equal(about.recognition.length, 9);
  const ids = new Set();
  const typeCounts = { award: 0, milestone: 0, published: 0 };
  for (const [i, item] of about.recognition.entries()) {
    assert.ok(!ids.has(item.id), `recognition[${i}] duplicate id`);
    ids.add(item.id);
    typeCounts[item.type] += 1;
    assertPlainPlaceholder(item.year, `recognition[${i}].year`);
    for (const key of ['title', 'org', 'project', 'note']) assertPlaceholder(item[key], `recognition[${i}].${key}`);
  }
  assert.deepEqual(typeCounts, { award: 5, milestone: 2, published: 2 });
  assert.equal(about.recognition[0].id, 'recognition-featured');

  assertLocalized(about.now.title, 'about.now.title');
  assert.equal(about.now.items.length, 4);
  about.now.items.forEach((item, i) => assertPlaceholder(item, `about.now.items[${i}]`));
});

test('archive: three visible categories with exact counts, ratios, local files and 4-colour IP palettes', () => {
  assertLocalized(archive.intro, 'archive.intro');
  assert.ok(archive.intro.en.length > 30 && archive.intro.zh.length > 15);
  assert.deepEqual(archive.categories.map((category) => category.id), ['images', 'motion', 'ip']);
  const expected = {
    images: { count: 4, ratio: '4 / 5', kind: 'image', width: 800, height: 1000 },
    motion: { count: 2, ratio: '16 / 9', kind: 'video', width: 1280, height: 720 },
    ip: { count: 2, ratio: '1 / 1', kind: 'ip', width: 800, height: 800 },
  };
  const ids = new Set();
  for (const category of archive.categories) {
    const spec = expected[category.id];
    assert.ok(spec, `unexpected archive category ${category.id}`);
    assert.match(category.index, /^\d{2}$/);
    assertLocalized(category.title, `${category.id}.title`);
    assertPlaceholder(category.subtitle, `${category.id}.subtitle`);
    assert.equal(category.ratio, spec.ratio);
    assert.equal(category.items.length, spec.count);
    for (const item of category.items) {
      assert.ok(!ids.has(item.id), `duplicate archive id ${item.id}`);
      ids.add(item.id);
      assert.equal(item.kind, spec.kind);
      assert.equal(item.width, spec.width);
      assert.equal(item.height, spec.height);
      for (const key of ['title', 'alt', 'medium', 'note']) assertPlaceholder(item[key], `${item.id}.${key}`);
      assertPlainPlaceholder(item.year, `${item.id}.year`);
      assert.ok(item.tags.length >= 2);
      if (item.kind === 'video') {
        assertSvgArt(item.poster, `0 0 ${spec.width} ${spec.height}`);
        assert.ok(existsSync(publicFile(item.src)), `${item.id}: missing video`);
        assert.ok(statSync(publicFile(item.src)).size > 20_000, `${item.id}: video too small`);
        assert.match(item.duration, /^\d{2}:\d{2}$/);
        assert.equal(item.palette, undefined);
      } else {
        assertSvgArt(item.src, `0 0 ${spec.width} ${spec.height}`);
        if (item.kind === 'ip') {
          assert.equal(item.palette.length, 4);
          for (const hex of item.palette) assert.match(hex, /^#[0-9a-fA-F]{6}$/);
        }
      }
    }
  }
  assert.equal(ids.size, 8);
});

test('collections, collaboration and archive metadata: four field hubs, four service types and cross-linked archive fields', () => {
  const archiveItems = archive.categories.flatMap((category) => category.items);
  const archiveById = new Map(archiveItems.map((item) => [item.id, item]));
  assertPlaceholder(collections.intro, 'collections.intro');
  assert.deepEqual(collections.items.map((item) => item.id), ['product', 'web', 'brand', 'motion']);
  assert.deepEqual(collections.items.map((item) => item.index), ['01', '02', '03', '04']);
  const referenced = [];
  for (const collection of collections.items) {
    for (const key of ['title', 'summary', 'lead']) assertPlaceholder(collection[key], `collections.${collection.id}.${key}`);
    assert.ok(Array.isArray(collection.archiveIds) && collection.archiveIds.length === 2, `${collection.id}: two archive picks expected`);
    for (const archiveId of collection.archiveIds) {
      assert.ok(archiveById.has(archiveId), `collections.${collection.id}: unknown archive id ${archiveId}`);
      assert.equal(archiveById.get(archiveId).collection, collection.id, `archive ${archiveId} should belong to ${collection.id}`);
      referenced.push(archiveId);
    }
  }
  assert.equal(new Set(referenced).size, 8, 'each archive asset belongs to exactly one field collection');
  assert.deepEqual([...referenced].sort(), archiveItems.map((item) => item.id).sort());

  for (const item of archiveItems) {
    assert.ok(['product', 'web', 'brand', 'motion'].includes(item.collection), `archive ${item.id}: invalid collection`);
    assert.match(item.added, /YYYY/, `archive ${item.id}: added placeholder expected`);
    for (const key of ['tools', 'provenance', 'license']) assertPlaceholder(item[key], `archive.${item.id}.${key}`);
  }
  assert.deepEqual(
    archiveItems.map((item) => `${item.id}:${item.collection}`).sort(),
    ['image-01:product', 'image-02:product', 'image-03:web', 'image-04:web', 'ip-01:brand', 'ip-02:brand', 'video-01:motion', 'video-02:motion'],
  );

  for (const key of ['eyebrow', 'title', 'lead', 'status', 'prepareTitle', 'prepareLead', 'ctaTitle', 'ctaLead', 'ctaNote']) {
    assertPlaceholder(collaborate[key], `collaborate.${key}`);
  }
  assert.equal(collaborate.engagements.length, 4);
  assert.deepEqual(collaborate.engagements.map((item) => item.id), ['project', 'commission', 'workshop', 'advisory']);
  assert.deepEqual(collaborate.engagements.map((item) => item.index), ['01', '02', '03', '04']);
  for (const item of collaborate.engagements) {
    for (const key of ['title', 'summary', 'output']) assertPlaceholder(item[key], `collaborate.engagements.${item.id}.${key}`);
  }
  assert.equal(collaborate.process.length, 4);
  assert.deepEqual(collaborate.process.map((item) => item.index), ['01', '02', '03', '04']);
  for (const item of collaborate.process) {
    for (const key of ['title', 'desc']) assertPlaceholder(item[key], `collaborate.process.${item.index}.${key}`);
  }
  assert.equal(collaborate.checklist.length, 4);
  collaborate.checklist.forEach((item, i) => assertPlaceholder(item, `collaborate.checklist[${i}]`));
  assert.equal(collaborate.faqs.length, 4);
  assert.deepEqual(collaborate.faqs.map((item) => item.id), ['faq-01', 'faq-02', 'faq-03', 'faq-04']);
  for (const item of collaborate.faqs) {
    for (const key of ['question', 'answer']) assertPlaceholder(item[key], `collaborate.faqs.${item.id}.${key}`);
  }

  assert.deepEqual(site.contact.topics.map((topic) => topic.id), ['work', 'project', 'hello', 'press']);
  assert.equal(site.contact.topics[0].en, 'Commission & licensing');
  assert.equal(site.contact.topics[0].zh, '委托与授权');
  assert.equal(site.contact.topics[2].en, 'Say hello');
  assert.equal(ui.en.work.formatLabel, 'Filter projects by format');
  assert.equal(ui.zh.collections.worksTitle, '该领域精选作品');
  assert.equal(ui.en.collaborate.engagementsTitle, 'Choose a way to work together');
  assert.equal(ui.en.archive.provenance, 'Origin & ownership');
});

test('ui dictionary: zh/en key parity, accent glyphs, palette labels and all page shells', () => {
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
  assert.ok(zh.size >= 230, `expected 230+ UI strings, got ${zh.size}`);
  for (const [key, value] of zh) {
    if (Array.isArray(value)) {
      assert.ok(value.length > 0, `${key} should not be empty`);
      for (const entry of value) assert.ok(typeof entry === 'string' && entry.trim(), `${key} contains an empty string`);
      const counterpart = en.get(key);
      assert.ok(Array.isArray(counterpart) && counterpart.length === value.length, `${key} en/zh array length differs`);
    } else {
      assert.ok(typeof value === 'string' && value.trim(), `zh.${key} is empty`);
      const counterpart = en.get(key);
      assert.ok(typeof counterpart === 'string' && counterpart.trim(), `en.${key} is empty`);
    }
  }
  assert.equal(ui.en.privacy.body.length, 4);
  assert.equal(ui.zh.privacy.body.length, 4);
  for (const key of ['folio', 'hero', 'work', 'archive', 'about', 'contact', 'privacy', 'case', 'cv', 'footer', 'honor', 'cap', 'story']) {
    assert.ok(ui.en.accents[key]?.trim(), `en accents.${key}`);
    assert.ok(ui.zh.accents[key]?.trim(), `zh accents.${key}`);
  }
  for (const mood of ['oat', 'porcelain', 'clay']) {
    assert.ok(ui.en.mood[mood]?.trim() && ui.zh.mood[mood]?.trim());
    assert.ok(ui.en.mood[`${mood}Zh`]?.trim() && ui.zh.mood[`${mood}Zh`]?.trim());
  }
  for (const key of ['home', 'work', 'case', 'archive', 'about', 'contact', 'privacy', 'notFound', 'footer', 'header', 'common', 'collections', 'collaborate']) {
    assert.ok(ui.en[key] && ui.zh[key], `missing ui section ${key}`);
  }
  for (const key of ['formTitle', 'name', 'email', 'topic', 'message', 'consent', 'submit', 'successTitle', 'fallbackTitle', 'errors']) {
    assert.ok(ui.en.contact[key] && ui.zh.contact[key], `missing contact.${key}`);
  }
  assert.equal(Object.keys(ui.en.contact.errors).length, 9);
  assert.equal(ui.en.about.typesLabel, 'Type');
  assert.equal(ui.zh.about.typesLabel, '类型');
});

test('original local artwork and public assets: SVG art, OG JPEGs, CV PDF, manifest, fonts and grain', () => {
  assertSvgArt(site.profile.avatar, '0 0 700 700');
  for (const work of works.items) assertSvgArt(work.cover.src, '0 0 1200 900');
  for (const category of archive.categories) {
    for (const item of category.items) {
      if (item.kind === 'video') assertSvgArt(item.poster, '0 0 1280 720');
      else assertSvgArt(item.src, `0 0 ${item.width} ${item.height}`);
    }
  }
  const refs = [
    ...works.items.map((work) => work.cover.src),
    ...archive.categories.flatMap((category) => category.items.flatMap((item) => [item.src, item.poster].filter(Boolean))),
    site.profile.avatar,
  ];
  for (const ref of refs) {
    assert.ok(ref.startsWith('/'), `${ref} should be a root-relative local asset`);
    assert.ok(!/^https?:/i.test(ref));
    assert.ok(existsSync(publicFile(ref)), `missing ${ref}`);
  }

  assert.ok(existsSync(publicFile('/favicon.svg')));
  for (const icon of ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png']) {
    assert.ok(existsSync(publicFile(icon)) && statSync(publicFile(icon)).size > 1000, `missing ${icon}`);
  }
  const manifest = read('public/site.webmanifest');
  assert.equal(manifest.name, 'PRISM — Design Engineer Portfolio Template');
  assert.equal(manifest.short_name, 'PRISM');
  assert.equal(manifest.theme_color, '#F4F6FF');
  assert.ok(manifest.icons.length >= 2);

  assert.ok(readFileSync(publicFile('/robots.txt'), 'utf8').includes('Sitemap: https://example.com/sitemap-index.xml'));
  assert.ok(!existsSync(publicFile('/sitemap.xml')), 'old public sitemap.xml must be removed; @astrojs/sitemap generates it at build');
  assert.ok(!existsSync(publicFile('/og-cover.png')), 'old v3 OG asset should be removed');

  assert.deepEqual(jpegSize('/og/og-default.jpg'), { width: 1200, height: 630 });
  assert.ok(statSync(publicFile('/og/og-default.jpg')).size > 20_000);
  for (const work of works.items) {
    const file = publicFile(work.seo.ogImage);
    assert.ok(existsSync(file), `missing ${work.seo.ogImage}`);
    assert.ok(statSync(file).size > 15_000, `${work.seo.ogImage} too small`);
    assert.deepEqual(jpegSize(work.seo.ogImage), { width: 1200, height: 630 });
  }

  const pdf = readFileSync(publicFile(site.contact.cvUrl));
  assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-');
  assert.ok(pdf.length > 100_000, 'placeholder CV PDF should be a real PDF');

  const sans = srcFile('src/assets/fonts/noto-sans-sc-var.woff2');
  const accent = srcFile('src/assets/fonts/noto-serif-sc-accents.woff2');
  assert.ok(existsSync(sans) && statSync(sans).size > 100_000, 'zh UI font subset missing');
  assert.ok(existsSync(accent) && statSync(accent).size > 10_000 && statSync(accent).size < 40_000, 'accent serif subset should stay small');
  assert.ok(!existsSync(publicFile('/fonts/noto-serif-sc-var.woff2')), 'old full serif subset should be removed');

  const grain = 'src/assets/textures/grain-160.png';
  assert.deepEqual(pngSize(grain), { width: 160, height: 160 });
  assert.ok(statSync(srcFile(grain)).size > 8_000 && statSync(srcFile(grain)).size < 30_000, 'grain tile should stay lightweight');
});

test('tokens: three high-chroma light glass atmospheres, thick material and aura tokens intact', () => {
  const tokens = readFileSync(srcFile('src/styles/tokens.css'), 'utf8');
  assert.match(tokens, /\[data-mood='oat'\] \{[\s\S]*?--bg: #F4F6FF/);
  assert.match(tokens, /\[data-mood='porcelain'\] \{[\s\S]*?--bg: #F1FAFF/);
  assert.match(tokens, /\[data-mood='clay'\] \{[\s\S]*?--bg: #FFF7F1/);
  assert.ok(!/#070818/.test(tokens), 'v2 dark canvas should stay gone');
  for (const token of ['--glass-soft:', '--glass:', '--glass-strong:', '--glass-inset:', '--glass-border:', '--glass-rim:', '--glass-rim-strong:', '--glass-highlight:', '--glass-blur:', '--glass-blur-strong:', '--glass-saturate:', '--shadow-soft:', '--shadow-lift:', '--shadow-contact:']) {
    assert.ok(tokens.includes(token), `missing shared glass token ${token}`);
  }
  for (let i = 1; i <= 7; i += 1) {
    assert.ok(tokens.includes(`--a${i}:`), `missing --a${i}`);
    assert.ok(tokens.includes(`--a${i}i:`), `missing --a${i}i`);
    assert.ok(tokens.includes(`--a${i}s:`), `missing --a${i}s`);
  }
  for (const tier of ['aurora-1', 'aurora-2', 'aurora-3', 'aurora-4', 'aurora-5']) {
    assert.ok((tokens.match(new RegExp(`--${tier}: #`, 'g')) ?? []).length === 3, `every mood should define --${tier}`);
  }
  for (const category of ['product', 'web', 'brand', 'motion']) {
    assert.ok(tokens.includes(`[data-category='${category}']`), `missing category tone ${category}`);
  }
  assert.ok(!/framer-motion|motion\/react|lenis|canvas-confetti|shaders-react/i.test(readFileSync(srcFile('src/styles/index.css'), 'utf8')));
  const pkg = read('package.json');
  assert.equal(pkg.dependencies.astro.startsWith('^7'), true);
  for (const removed of ['motion', 'lenis', '@number-flow/react', 'canvas-confetti', '@paper-design/shaders-react']) {
    assert.equal(pkg.dependencies[removed], undefined, `${removed} should be removed in v4`);
  }
  assert.ok(pkg.dependencies.react && pkg.dependencies['@astrojs/react'], 'Astro + minimal React island expected');
});

test('Luminous Glass architecture: high-chroma ambient mesh, thick glass, rich motion and fallbacks', () => {
  const glass = readFileSync(srcFile('src/styles/glass.css'), 'utf8');
  const base = readFileSync(srcFile('src/styles/base.css'), 'utf8');
  const layout = readFileSync(srcFile('src/styles/layout.css'), 'utf8');
  const pagessCss = readFileSync(srcFile('src/styles/pages.css'), 'utf8');
  const layoutAstro = readFileSync(srcFile('src/layouts/BaseLayout.astro'), 'utf8');
  const siteScript = readFileSync(srcFile('src/scripts/site.ts'), 'utf8');

  assert.equal(ui.en.mood.label, 'Luminous glass');
  assert.equal(ui.zh.mood.label, '高彩光感玻璃');
  assert.deepEqual([ui.en.mood.oat, ui.en.mood.porcelain, ui.en.mood.clay], ['Prism Halo', 'Lagoon Halo', 'Sunset Bloom']);
  assert.deepEqual([ui.zh.mood.oat, ui.zh.mood.porcelain, ui.zh.mood.clay], ['棱镜光晕', '潟湖晨光', '霞光花火']);
  assert.deepEqual([ui.en.mood.oatZh, ui.en.mood.porcelainZh, ui.en.mood.clayZh], ['棱镜', '潟湖', '霞光']);

  assert.ok(layoutAstro.includes('class="ambient"'));
  assert.equal((layoutAstro.match(/ambient__orb--\d/g) ?? []).length, 5);
  for (const hook of ['ambient__beam', 'ambient__grid', 'ambient__grain', 'ambient__spotlight', '--pointer-x', '--pointer-y', 'is-scrolled', 'prefers-reduced-motion: reduce']) {
    assert.ok(layoutAstro.includes(hook), `BaseLayout missing ${hook}`);
  }
  assert.ok(!/import .*motion|framer/i.test(layoutAstro));
  assert.match(layoutAstro, /<script is:inline>/);

  for (const hook of ['.ambient {', '.ambient__layer', '.ambient__beam', '.ambient__spotlight', '.glass-stage', '.glass-card', '.glass-card--lift', 'var(--glass-rim', 'grain-160.png', 'prefers-reduced-motion: reduce', 'prefers-reduced-transparency: reduce', 'prefers-contrast: more', '--scroll-shift', '--scroll-grid', 'backdrop-filter: blur(var(--glass-blur))']) {
    assert.ok(glass.includes(hook), `glass.css missing ${hook}`);
  }
  for (const hook of ['IntersectionObserver', 'dataset.revealed', '.animate(', '--scroll-shift', '--scroll-grid', '--card-x', '--tilt-y', '--mag-x', 'glass-card--lift,.btn--primary', 'requestAnimationFrame']) {
    assert.ok(layoutAstro.includes(hook), `BaseLayout inline motion script missing ${hook}`);
  }
  assert.ok(!glass.includes('animation-timeline'), 'scroll motion should be JS-driven and progressive (no animation-timeline shorthand risk)');
  const tokensCss = readFileSync(srcFile('src/styles/tokens.css'), 'utf8');
  for (const anim of ['@keyframes riseIn', '@keyframes auroraDriftA', '@keyframes auroraDriftB', '@keyframes beamDrift', '@keyframes prismSpin', '@keyframes prismSpinReverse', '@keyframes floatY', '@keyframes sheenSweep']) {
    assert.ok(tokensCss.includes(anim), `tokens.css missing ${anim}`);
  }
  assert.ok(base.includes('animation: none !important') && base.includes('prefers-reduced-motion: reduce'));
  assert.ok(layout.includes('.site-header.is-scrolled') && layout.includes('mood-swatch--oat') && layout.includes('mood-swatch--clay') && layout.includes('--sw4: #FFA25E'));
  assert.ok(pagessCss.includes('riseIn') && pagessCss.includes('.glass-stage') === false && pagessCss.includes('.glass-card--lift') === false, 'pages.css should rely on shared glass utilities');
  assert.ok(pagessCss.includes('.hero-prism') && pagessCss.includes('.archive-strip__card') && pagessCss.includes('.process-grid::before'), 'new bento/prism components should be styled');
  const homeView = readFileSync(srcFile('src/views/HomeView.astro'), 'utf8');
  assert.ok(homeView.includes('glass-card--lift') && homeView.includes('hero-prism') && homeView.includes('hero__fields-name'));
  assert.ok(readFileSync(srcFile('src/views/CaseView.astro'), 'utf8').includes('glass-card'));
  assert.ok(readFileSync(srcFile('src/styles/print.css'), 'utf8').includes('.ambient,'), 'print styles should hide the ambient layer');

  assert.ok(siteScript.includes('#F4F6FF') && siteScript.includes('#F1FAFF') && siteScript.includes('#FFF7F1'));
  assert.ok(layoutAstro.includes("oat: '#F4F6FF'") && layoutAstro.includes("clay: '#FFF7F1'"));
  assert.ok(!/style=\{`background:.*#8FA98C/.test(readFileSync(srcFile('src/components/Header.astro'), 'utf8')), 'mood swatches should be token-driven');
});
