/**
 * PRISM v4 static build assertions.
 * Usage: npm run test:dist (after `npm run build`)
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const errors = [];
const check = (ok, message) => { if (!ok) errors.push(message); };
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
const dirSize = (dir) => readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => {
  const target = path.join(dir, entry.name);
  return sum + (entry.isDirectory() ? dirSize(target) : statSync(target).size);
}, 0);

if (!existsSync(DIST)) {
  console.error('dist/ missing — run npm run build first');
  process.exit(1);
}

const works = JSON.parse(readFileSync(path.join(ROOT, 'src/content/works.json'), 'utf8'));
const collections = JSON.parse(readFileSync(path.join(ROOT, 'src/content/collections.json'), 'utf8'));
const slugs = works.items.map((work) => work.slug);
const collectionIds = collections.items.map((item) => item.id);
const enRoutes = [
  { url: '/', file: 'index.html', lang: 'en', h1: 1 },
  { url: '/work/', file: 'work/index.html', lang: 'en', h1: 1 },
  ...slugs.map((slug) => ({ url: `/work/${slug}/`, file: `work/${slug}/index.html`, lang: 'en', h1: 1 })),
  { url: '/archive/', file: 'archive/index.html', lang: 'en', h1: 1 },
  { url: '/about/', file: 'about/index.html', lang: 'en', h1: 1 },
  { url: '/collaborate/', file: 'collaborate/index.html', lang: 'en', h1: 1 },
  ...collectionIds.map((id) => ({ url: `/collections/${id}/`, file: `collections/${id}/index.html`, lang: 'en', h1: 1 })),
  { url: '/contact/', file: 'contact/index.html', lang: 'en', h1: 1 },
  { url: '/privacy/', file: 'privacy/index.html', lang: 'en', h1: 1 },
];
const zhRoutes = [
  { url: '/zh/', file: 'zh/index.html', lang: 'zh-CN', h1: 1 },
  { url: '/zh/work/', file: 'zh/work/index.html', lang: 'zh-CN', h1: 1 },
  ...slugs.map((slug) => ({ url: `/zh/work/${slug}/`, file: `zh/work/${slug}/index.html`, lang: 'zh-CN', h1: 1 })),
  { url: '/zh/archive/', file: 'zh/archive/index.html', lang: 'zh-CN', h1: 1 },
  { url: '/zh/about/', file: 'zh/about/index.html', lang: 'zh-CN', h1: 1 },
  { url: '/zh/collaborate/', file: 'zh/collaborate/index.html', lang: 'zh-CN', h1: 1 },
  ...collectionIds.map((id) => ({ url: `/zh/collections/${id}/`, file: `zh/collections/${id}/index.html`, lang: 'zh-CN', h1: 1 })),
  { url: '/zh/contact/', file: 'zh/contact/index.html', lang: 'zh-CN', h1: 1 },
  { url: '/zh/privacy/', file: 'zh/privacy/index.html', lang: 'zh-CN', h1: 1 },
];
const noindexPages = [
  { file: '404.html', lang: 'en' },
  { file: 'zh/404/index.html', lang: 'zh-CN' },
];

const htmlFiles = new Set([...enRoutes, ...zhRoutes].map((route) => route.file));
for (const page of noindexPages) htmlFiles.add(page.file);

for (const page of [...enRoutes, ...zhRoutes].map((item) => ({ ...item, noindex: false })).concat(noindexPages.map((item) => ({ ...item, url: null, noindex: true })))) {
  const file = path.join(DIST, page.file);
  if (!existsSync(file)) { errors.push(`missing route: ${page.file}`); continue; }
  const html = readFileSync(file, 'utf8');
  if (!html.startsWith('<!DOCTYPE html>')) errors.push(`${page.file}: should start with <!DOCTYPE html>`);
  if (!new RegExp(`<html lang="${page.lang}"`).test(html)) errors.push(`${page.file}: html lang should be ${page.lang}`);
  if ((html.match(/<h1\b/g) ?? []).length !== 1) errors.push(`${page.file}: expected exactly one <h1>`);
  if (!/<title>[^<]{4,}<\/title>/.test(html)) errors.push(`${page.file}: missing or short <title>`);
  if (!/<meta name="description" content="[^"]{20,}"/.test(html)) errors.push(`${page.file}: missing meta description`);
  if (!/<link rel="canonical" href="https?:\/\/[^"]+"/.test(html)) errors.push(`${page.file}: missing canonical`);
  for (const lang of ['en', 'zh-CN', 'x-default']) {
    if (!new RegExp(`<link rel="alternate" hreflang="${lang}" href="https?://`).test(html)) errors.push(`${page.file}: missing hreflang ${lang}`);
  }
  if (!/<meta property="og:image" content="https?:\/\/[^"]+\.(?:jpg|png|webp)"/.test(html)) errors.push(`${page.file}: missing og:image`);
  if (!/<meta name="twitter:card" content="summary_large_image">/.test(html)) errors.push(`${page.file}: missing twitter card`);
  if (!/<main id="main" tabindex="-1">/.test(html)) errors.push(`${page.file}: missing <main id="main">`);
  if (!/<a class="skip-link" href="#main">/.test(html)) errors.push(`${page.file}: missing skip link`);
  try {
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    if (blocks.length === 0) errors.push(`${page.file}: missing JSON-LD`);
    for (const block of blocks) JSON.parse(block[1]);
  } catch (error) {
    errors.push(`${page.file}: invalid JSON-LD (${error.message})`);
  }
  if (page.noindex) {
    if (!/<meta name="robots" content="noindex,follow">/.test(html)) errors.push(`${page.file}: noindex page should declare noindex,follow`);
  } else {
    if ((html.match(/<meta name="robots"/g) ?? []).length > 0) errors.push(`${page.file}: indexable page should not carry a robots meta tag`);
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] ?? '';
    if (!canonical.endsWith(page.url)) errors.push(`${page.file}: canonical ${canonical} should end with ${page.url}`);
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
    if (islands !== 1) errors.push(`${file}: contact must mount exactly one React island, found ${islands}`);
    if (!/component-url="\/_astro\/ContactForm\.[^"]+\.js"/.test(html)) errors.push(`${file}: contact island should reference ContactForm chunk`);
    if (!/client="visible"/.test(html)) errors.push(`${file}: contact island should hydrate with client:visible`);
  } else if (islands !== 0) {
    errors.push(`${file}: unexpected React island (${islands}) outside contact`);
  }
}

/* Internal links and local assets */
const internalTargets = new Set();
for (const file of htmlFiles) {
  const filePath = path.join(DIST, file);
  if (!existsSync(filePath)) continue;
  const html = readFileSync(filePath, 'utf8');
  for (const match of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    const raw = match[1].replace(/&amp;/g, '&');
    if (raw.startsWith('//')) continue;
    internalTargets.add({ file, raw });
  }
}
for (const { file, raw } of internalTargets) {
  const clean = raw.split('#')[0].split('?')[0];
  if (!clean || clean === '/api/contact' || clean.startsWith('/api/')) continue;
  const rel = clean.replace(/^\/+/, '');
  const candidates = clean.endsWith('/')
    ? [path.join(DIST, rel, 'index.html')]
    : [path.join(DIST, rel), path.join(DIST, rel, 'index.html')];
  if (!candidates.some((candidate) => existsSync(candidate))) errors.push(`${file}: broken local reference ${raw}`);
}

