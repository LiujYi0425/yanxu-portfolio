/**
 * Figma-importable SVG boards for PRISM (Luminous Glass high-chroma light palette, evidence-first portfolio).
 * Usage: node scripts/generate-design-board.mjs
 * Output: docs/figma/prism-v4-moodboard.svg, docs/figma/prism-v4-components.svg
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs', 'figma');
const INK = '#0B1736';
const MUTED = '#4B5B7E';
const MOODS = [
  {
    id: 'oat', name: 'Prism Halo', zh: '棱镜光晕', bg: '#F4F6FF', paper: '#FFFFFF',
    accents: ['#2AA8E8', '#6A5AF9', '#E0A21A', '#1FA6A0', '#E75BA0', '#F07A55', '#3DA36A'],
    softs: ['#D6F2FE', '#E6E1FF', '#FDF0C8', '#D2F3F0', '#FDE1EF', '#FEE5D9', '#DBF4E3'],
    inks: ['#0B4A70', '#3326B8', '#5A3E00', '#0B5451', '#7A1848', '#7A2812', '#164C2C'],
    focus: '#1D4ED8',
  },
  {
    id: 'porcelain', name: 'Lagoon Halo', zh: '潟湖晨光', bg: '#F1FAFF', paper: '#FFFFFF',
    accents: ['#2E9AE8', '#1FA7A0', '#7A6AF0', '#26AE8A', '#E45C9C', '#9B7BEA', '#D9A11B'],
    softs: ['#D6EEFD', '#D2F2EF', '#E8E3FF', '#D6F4EA', '#FDE0EE', '#EEE4FF', '#FAF0C8'],
    inks: ['#0A4870', '#0A504B', '#3326A0', '#0B543F', '#7A1744', '#402590', '#5A3E00'],
    focus: '#1D4ED8',
  },
  {
    id: 'clay', name: 'Sunset Bloom', zh: '霞光花火', bg: '#FFF7F1', paper: '#FFFEFC',
    accents: ['#4FA66B', '#E86A4A', '#E0A61E', '#5E8EC9', '#E45C84', '#B068D9', '#8F9D3B'],
    softs: ['#DDF3E4', '#FDE3DB', '#FBF0CC', '#DFECFA', '#FDE0E9', '#F1E1FB', '#EFF2D3'],
    inks: ['#1C4D29', '#7A2510', '#5C3B00', '#143C68', '#7A1738', '#4C1E70', '#3D4608'],
    focus: '#A21C5A',
  },
];
const grain = `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".82" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.28 0 0 0 0 0.23 0 0 0 0 0.17 0 0 0 0.22 0"/></filter>`;
const arrow = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${MUTED}" stroke-width="1.6" marker-end="url(#arrow)"/>`;

function moodBoard() {
  const W = 1600, H = 1180;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif">
  <defs>
    ${grain}
    <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10Z" fill="${MUTED}"/></marker>
    <radialGradient id="haloA" cx="10%" cy="0%" r="70%"><stop offset="0" stop-color="#42DFFF" stop-opacity=".45"/><stop offset="1" stop-color="#42DFFF" stop-opacity="0"/></radialGradient>
    <radialGradient id="haloB" cx="94%" cy="6%" r="62%"><stop offset="0" stop-color="#635BFF" stop-opacity=".4"/><stop offset="1" stop-color="#635BFF" stop-opacity="0"/></radialGradient>
    <radialGradient id="haloC" cx="52%" cy="102%" r="66%"><stop offset="0" stop-color="#FF6BCB" stop-opacity=".3"/><stop offset="1" stop-color="#FF6BCB" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="#F4F6FF"/>
  <rect width="${W}" height="${H}" fill="url(#haloA)"/>
  <rect width="${W}" height="${H}" fill="url(#haloB)"/>
  <rect width="${W}" height="${H}" fill="url(#haloC)"/>
  <text x="64" y="82" font-family="Georgia, serif" font-size="56" fill="${INK}">PRISM — Luminous Glass, Clear Evidence</text>
  <text x="66" y="118" font-size="14" fill="${MUTED}" letter-spacing="4">MOODBOARD · THREE LUMINOUS GLASS ATMOSPHERES · AURORA MESH · INK / SOFT TINT PAIRS · TYPE ROLES · MOTION RULES</text>
  <line x1="64" y1="142" x2="1536" y2="142" stroke="${INK}" stroke-opacity=".15"/>`;

  MOODS.forEach((mood, index) => {
    const y = 172 + index * 212;
    s += `<rect x="64" y="${y}" width="1472" height="188" rx="26" fill="${mood.bg}" fill-opacity=".72" stroke="#FFFFFF" stroke-opacity=".9"/>
    <text x="92" y="${y + 42}" font-family="Georgia, serif" font-size="29" fill="${INK}">${mood.name.replace('&', '&amp;')}</text>
    <text x="92" y="${y + 66}" font-size="11.5" fill="${MUTED}" letter-spacing=".6">${mood.zh} · CANVAS ${mood.bg} · GLASS ${mood.paper}</text>
    <rect x="92" y="${y + 86}" width="250" height="74" rx="18" fill="#FFFFFF" fill-opacity=".74" stroke="#FFFFFF" stroke-opacity=".95"/>
    <text x="108" y="${y + 114}" font-size="11" fill="${INK}" font-family="Georgia, serif">Sample body copy stays deep ink.</text>
    <text x="108" y="${y + 136}" font-size="10" fill="${MUTED}" letter-spacing="1.2">GLASS · AURORA · DEEP INK</text>`;
    mood.accents.forEach((accent, i) => {
      const cx = 470 + i * 94;
      s += `<circle cx="${cx}" cy="${y + 50}" r="25" fill="${accent}"/>
      <rect x="${cx - 30}" y="${y + 86}" width="60" height="22" rx="11" fill="${mood.softs[i]}"/>
      <text x="${cx}" y="${y + 101}" text-anchor="middle" font-size="7.5" fill="${mood.inks[i]}" font-family="'Courier New', monospace">a${i + 1}s</text>
      <rect x="${cx - 30}" y="${y + 114}" width="60" height="22" rx="11" fill="${mood.paper}" stroke="${INK}" stroke-opacity=".12"/>
      <text x="${cx}" y="${y + 129}" text-anchor="middle" font-size="7.5" fill="${mood.inks[i]}" font-family="'Courier New', monospace">${accent}</text>`;
    });
    s += `<rect x="1084" y="${y + 20}" width="424" height="150" rx="22" fill="${mood.paper}" fill-opacity=".82" stroke="#FFFFFF" stroke-opacity=".96"/>
    <text x="1106" y="${y + 50}" font-size="10" fill="${MUTED}" letter-spacing="2">SAMPLE · THICK FROSTED GLASS CARD</text>
    <text x="1106" y="${y + 84}" font-family="Georgia, serif" font-size="31" fill="${INK}">Evidence, not noise.</text>
    <text x="1106" y="${y + 110}" font-size="12.5" font-weight="600" fill="${INK}">Manrope Variable · 15–16px body / 1.68–1.78 line-height</text>
    <text x="1106" y="${y + 132}" font-size="10.5" fill="${MUTED}" letter-spacing="1" font-family="'Courier New', monospace">DM MONO · LABELS, METRICS, COUNT / TOTAL</text>
    <text x="1106" y="${y + 154}" font-size="11" fill="${mood.inks[0]}">Focus ring ${mood.focus} · blur 22px / 30px · ink ${mood.inks[0]}</text>`;
  });

  const ty = 832;
  s += `<rect x="64" y="${ty}" width="720" height="244" rx="26" fill="#FFFFFF" fill-opacity=".82" stroke="#FFFFFF" stroke-opacity=".96"/>
  <text x="92" y="${ty + 38}" font-size="11" fill="${MUTED}" letter-spacing="3">TYPE ROLES</text>
  <text x="92" y="${ty + 92}" font-family="Georgia, serif" font-size="52" fill="${INK}">Instrument Serif</text>
  <text x="92" y="${ty + 122}" font-size="12" fill="${MUTED}">Display / H1–H2 / case titles / large numbers — 400 weight, tight leading</text>
  <text x="92" y="${ty + 162}" font-size="24" font-weight="700" fill="${INK}">Manrope Variable — body copy, UI labels, buttons</text>
  <text x="92" y="${ty + 190}" font-family="'Courier New', monospace" font-size="13" fill="${MUTED}" letter-spacing="1.5">DM MONO · EYEBROWS · METRICS · 01 / 06 COUNTS</text>
  <text x="92" y="${ty + 220}" font-family="Georgia, serif" font-size="19" fill="${INK}">中文点缀：作品集 · 光 · 作 · 藏 · 迹 · 信 · 私</text>

  <rect x="816" y="${ty}" width="720" height="244" rx="26" fill="#FFFFFF" fill-opacity=".82" stroke="#FFFFFF" stroke-opacity=".96"/>
  <text x="844" y="${ty + 38}" font-size="11" fill="${MUTED}" letter-spacing="3">MATERIAL &amp; MOTION RULES</text>
  <text x="844" y="${ty + 70}" font-size="13.2" font-weight="600" fill="${INK}">1. Five aurora orbs, a light beam, grid and grain sit behind every page.</text>
  <text x="844" y="${ty + 96}" font-size="13.2" font-weight="600" fill="${INK}">2. Glass tiers: 56% / 74% / 86% white, 22–30px blur, gradient specular rims.</text>
  <text x="844" y="${ty + 122}" font-size="13.2" font-weight="600" fill="${INK}">3. One accent pair per mood; deep indigo ink clears AAA on every surface.</text>
  <text x="844" y="${ty + 148}" font-size="13.2" font-weight="600" fill="${INK}">4. Motion: pointer spotlight, card tilt, sheen, parallax, magnetic CTA, riseIn.</text>
  <text x="844" y="${ty + 174}" font-size="13.2" font-weight="600" fill="${INK}">5. prefers-reduced-motion off; reduced transparency drops blur.</text>
  <text x="844" y="${ty + 200}" font-size="13.2" font-weight="600" fill="${INK}">6. Content stays visible: scroll reveal is a 620ms transform settle.</text>
  <text x="844" y="${ty + 226}" font-size="11.5" fill="${MUTED}">All ink, accent and glass pairs pass the contrast unit gate (450 assertions).</text>
  <line x1="64" y1="1114" x2="1536" y2="1114" stroke="${INK}" stroke-opacity=".12"/>
  <text x="64" y="1144" font-size="11" fill="${MUTED}" letter-spacing="2">PRISM LUMINOUS GLASS DESIGN BOARD · IMPORT INTO FIGMA AS EDITABLE VECTORS · ALL CONTENT IS PLACEHOLDER TEMPLATE COPY</text>
  <rect width="${W}" height="${H}" filter="url(#grain)" opacity=".42" style="mix-blend-mode:multiply"/>
</svg>`;
  return s;
}
function componentBoard() {
  const W = 1600, H = 1280;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif">
  <defs>
    ${grain}
    <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10Z" fill="${MUTED}"/></marker>
    <linearGradient id="cta" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4338CA"/><stop offset="1" stop-color="#2F2AA8"/></linearGradient>
    <radialGradient id="haloA" cx="8%" cy="0%" r="62%"><stop offset="0" stop-color="#42DFFF" stop-opacity=".42"/><stop offset="1" stop-color="#42DFFF" stop-opacity="0"/></radialGradient>
    <radialGradient id="haloB" cx="95%" cy="4%" r="56%"><stop offset="0" stop-color="#635BFF" stop-opacity=".38"/><stop offset="1" stop-color="#635BFF" stop-opacity="0"/></radialGradient>
    <radialGradient id="haloC" cx="60%" cy="102%" r="60%"><stop offset="0" stop-color="#FF6BCB" stop-opacity=".26"/><stop offset="1" stop-color="#FF6BCB" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="#F4F6FF"/>
  <rect width="${W}" height="${H}" fill="url(#haloA)"/>
  <rect width="${W}" height="${H}" fill="url(#haloB)"/>
  <rect width="${W}" height="${H}" fill="url(#haloC)"/>
  <text x="64" y="80" font-family="Georgia, serif" font-size="54" fill="${INK}">PRISM — Luminous Glass Architecture &amp; Components</text>
  <text x="66" y="116" font-size="14" fill="${MUTED}" letter-spacing="4">ASTRO STATIC MULTIPAGE · LUMINOUS GLASS SYSTEM · ONE CONTACT ISLAND · URL-SYNCED FILTERS · ACCESSIBLE LIGHTBOX</text>
  <line x1="64" y1="140" x2="1536" y2="140" stroke="${INK}" stroke-opacity=".15"/>

  <rect x="64" y="166" width="906" height="438" rx="26" fill="#FFFFFF" fill-opacity=".78" stroke="#FFFFFF" stroke-opacity=".96"/>
  <text x="92" y="202" font-size="11" fill="${MUTED}" letter-spacing="3">INFORMATION ARCHITECTURE · 36 STATIC ROUTES (EN + /zh/ MIRROR)</text>
  <g font-size="12.5" font-weight="700" fill="${INK}">
    <rect x="94" y="228" width="170" height="66" rx="16" fill="#E6E1FF" stroke="#FFFFFF" stroke-opacity=".9"/><text x="110" y="255">Home /</text><text x="110" y="276" font-size="10" font-weight="500" fill="${MUTED}">hero · fields · 3 featured</text>
    <rect x="336" y="228" width="182" height="66" rx="16" fill="#D6F2FE" stroke="#FFFFFF" stroke-opacity=".9"/><text x="352" y="255">Work index /work/</text><text x="352" y="276" font-size="10" font-weight="500" fill="${MUTED}">?category= × ?format= · 6 cards · 4 collections</text>
    <rect x="590" y="228" width="336" height="66" rx="16" fill="#D2F3F0" stroke="#FFFFFF" stroke-opacity=".9"/><text x="606" y="255">Case study /work/project-0N/ ×6</text><text x="606" y="276" font-size="10" font-weight="500" fill="${MUTED}">3 case studies (TL;DR + 3 decisions) · 3 project notes</text>
    <rect x="94" y="346" width="252" height="62" rx="16" fill="#FDF0C8" stroke="#FFFFFF" stroke-opacity=".9"/><text x="110" y="372">Archive /archive/</text><text x="110" y="391" font-size="10" font-weight="500" fill="${MUTED}">?type= × ?collection= · 8/9-row metadata · #asset</text>
    <rect x="368" y="346" width="252" height="62" rx="16" fill="#E6E1FF" stroke="#FFFFFF" stroke-opacity=".9"/><text x="384" y="372">About /about/</text><text x="384" y="391" font-size="10" font-weight="500" fill="${MUTED}">story · matrix · collaboration · 9 honors</text>
    <rect x="642" y="346" width="284" height="62" rx="16" fill="#FDE1EF" stroke="#FFFFFF" stroke-opacity=".9"/><text x="658" y="372">Contact /contact/</text><text x="658" y="391" font-size="10" font-weight="500" fill="${MUTED}">React island · /collaborate/ · privacy</text>
    <rect x="94" y="448" width="420" height="56" rx="14" fill="${COLORS.soft}" stroke="#FFFFFF" stroke-opacity=".9"/><text x="110" y="472" font-size="12" fill="${INK}">Footer: 3 palettes · email · CV · collaborate · credits</text><text x="110" y="491" font-size="10" font-weight="500" fill="${MUTED}">Local preference prism:mood · no tracking cookies</text>
    <rect x="536" y="448" width="390" height="56" rx="14" fill="${COLORS.soft}" stroke="#FFFFFF" stroke-opacity=".9"/><text x="552" y="472" font-size="12" fill="${INK}">Privacy /privacy/ · 404.html · /zh/404/</text><text x="552" y="491" font-size="10" font-weight="500" fill="${MUTED}">Legacy /#work → /work/ via head script</text>
  </g>`;
  s += `${arrow(266, 262, 326, 262)}${arrow(520, 262, 580, 262)}
  ${arrow(180, 296, 180, 336)}${arrow(370, 296, 430, 336)}${arrow(600, 296, 700, 336)}
  <text x="320" y="531" font-size="10.5" fill="${MUTED}" letter-spacing="1.2">+ /collaborate/ &amp; 4 /collections/[product|web|brand|motion]/ hubs · 36 HTML / 34 sitemap</text>

  <rect x="1000" y="166" width="536" height="438" rx="26" fill="#FFFFFF" fill-opacity=".78" stroke="#FFFFFF" stroke-opacity=".96"/>
  <text x="1028" y="202" font-size="11" fill="${MUTED}" letter-spacing="3">RUNTIME BOUNDARY · LEAST JAVASCRIPT</text>
  <text x="1028" y="242" font-family="Georgia, serif" font-size="30" fill="${INK}">Static HTML first.</text>
  <text x="1028" y="266" font-size="12.5" fill="${INK}">Home, Work, Case, About, Privacy ship 0 external JS (tiny inline motion only).</text>
  <text x="1028" y="288" font-size="12.5" fill="${INK}">Archive loads one 1.8 KB gzip filter/lightbox module.</text>
  <text x="1028" y="310" font-size="12.5" fill="${INK}">Contact hydrates one visible React island (70.1 KB gzip incl. runtime).</text>
  <rect x="1028" y="334" width="480" height="84" rx="16" fill="#F1F5FF" stroke="#FFFFFF" stroke-opacity=".9"/>
  <text x="1048" y="360" font-size="11" font-weight="700" fill="${INK}" letter-spacing="1">CONTACT ISLAND · client:visible</text>
  <text x="1048" y="381" font-size="11" fill="${MUTED}">Client validation → POST /api/contact → 200 success</text>
  <text x="1048" y="399" font-size="11" fill="${MUTED}">400 field errors · 429 alert · 503/catch → prefilled mailto</text>
  <text x="1028" y="452" font-family="Georgia, serif" font-size="22" fill="${INK}">Progressive enhancement, not a SPA.</text>
  <text x="1028" y="478" font-size="12" fill="${MUTED}">Filters sync URL only when JS runs; all cards remain in HTML.</text>
  <text x="1028" y="500" font-size="12" fill="${MUTED}">Native &lt;dialog&gt; for mobile nav and archive lightbox.</text>
  <text x="1028" y="522" font-size="12" fill="${MUTED}">Video never autoplays; Escape and backdrop close.</text>
  <text x="1028" y="560" font-size="10.5" fill="${MUTED}" letter-spacing="1.4">GATES · validate-content · astro check · eslint · 20 unit · 362 e2e · axe 16</text>

  <text x="64" y="650" font-size="11" fill="${MUTED}" letter-spacing="3">COMPONENT LANGUAGE · LUMINOUS GLASS SURFACES, INK TYPE, ONE ACCENT PAIR</text>
  <g>
    <rect x="64" y="672" width="452" height="386" rx="24" fill="#FFFFFF" fill-opacity=".78" stroke="#FFFFFF" stroke-opacity=".96"/>
    <rect x="84" y="692" width="412" height="172" rx="18" fill="#FDF0C8"/>
    <circle cx="290" cy="778" r="48" fill="#E0A21A"/><circle cx="290" cy="778" r="24" fill="#FFFFFF"/><circle cx="290" cy="778" r="12" fill="#5A3E00" opacity=".6"/>
    <text x="88" y="894" font-size="10" fill="${MUTED}" letter-spacing="1.5" font-family="'Courier New', monospace">01 — BRAND &amp; VISUAL · [ YYYY ]</text>
    <text x="88" y="932" font-family="Georgia, serif" font-size="34" fill="${INK}">[ Project 03 name ]</text>
    <text x="88" y="960" font-size="13" font-weight="600" fill="${INK}">[ Outcome-led headline 03 — one line on the change. ]</text>
    <text x="88" y="984" font-size="12" fill="${MUTED}">[ Two-line summary: what it is, who it serves. ]</text>
    <rect x="88" y="1000" width="102" height="30" rx="15" fill="#E6E1FF"/><text x="101" y="1020" font-size="11" font-weight="700" fill="#3326B8">[ +18% ] metric</text>
    <text x="208" y="1020" font-size="12" font-weight="700" fill="${INK}">View case study →</text>
  </g>
  <g>
    <rect x="540" y="672" width="458" height="386" rx="24" fill="#FFFFFF" fill-opacity=".78" stroke="#FFFFFF" stroke-opacity=".96"/>
    <text x="564" y="706" font-size="11" fill="#3326B8" letter-spacing="1.5" font-weight="700">DECISION 01</text>
    <text x="564" y="744" font-family="Georgia, serif" font-size="30" fill="${INK}">[ Decision 01 title ]</text>
    <rect x="564" y="766" width="410" height="122" rx="16" fill="#F1F5FF" stroke="#FFFFFF" stroke-opacity=".9"/>
    <text x="582" y="794" font-size="10" fill="${MUTED}" letter-spacing="1.2" font-family="'Courier New', monospace">TENSION</text><text x="650" y="794" font-size="12" fill="${INK}">[ Where two goals conflicted. ]</text>
    <text x="582" y="822" font-size="10" fill="${MUTED}" letter-spacing="1.2" font-family="'Courier New', monospace">DECISION</text><text x="650" y="822" font-size="12" fill="${INK}">[ What you decided and did. ]</text>
    <text x="582" y="850" font-size="10" fill="${MUTED}" letter-spacing="1.2" font-family="'Courier New', monospace">WHY</text><text x="650" y="850" font-size="12" fill="${INK}">[ Why this trade-off; alternatives. ]</text>
    <text x="582" y="878" font-size="10" fill="${MUTED}" letter-spacing="1.2" font-family="'Courier New', monospace">EVIDENCE</text><text x="650" y="878" font-size="12" fill="${INK}">[ Data, prototype or user feedback. ]</text>
    <text x="564" y="922" font-size="11" fill="${MUTED}">Scannable four-row definition list — no hidden accordions.</text>
    <rect x="564" y="948" width="212" height="40" rx="20" fill="url(#cta)"/><text x="588" y="974" font-size="12.5" font-weight="700" fill="#FFFFFF">Read reflection</text>
    <rect x="790" y="948" width="184" height="40" rx="20" fill="#FFFFFF" stroke="${INK}" stroke-opacity=".16"/><text x="814" y="974" font-size="12.5" font-weight="700" fill="${INK}">Download CV</text>
  </g>
  <g>
    <rect x="1026" y="672" width="510" height="386" rx="24" fill="#FFFFFF" fill-opacity=".78" stroke="#FFFFFF" stroke-opacity=".96"/>
    <rect x="1048" y="694" width="204" height="180" rx="14" fill="#FDE3DB"/>
    <circle cx="1150" cy="766" r="46" fill="#F07A55"/><circle cx="1150" cy="766" r="22" fill="#FFFFFF"/><rect x="1070" y="826" width="96" height="26" rx="13" fill="#FFFFFF" opacity=".85"/>
    <text x="1048" y="896" font-size="10" fill="${MUTED}" font-family="'Courier New', monospace">IMAGES · STILL IMAGE</text>
    <text x="1276" y="712" font-size="10" fill="${MUTED}" letter-spacing="1.5">LIGHTBOX · NATIVE DIALOG</text>
    <text x="1276" y="748" font-family="Georgia, serif" font-size="26" fill="${INK}">[ IMAGE 01 TITLE ]</text>
    <text x="1276" y="780" font-size="11" fill="${MUTED}">MEDIUM</text><text x="1276" y="796" font-size="12" fill="${INK}">[ MEDIUM ]</text>
    <text x="1418" y="780" font-size="11" fill="${MUTED}">SIZE</text><text x="1418" y="796" font-size="12" fill="${INK}">800 × 1000</text>
    <text x="1276" y="832" font-size="11" fill="${MUTED}">COLLECTION · ADDED · LICENSING</text><text x="1276" y="852" font-size="12" fill="${INK}">Deep-linked by #asset-id</text>
    <text x="1276" y="884" font-size="11.5" fill="${MUTED}">Hash + arrow keys + focus return</text>
    <rect x="1048" y="960" width="150" height="40" rx="20" fill="#D6F2FE"/><text x="1074" y="985" font-size="12" font-weight="700" fill="#0B4A70">Filter chip 02</text>
    <rect x="1210" y="960" width="126" height="40" rx="20" fill="#E6E1FF"/><text x="1234" y="985" font-size="12" font-weight="700" fill="#3326B8">Primary CTA</text>
    <rect x="1348" y="960" width="164" height="40" rx="20" fill="url(#cta)"/><text x="1375" y="985" font-size="12" font-weight="700" fill="#FFFFFF">Send message</text>
  </g>

  <rect x="64" y="1090" width="1472" height="104" rx="22" fill="#FFFFFF" fill-opacity=".78" stroke="#FFFFFF" stroke-opacity=".96"/>
  <text x="92" y="1124" font-size="11" fill="${MUTED}" letter-spacing="3">VERIFIED BUDGETS</text>
  <text x="92" y="1158" font-family="'Courier New', monospace" font-size="14" fill="${INK}">CSS 19.3 KB gzip · home/work/case/about/privacy/collab/collections 0 KB external JS · archive 1.8 KB · contact 70.1 KB · dist 2.37 MiB / 82 files</text>
  <text x="92" y="1180" font-size="11.5" fill="${MUTED}">20 unit tests · 450 contrast checks · 362 Playwright checks · axe 0 WCAG A/AA violations across 16 pages · 36 HTML routes / 34 sitemap</text>

  <line x1="64" y1="1222" x2="1536" y2="1222" stroke="${INK}" stroke-opacity=".12"/>
  <text x="64" y="1252" font-size="11" fill="${MUTED}" letter-spacing="2">PRISM LUMINOUS GLASS DESIGN BOARD · 2026-12-23 · IMPORT INTO FIGMA AS EDITABLE VECTORS · ALL COPY IS PLACEHOLDER TEMPLATE CONTENT</text>
  <rect width="${W}" height="${H}" filter="url(#grain)" opacity=".42" style="mix-blend-mode:multiply"/>
</svg>`;
  return s;
}
const COLORS = { soft: '#F1F5FF' };

await mkdir(OUT, { recursive: true });
await writeFile(path.join(OUT, 'prism-v4-moodboard.svg'), moodBoard(), 'utf8');
await writeFile(path.join(OUT, 'prism-v4-components.svg'), componentBoard(), 'utf8');
console.log('Luminous Glass design boards written to docs/figma/');
