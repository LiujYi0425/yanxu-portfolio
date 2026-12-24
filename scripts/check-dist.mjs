/**
 * PRISM v5 static build assertions (3D world home + /classic archive + bilingual detail pages).
 * Usage: npm run test:dist (after `npm run build`).
 * Honors BASE_PATH and SITE_URL so CI GitHub Pages subpath builds are verified identically.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const errors = [];
let assertions = 0;
const check = (ok, message) => { assertions += 1; if (!ok) errors.push(message); };
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
const dirSize = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => {
  const target = path.join(dir, entry.name);
  return sum + (entry.isDirectory() ? dirSize(target) : statSync(target).size);
}, 0) : 0);

if (!existsSync(DIST)) {
  console.error('dist/ missing — run npm run build first');
  process.exit(1);
}

const rawBase = process.env.BASE_PATH || '/';
const BASE = rawBase === '/' ? '/' : `/${rawBase.replace(/^\/+|\/+$/g, '')}/`;
const SITE_URL = process.env.SITE_URL || 'https://example.com';
const SITE_ORIGIN = new URL(SITE_URL).origin;
const stripBase = (u) => (BASE !== '/' && (u === BASE.slice(0, -1) || u.startsWith(BASE)) ? `/${u.slice(BASE.length)}` : u);

const works = JSON.parse(readFileSync(path.join(ROOT, 'src/content/works.json'), 'utf8'));
const collections = JSON.parse(readFileSync(path.join(ROOT, 'src/content/collections.json'), 'utf8'));
const slugs = works.items.map((work) => work.slug);
const collectionIds = collections.items.map((item) => item.id);

const enRoutes = [
  { url: '/', file: 'index.html', lang: 'zh-CN', world: true },
  { url: '/classic/', file: 'classic/index.html', lang: 'en', classic: true },
  { url: '/work/', file: 'work/index.html', lang: 'en' },
  ...slugs.map((slug) => ({ url: `/work/${slug}/`, file: `work/${slug}/index.html`, lang: 'en' })),
  { url: '/archive/', file: 'archive/index.html', lang: 'en' },
  { url: '/about/', file: 'about/index.html', lang: 'en' },
  { url: '/collaborate/', file: 'collaborate/index.html', lang: 'en' },
  ...collectionIds.map((id) => ({ url: `/collections/${id}/`, file: `collections/${id}/index.html`, lang: 'en' })),
  { url: '/contact/', file: 'contact/index.html', lang: 'en' },
  { url: '/privacy/', file: 'privacy/index.html', lang: 'en' },
];
const zhRoutes = [
  { url: '/zh/', file: 'zh/index.html', lang: 'zh-CN', world: true },
  { url: '/zh/classic/', file: 'zh/classic/index.html', lang: 'zh-CN', classic: true },
  { url: '/zh/work/', file: 'zh/work/index.html', lang: 'zh-CN' },
  ...slugs.map((slug) => ({ url: `/zh/work/${slug}/`, file: `zh/work/${slug}/index.html`, lang: 'zh-CN' })),
  { url: '/zh/archive/', file: 'zh/archive/index.html', lang: 'zh-CN' },
  { url: '/zh/about/', file: 'zh/about/index.html', lang: 'zh-CN' },
  { url: '/zh/collaborate/', file: 'zh/collaborate/index.html', lang: 'zh-CN' },
  ...collectionIds.map((id) => ({ url: `/zh/collections/${id}/`, file: `zh/collections/${id}/index.html`, lang: 'zh-CN' })),
  { url: '/zh/contact/', file: 'zh/contact/index.html', lang: 'zh-CN' },
  { url: '/zh/privacy/', file: 'zh/privacy/index.html', lang: 'zh-CN' },
];
const indexableRoutes = [...enRoutes, ...zhRoutes];
const noindexPages = [
  { file: '404.html', lang: 'en' },
  { file: 'zh/404/index.html', lang: 'zh-CN' },
];
const htmlFiles = new Set([...indexableRoutes.map((r) => r.file), ...noindexPages.map((p) => p.file)]);

check(indexableRoutes.length === 36, `expected 36 indexable routes, got ${indexableRoutes.length}`);
check(htmlFiles.size === 38, `expected 38 HTML files (including two 404s), got ${htmlFiles.size}`);

const visibleLatinTokens = (html) => html
  .replace(/<script\b[\s\S]*?<\/script>/g, ' ')
  .replace(/<style\b[\s\S]*?<\/style>/g, ' ')
  .replace(/<svg\b[\s\S]*?<\/svg>/g, ' ')
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&[a-zA-Z0-9#]+;/g, ' ')
  .replace(/PRISM/g, '')
  .match(/[A-Za-z]+/g) || [];

for (const page of indexableRoutes.map((item) => ({ ...item, noindex: false })).concat(noindexPages.map((item) => ({ ...item, url: null, noindex: true })))) {
  const file = path.join(DIST, page.file);
  if (!existsSync(file)) { errors.push(`missing route: ${page.file}`); assertions += 1; continue; }
  const html = readFileSync(file, 'utf8');
  check(html.startsWith('<!DOCTYPE html>'), `${page.file}: should start with <!DOCTYPE html>`);
  check(new RegExp(`<html lang="${page.lang}"`).test(html), `${page.file}: html lang should be ${page.lang}`);
  check((html.match(/<h1\b/g) ?? []).length === 1, `${page.file}: expected exactly one <h1>`);
  check(/<title>[^<]{4,}<\/title>/.test(html), `${page.file}: missing or short <title>`);
  check(/<meta name="description" content="[^"]{20,}"/.test(html), `${page.file}: missing meta description`);
  check(/<link rel="canonical" href="https?:\/\/[^"]+"/.test(html), `${page.file}: missing canonical`);
  for (const lang of ['en', 'zh-CN', 'x-default']) {
    check(new RegExp(`<link rel="alternate" hreflang="${lang}" href="https?://`).test(html), `${page.file}: missing hreflang ${lang}`);
  }
  check(/<meta property="og:image" content="https?:\/\/[^"]+\.(?:jpg|png|webp)"/.test(html), `${page.file}: missing og:image`);
  check(/<meta name="twitter:card" content="summary_large_image">/.test(html), `${page.file}: missing twitter card`);
  check(/<main id="main" tabindex="-1">/.test(html), `${page.file}: missing <main id="main">`);
  check(/<a class="skip-link" href="#main">/.test(html), `${page.file}: missing skip link`);
  try {
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    check(blocks.length > 0, `${page.file}: missing JSON-LD`);
    for (const block of blocks) JSON.parse(block[1]);
  } catch (error) {
    errors.push(`${page.file}: invalid JSON-LD (${error.message})`);
  }
  if (page.noindex) {
    check(/<meta name="robots" content="noindex,follow">/.test(html), `${page.file}: noindex page should declare noindex,follow`);
  } else {
    check((html.match(/<meta name="robots"/g) ?? []).length === 0, `${page.file}: indexable page should not carry a robots meta tag`);
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] ?? '';
    check(new URL(canonical).origin === SITE_ORIGIN, `${page.file}: canonical origin ${canonical} should match SITE_URL ${SITE_ORIGIN}`);
    check(stripBase(new URL(canonical).pathname) === page.url, `${page.file}: canonical path ${stripBase(new URL(canonical).pathname)} should equal ${page.url}`);
  }
  if (page.world) {
    check(html.includes('data-world-shell'), `${page.file}: world page must include data-world-shell`);
    check(!html.includes('class="site-nav"'), `${page.file}: world page must not render the legacy 2D site-nav`);
    check((html.match(/fx-text/g) ?? []).length >= 20, `${page.file}: world text elements must carry fx-text light-effect styling`);
    check(html.includes('class="world-title fx-text"') || /class="[^"]*world-title[^"]*fx-text/.test(html), `${page.file}: world h1 must carry fx-text`);
    const latin = visibleLatinTokens(html);
    check(latin.length === 0, `${page.file}: world visible static text contains non-PRISM Latin tokens: ${latin.slice(0, 8).join(', ')}`);
  }
  if (page.classic) {
    check(html.includes('featured-row'), `${page.file}: classic archive page must retain featured-row cards`);
    check(!html.includes('data-world-shell'), `${page.file}: classic page must not mount the 3D world`);
  }
}

/* Single React island boundary */
for (const file of htmlFiles) {
  const filePath = path.join(DIST, file);
  if (!existsSync(filePath)) continue;
  const html = readFileSync(filePath, 'utf8');
  const islands = (html.match(/<astro-island\b/g) ?? []).length;
  const isContact = /^(?:zh\/)?contact\/index\.html$/.test(file);
  if (isContact) {
    check(islands === 1, `${file}: contact must mount exactly one React island, found ${islands}`);
    const comp = html.match(/component-url="([^"]+)"/)?.[1] ?? '';
    check(/\/_astro\/ContactForm\.[^"]+\.js$/.test(stripBase(comp)), `${file}: contact island should reference ContactForm chunk`);
    check(/client="visible"/.test(html), `${file}: contact island should hydrate with client:visible`);
  } else {
    check(islands === 0, `${file}: unexpected React island (${islands}) outside contact`);
  }
}

/* Internal links and local assets (BASE_PATH aware) */
const internalTargets = new Set();
for (const file of htmlFiles) {
  const filePath = path.join(DIST, file);
  if (!existsSync(filePath)) continue;
  const html = readFileSync(filePath, 'utf8');
  for (const match of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    const raw = match[1].replace(/&amp;/g, '&');
    if (raw.startsWith('//')) continue;
    if (BASE !== '/' && !raw.startsWith(BASE)) {
      errors.push(`${file}: root-relative reference ${raw} missing deployment base ${BASE}`);
      continue;
    }
    internalTargets.add({ file, raw: stripBase(raw) });
  }
}
for (const { file, raw } of internalTargets) {
  const clean = raw.split('#')[0].split('?')[0];
  if (!clean || clean.startsWith('/api/')) continue;
  const rel = clean.replace(/^\/+/, '');
  const candidates = clean.endsWith('/')
    ? [path.join(DIST, rel, 'index.html')]
    : [path.join(DIST, rel), path.join(DIST, rel, 'index.html')];
  check(candidates.some((candidate) => existsSync(candidate)), `${file}: broken local reference ${BASE}${rel}`);
}

/* External scripts per route, measured gzip (recursive static + dynamic chunk graph) */
const scriptRefs = (file) => {
  const html = readFileSync(path.join(DIST, file), 'utf8');
  const direct = [...new Set([...html.matchAll(/(?:src|component-url|renderer-url)="([^"]+\.js)"/g)]
    .map((match) => stripBase(match[1]))
    .filter((u) => u.startsWith('/_astro/')))];
  const reachable = new Set();
  const queue = [...direct];
  while (queue.length) {
    const ref = queue.shift();
    if (reachable.has(ref)) continue;
    reachable.add(ref);
    const chunk = path.join(DIST, ref.replace(/^\//, ''));
    if (!existsSync(chunk)) { errors.push(`missing JS chunk: ${ref}`); continue; }
    const code = readFileSync(chunk, 'utf8');
    for (const match of code.matchAll(/["'`](\.{1,2}\/[^"'`]+\.js)["'`]/g)) {
      queue.push(new URL(match[1], `https://local.invalid${ref}`).pathname);
    }
    for (const match of code.matchAll(/["'`](\/[^"'`]+\.js)["'`]/g)) {
      const p = stripBase(match[1]);
      if (p.startsWith('/_astro/')) queue.push(p);
    }
  }
  return [...reachable];
};
const jsGzip = (refs) => refs.reduce((sum, ref) => {
  const file = path.join(DIST, ref.replace(/^\//, ''));
  if (!existsSync(file)) { errors.push(`missing JS chunk: ${ref}`); return sum; }
  return sum + gzipSync(readFileSync(file)).length;
}, 0);

/* Preserved v4 route budgets for all unchanged routes (only approved 3D world home / and /zh/ carry world JS) */
const budgets = [
  ['/classic/', 0],
  ['/zh/classic/', 0],
  ['/work/', 0],
  ['/archive/', 6 * 1024],
  ['/contact/', 90 * 1024],
  ['/zh/contact/', 90 * 1024],
  ['/about/', 0],
  ['/work/project-01/', 0],
  ['/collaborate/', 0],
  ['/zh/collaborate/', 0],
  ...collectionIds.flatMap((id) => [[`/collections/${id}/`, 0], [`/zh/collections/${id}/`, 0]]),
];
for (const [url, budget] of budgets) {
  const route = [...enRoutes, ...zhRoutes].find((item) => item.url === url);
  if (!route) { errors.push(`budget route missing: ${url}`); assertions += 1; continue; }
  const refs = scriptRefs(route.file);
  const bytes = jsGzip(refs);
  check(bytes <= budget, `${url}: JS gzip ${kb(bytes)} exceeds ${kb(budget)} (${refs.join(', ')})`);
}
const WORLD_JS_GZIP_BUDGET = 340 * 1024;
for (const route of indexableRoutes) {
  const refs = scriptRefs(route.file);
  const isWorld = Boolean(route.world);
  const isContact = /^(?:zh\/)?contact\//.test(route.file);
  if (isWorld) {
    const bytes = jsGzip(refs);
    check(refs.length >= 1 && refs.length <= 8, `${route.url}: world page should load 1–8 JS chunks, got ${refs.length}`);
    check(bytes <= WORLD_JS_GZIP_BUDGET, `${route.url}: world JS gzip ${kb(bytes)} exceeds ${kb(WORLD_JS_GZIP_BUDGET)}`);
  }
  if (!isContact && refs.length > 1) errors.push(`${route.url}: non-contact route loads ${refs.length} JS chunks`);
  if (!isContact && refs.some((ref) => /client\.|react\.|ContactForm\./.test(ref))) errors.push(`${route.url}: React runtime must not load outside contact`);
}

/* CSS + layered budgets */
const astroDir = path.join(DIST, '_astro');
const cssFiles = readdirSync(astroDir).filter((name) => name.endsWith('.css'));
check(cssFiles.length >= 1 && cssFiles.length <= 2, `expected shared stylesheet plus optional world-only stylesheet, found ${cssFiles.length}`);
let cssGzip = 0;
let cssAll = '';
for (const name of cssFiles) {
  const file = path.join(astroDir, name);
  const css = readFileSync(file, 'utf8');
  cssAll += css;
  const oneGzip = gzipSync(css).length;
  cssGzip += oneGzip;
  check(statSync(file).size < 115_000, `${name} raw CSS exceeds 115 KB budget`);
  check(oneGzip <= 22 * 1024, `${name} gzip CSS ${kb(oneGzip)} exceeds 22 KB budget`);
}
check(cssAll.includes('backdrop-filter:blur('), 'frosted glass backdrop-filter missing in shared styles');
check(cssAll.includes('glass-rim') || cssAll.includes('mask-composite'), 'glass specular rim missing in shared styles');
check(/prefers-reduced-motion:\s*reduce/.test(cssAll), 'reduced-motion guard missing');
check(/prefers-reduced-transparency:\s*reduce/.test(cssAll), 'reduced-transparency guard missing');
check(cssAll.includes('prefers-contrast'), 'increased-contrast guard missing');
for (const f of ['classic/index.html', 'zh/classic/index.html', 'work/index.html', 'contact/index.html']) {
  const html = readFileSync(path.join(DIST, f), 'utf8');
  const links = (html.match(/<link rel="stylesheet"/g) ?? []).length;
  check(links === 1, `${f}: non-world page must load exactly one stylesheet, found ${links}`);
}
for (const f of ['index.html', 'zh/index.html']) {
  const html = readFileSync(path.join(DIST, f), 'utf8');
  const links = (html.match(/<link rel="stylesheet"/g) ?? []).length;
  check(links >= 1 && links <= 2, `${f}: world page loads ${links} stylesheets`);
}

const totalBytes = dirSize(DIST);
const worldModelsBytes = dirSize(path.join(DIST, 'world/models'));
const worldAudioBytes = dirSize(path.join(DIST, 'world/audio'));
const worldTexturesBytes = dirSize(path.join(DIST, 'world/textures'));
const coreBytes = totalBytes - worldModelsBytes - worldAudioBytes - worldTexturesBytes;
check(worldModelsBytes <= 13 * 1024 * 1024, `world models ${(worldModelsBytes / 1048576).toFixed(2)} MB exceeds 13 MB budget`);
check(worldAudioBytes <= 1.7 * 1024 * 1024, `world audio ${(worldAudioBytes / 1048576).toFixed(2)} MB exceeds 1.7 MB budget`);
check(worldTexturesBytes <= 2.2 * 1024 * 1024, `world textures ${(worldTexturesBytes / 1048576).toFixed(2)} MB exceeds 2.2 MB budget`);
check(coreBytes <= 4_000_000, `core non-world assets ${(coreBytes / 1048576).toFixed(2)} MB exceeds 4,000,000 B budget`);
check(totalBytes <= 16 * 1024 * 1024, `dist total ${(totalBytes / 1024 / 1024).toFixed(2)} MB exceeds 16 MB budget`);
for (const model of ['room.glb', 'heroine.glb', 'room-manifest.json', 'heroine-manifest.json']) {
  check(existsSync(path.join(DIST, 'world/models', model)), `dist missing world model asset ${model}`);
}

/* Sitemap + robots + OG + sourcemaps */
const sitemapIndex = path.join(DIST, 'sitemap-index.xml');
const sitemapData = path.join(DIST, 'sitemap-0.xml');
check(existsSync(sitemapIndex) && existsSync(sitemapData), 'sitemap-index.xml / sitemap-0.xml missing');
if (existsSync(sitemapData)) {
  const xml = readFileSync(sitemapData, 'utf8');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  const expectedCount = indexableRoutes.length;
  check(locs.length === expectedCount, `sitemap should list ${expectedCount} pages, got ${locs.length}`);
  check(!locs.some((loc) => /\/404\/?$/.test(loc)), 'sitemap must not include 404 page');
  check(!locs.some((loc) => loc.endsWith('/404/')), 'sitemap must not include locale 404');
  for (const route of indexableRoutes) {
    check(locs.some((loc) => stripBase(new URL(loc).pathname) === route.url), `sitemap missing ${BASE === '/' ? '' : BASE}${route.url.slice(1)}`);
  }
  for (const loc of locs) {
    check(new URL(loc).origin === SITE_ORIGIN, `sitemap canonical origin should use configured SITE_URL (${SITE_ORIGIN}): ${loc}`);
  }
}
check(existsSync(path.join(DIST, 'robots.txt')), 'robots.txt missing');
const robots = existsSync(path.join(DIST, 'robots.txt')) ? readFileSync(path.join(DIST, 'robots.txt'), 'utf8') : '';
check(robots.includes('Sitemap:') && robots.includes('sitemap-index.xml'), 'robots.txt should point to sitemap-index.xml');
check(robots.includes('Sitemap: https://example.com/sitemap-index.xml'), 'robots.txt should retain legacy sitemap line asserted by content.test.mjs');
check(!existsSync(path.join(DIST, 'sitemap.xml')), 'legacy public/sitemap.xml should be gone');

for (const og of ['og-default.jpg', ...slugs.map((_, index) => `og-project-0${index + 1}.jpg`)]) {
  const file = path.join(DIST, 'og', og);
  if (!existsSync(file)) { errors.push(`missing OG image /og/${og}`); continue; }
  const size = statSync(file).size;
  check(size > 15_000 && size < 150 * 1024, `OG /og/${og} size ${kb(size)} outside 15–150 KB`);
}
for (const map of readdirSync(astroDir).filter((name) => name.endsWith('.map'))) errors.push(`unexpected sourcemap in dist: ${map}`);
const allowedRoot = /^(?:index\.html|404\.html|sitemap-index\.xml|sitemap-0\.xml|robots\.txt|favicon\.svg|site\.webmanifest|_astro|zh|work|archive|about|contact|privacy|collaborate|collections|assets|art|og|cv|icons|works|world|classic)$/;
const stray = readdirSync(DIST).filter((name) => !allowedRoot.test(name));
check(stray.length === 0, `unexpected root entries in dist: ${stray.join(', ')}`);

if (errors.length) {
  console.error(`Dist checks failed (${errors.length} of ${assertions} assertions):`);
  for (const error of errors.slice(0, 80)) console.error(` - ${error}`);
  process.exit(1);
}

const contactRefs = scriptRefs('contact/index.html');
const worldRefs = scriptRefs('index.html');
console.log(`Dist OK (${assertions} assertions, BASE=${BASE}, SITE=${SITE_ORIGIN}): ${htmlFiles.size} HTML files (${indexableRoutes.length} indexable), ${cssFiles.length} stylesheets (${kb(cssGzip)} total gzip, each ≤22 KB), world JS ${kb(jsGzip(worldRefs))} gzip, contact JS ${kb(jsGzip(contactRefs))} gzip; layers models ${(worldModelsBytes / 1048576).toFixed(2)} MB / audio ${(worldAudioBytes / 1048576).toFixed(2)} MB / textures ${(worldTexturesBytes / 1048576).toFixed(2)} MB / core ${(coreBytes / 1048576).toFixed(2)} MB; total ${(totalBytes / 1048576).toFixed(2)} MB.`);