/* External scripts per route, measured gzip */
const scriptRefs = (file) => {
  const html = readFileSync(path.join(DIST, file), 'utf8');
  const direct = [...new Set([...html.matchAll(/(?:src|component-url|renderer-url)="(\/_astro\/[^"]+\.js)"/g)].map((match) => match[1]))];
  const reachable = new Set();
  const queue = [...direct];
  while (queue.length) {
    const ref = queue.shift();
    if (reachable.has(ref)) continue;
    reachable.add(ref);
    const chunk = path.join(DIST, ref.replace(/^\//, ''));
    if (!existsSync(chunk)) { errors.push(`missing JS chunk: ${ref}`); continue; }
    const code = readFileSync(chunk, 'utf8');
    for (const match of code.matchAll(/["'`]\.\/([A-Za-z0-9_.-]+\.js)["'`]/g)) queue.push(`/_astro/${match[1]}`);
  }
  return [...reachable];
};
const jsGzip = (refs) => refs.reduce((sum, ref) => {
  const file = path.join(DIST, ref.replace(/^\//, ''));
  if (!existsSync(file)) { errors.push(`missing JS chunk: ${ref}`); return sum; }
  return sum + gzipSync(readFileSync(file)).length;
}, 0);
const budgets = [
  ['/', 0],
  ['/zh/', 0],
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
  if (!route) { errors.push(`budget route missing: ${url}`); continue; }
  const refs = scriptRefs(route.file);
  const bytes = jsGzip(refs);
  if (bytes > budget) errors.push(`${url}: JS gzip ${kb(bytes)} exceeds ${kb(budget)} (${refs.join(', ')})`);
}
for (const route of [...enRoutes, ...zhRoutes]) {
  const refs = scriptRefs(route.file);
  if (!/^(?:zh\/)?contact\//.test(route.file) && refs.length > 1) errors.push(`${route.url}: non-contact route loads ${refs.length} JS chunks`);
  if (!/^(?:zh\/)?contact\//.test(route.file) && refs.some((ref) => /client\.|react\.|ContactForm\./.test(ref))) errors.push(`${route.url}: React runtime must not load outside contact`);
}

/* CSS + overall budgets */
const astroDir = path.join(DIST, '_astro');
const cssFiles = readdirSync(astroDir).filter((name) => name.endsWith('.css'));
check(cssFiles.length === 1, `expected one shared stylesheet, found ${cssFiles.length}`);
let cssGzip = 0;
for (const name of cssFiles) {
  const file = path.join(astroDir, name);
  const css = readFileSync(file, 'utf8');
  cssGzip += gzipSync(css).length;
  check(!/\.css$/.test(name) || statSync(file).size < 115_000, `${name} raw CSS exceeds 115 KB`);
  check(css.includes('backdrop-filter:blur('), `${name}: frosted glass backdrop-filter missing`);
  check(css.includes('glass-rim') || css.includes('mask-composite'), `${name}: glass specular rim missing`);
  check(/prefers-reduced-motion:\s*reduce/.test(css), `${name}: reduced-motion guard missing`);
  check(/prefers-reduced-transparency:\s*reduce/.test(css), `${name}: reduced-transparency guard missing`);
  check(css.includes('prefers-contrast'), `${name}: increased-contrast guard missing`);
}
check(cssGzip <= 22 * 1024, `CSS gzip ${kb(cssGzip)} exceeds 22 KB budget`);

const totalBytes = dirSize(DIST);
check(totalBytes <= 2_500_000, `dist total ${(totalBytes / 1024 / 1024).toFixed(2)} MB exceeds 2.5 MB budget`);

/* Sitemap + robots + OG + sourcemaps */
const sitemapIndex = path.join(DIST, 'sitemap-index.xml');
const sitemapData = path.join(DIST, 'sitemap-0.xml');
check(existsSync(sitemapIndex) && existsSync(sitemapData), 'sitemap-index.xml / sitemap-0.xml missing');
if (existsSync(sitemapData)) {
  const xml = readFileSync(sitemapData, 'utf8');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  const expectedCount = enRoutes.length + zhRoutes.length;
  check(locs.length === expectedCount, `sitemap should list ${expectedCount} pages, got ${locs.length}`);
  check(!locs.some((loc) => /\/404\/?$/.test(loc)), 'sitemap must not include 404 page');
  check(!locs.some((loc) => loc.endsWith('/404/')), 'sitemap must not include locale 404');
  for (const route of [...enRoutes, ...zhRoutes]) {
    check(locs.some((loc) => new URL(loc).pathname === route.url), `sitemap missing ${route.url}`);
  }
  for (const loc of locs) {
    if (!/^https:\/\/example\.com\//.test(loc)) errors.push(`sitemap canonical origin should use configured SITE_URL: ${loc}`);
  }
}
const robots = readFileSync(path.join(DIST, 'robots.txt'), 'utf8');
check(robots.includes('Sitemap: https://example.com/sitemap-index.xml'), 'robots.txt should point to sitemap-index.xml');
check(existsSync(path.join(DIST, 'robots.txt')), 'robots.txt missing');
check(!existsSync(path.join(DIST, 'sitemap.xml')), 'legacy public/sitemap.xml should be gone');

for (const og of ['og-default.jpg', ...slugs.map((_, index) => `og-project-0${index + 1}.jpg`)]) {
  const file = path.join(DIST, 'og', og);
  if (!existsSync(file)) { errors.push(`missing OG image /og/${og}`); continue; }
  const size = statSync(file).size;
  check(size > 15_000 && size < 150 * 1024, `OG /og/${og} size ${kb(size)} outside 15–150 KB`);
}
for (const map of readdirSync(astroDir).filter((name) => name.endsWith('.map'))) errors.push(`unexpected sourcemap in dist: ${map}`);
const crawlers = readdirSync(DIST).filter((name) => /^(?:index\.html|404\.html|sitemap-index\.xml|sitemap-0\.xml|robots\.txt|favicon\.svg|site\.webmanifest|_astro|zh|work|archive|about|contact|privacy|collaborate|collections|assets|art|og|cv|icons|works)$/.test(name));
const stray = readdirSync(DIST).filter((name) => !crawlers.includes(name));
if (stray.length) errors.push(`unexpected root entries in dist: ${stray.join(', ')}`);

if (errors.length) {
  console.error(`Dist checks failed (${errors.length}):`);
  for (const error of errors.slice(0, 80)) console.error(` - ${error}`);
  process.exit(1);
}

const contactRefs = scriptRefs('contact/index.html');
console.log(`Dist OK: ${htmlFiles.size} HTML routes, 1 stylesheet (${kb(cssGzip)} gzip), contact JS ${kb(jsGzip(contactRefs))} gzip, dist ${kb(totalBytes)} (${(totalBytes / 1024 / 1024).toFixed(2)} MB).`);
