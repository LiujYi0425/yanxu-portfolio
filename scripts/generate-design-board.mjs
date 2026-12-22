/**
 * Figma-importable SVG design boards for PRISM v3 (light matte pastel).
 * Usage: node scripts/generate-design-board.mjs
 * Output: docs/figma/prism-v3-moodboard.svg, docs/figma/prism-v3-components.svg
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs', 'figma');
const INK = '#2C2925';
const MUTED = '#6C6257';
const MOODS = [
  { id: 'oat', name: 'Oat Garden', zh: '燕麦花园', bg: '#F3EEE5', paper: '#FBF8F2',
    accents: ['#8FA98C', '#D9956F', '#E3C77A', '#9BB7C9', '#B9A7C9', '#D9A3A6', '#84B8A8'] },
  { id: 'porcelain', name: 'Porcelain Sky', zh: '瓷白晴空', bg: '#F5F6F2', paper: '#FCFCF9',
    accents: ['#9DC5DA', '#9CCBB7', '#E6D48F', '#B7B3DB', '#E4B4BF', '#94C7C2', '#E5AA8F'] },
  { id: 'clay', name: 'Rice &amp; Clay', zh: '宣纸陶土', bg: '#F4EDE3', paper: '#FCF8F1',
    accents: ['#A8AD7C', '#D69A78', '#DDBB6C', '#93A6BC', '#D6A5A0', '#B79B82', '#8FBAA5'] },
];
const grain = `<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".82" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.28 0 0 0 0 0.23 0 0 0 0 0.17 0 0 0 0.22 0"/></filter>`;

function moodBoard() {
  const W = 1600, H = 1220;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif">
  <defs>${grain}</defs>
  <rect width="${W}" height="${H}" fill="#F7F3EB"/>
  <text x="64" y="86" font-family="Georgia, serif" font-size="56" fill="${INK}">PRISM v3 — Light Matte Paper</text>
  <text x="66" y="122" font-size="15" fill="${MUTED}" letter-spacing="4">MOODBOARD · THREE LIGHT MOODS · SEVEN PASTELS EACH · FRONT / BACK TYPOGRAPHY</text>
  <line x1="64" y1="144" x2="1536" y2="144" stroke="${INK}" stroke-opacity=".15"/>`;
  MOODS.forEach((m, mi) => {
    const y = 178 + mi * 250;
    s += `<rect x="64" y="${y}" width="1472" height="218" rx="28" fill="${m.bg}" stroke="${INK}" stroke-opacity=".08"/>
    <text x="96" y="${y + 44}" font-family="Georgia, serif" font-size="30" fill="${INK}">${m.name}</text>
    <text x="96" y="${y + 68}" font-size="13" fill="${MUTED}" letter-spacing="2">${m.zh.toUpperCase()} · BASE ${m.bg} · PAPER ${m.paper}</text>`;
    m.accents.forEach((hex, i) => {
      const cx = 128 + i * 132, cy = y + 116;
      s += `<circle cx="${cx}" cy="${cy}" r="36" fill="${hex}"/>
      <rect x="${cx - 34}" y="${cy + 46}" width="68" height="22" rx="11" fill="${m.paper}" opacity=".8"/>
      <text x="${cx}" y="${cy + 61}" text-anchor="middle" font-size="10" fill="${INK}" letter-spacing="1">${hex}</text>`;
    });
    s += `<rect x="1090" y="${y + 30}" width="410" height="158" rx="22" fill="${m.paper}" opacity=".82" stroke="#fff" stroke-opacity=".7"/>
    <rect x="1090" y="${y + 30}" width="410" height="158" rx="22" fill="none" stroke="${INK}" stroke-opacity=".1"/>
    <text x="1116" y="${y + 70}" font-family="Georgia, serif" font-size="37" fill="${INK}">Make it quiet.</text>
    <text x="1116" y="${y + 100}" font-size="15" font-weight="600" fill="${INK}">Manrope · soft interface copy &amp; body text</text>
    <text x="1116" y="${y + 124}" font-family="'Courier New', monospace" font-size="11" fill="${MUTED}" letter-spacing="2">DM MONO · EYEBROW / DATA / COOKIE</text>
    <text x="1116" y="${y + 156}" font-size="15" fill="${INK}" opacity=".72">磨砂纸感 · Matte frosted paper, no gloss</text>`;
  });
  const ty = 960;
  s += `<rect x="64" y="${ty}" width="720" height="206" rx="26" fill="#FBF8F2" stroke="${INK}" stroke-opacity=".1"/>
  <text x="92" y="${ty + 42}" font-size="11" fill="${MUTED}" letter-spacing="3">TYPOGRAPHY MIX</text>
  <text x="92" y="${ty + 96}" font-family="Georgia, serif" font-size="54" fill="${INK}">Instrument Serif</text>
  <text x="92" y="${ty + 134}" font-size="22" font-weight="600" fill="${INK}">Manrope Variable — readable, even, modern</text>
  <text x="92" y="${ty + 168}" font-family="'Courier New', monospace" font-size="14" fill="${MUTED}" letter-spacing="2">DM MONO · 0123456789 · EYEBROWS</text>
  <text x="92" y="${ty + 194}" font-family="Georgia, serif" font-size="20" fill="${INK}">中文点缀：作 誉 能 迹 藏 信 · Noto Serif SC subset</text>
  <rect x="816" y="${ty}" width="720" height="206" rx="26" fill="#FBF8F2" stroke="${INK}" stroke-opacity=".1"/>
  <text x="844" y="${ty + 42}" font-size="11" fill="${MUTED}" letter-spacing="3">MATERIAL RULES</text>
  <text x="844" y="${ty + 82}" font-size="18" font-weight="600" fill="${INK}">1. Frosted paper: blur 18–24px, warm white 62–80%</text>
  <text x="844" y="${ty + 112}" font-size="18" font-weight="600" fill="${INK}">2. Grain via SVG noise + multiply, never gloss</text>
  <text x="844" y="${ty + 142}" font-size="18" font-weight="600" fill="${INK}">3. Pastel fills only; deep ink for text &amp; buttons</text>
  <text x="844" y="${ty + 172}" font-size="18" font-weight="600" fill="${INK}">4. Warm diffuse shadows, 1px low-contrast edges</text>
  <text x="844" y="${ty + 196}" font-size="13" fill="${MUTED}">Import this SVG into Figma as editable vectors.</text>
  <rect width="${W}" height="${H}" filter="url(#grain)" opacity=".55" style="mix-blend-mode:multiply"/>
</svg>`;
  return s;
}

function componentBoard() {
  const W = 1600, H = 1320;
  const colors = ['#E4EDE0', '#F7E4D6', '#F8EFD8', '#E5EEF4', '#EEE8F3', '#F7E8E7'];
  const inks = ['#34533A', '#7A3F22', '#6B5214', '#2F546D', '#533F6B', '#7A3F43'];
  const effects = [
    ['01 · BLOOM', ['Pastel halo expands behind the card;', 'pigment wash drifts across the media.']],
    ['02 · FOCUS', ['Pointer spotlight follows the card;', 'sibling cards soften and desaturate.']],
    ['03 · RIPPLE', ['Water-drop rings expand from the click;', 'media blooms with the accent tint.']],
    ['04 · SPRING', ['Card and image follow the pointer,', 'then settle back with elastic damping.']],
    ['05 · SLIDE', ['Caption, index and colour wash slide', 'into new positions on hover.']],
    ['06 · FLOW', ['Animated pastel border travels', 'around the card edge.']],
  ];
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif">
  <defs>${grain}
    <linearGradient id="flow" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8FA98C"/><stop offset=".5" stop-color="#D9956F"/><stop offset="1" stop-color="#9BB7C9"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="#F7F3EB"/>
  <text x="64" y="84" font-family="Georgia, serif" font-size="54" fill="${INK}">PRISM v3 — Cards, Effects &amp; Surfaces</text>
  <text x="66" y="120" font-size="14" fill="${MUTED}" letter-spacing="4">SIX CARD EFFECTS · FILL GRAMMARS · DRAWERS · COOKIE SLIP · ALL MATTE FROSTED PAPER</text>
  <line x1="64" y1="142" x2="1536" y2="142" stroke="${INK}" stroke-opacity=".15"/>`;
  effects.forEach(([title, lines], i) => {
    const x = 64 + (i % 3) * 500, y = 176 + Math.floor(i / 3) * 270;
    const soft = colors[i], ink = inks[i];
    s += `<g>
      <rect x="${x + 8}" y="${y + 14}" width="452" height="234" rx="30" fill="${soft}" opacity=".55" filter="none"/>
      <rect x="${x}" y="${y}" width="452" height="234" rx="30" fill="#FCF9F3" stroke="${i === 5 ? 'url(#flow)' : '#fff'}" stroke-width="${i === 5 ? 3 : 1.5}"/>
      <rect x="${x}" y="${y}" width="452" height="234" rx="30" fill="none" stroke="${INK}" stroke-opacity=".1"/>
      <rect x="${x + 16}" y="${y + 16}" width="200" height="132" rx="18" fill="${soft}"/>
      <circle cx="${x + 116}" cy="${y + 82}" r="38" fill="${ink}" opacity=".85"/>
      <circle cx="${x + 116}" cy="${y + 82}" r="16" fill="#FCF9F3" opacity=".85"/>
      <text x="${x + 238}" y="${y + 54}" font-family="Georgia, serif" font-size="24" fill="${INK}">${title}</text>
      <text x="${x + 238}" y="${y + 80}" font-size="12" fill="${MUTED}" letter-spacing="1">DATA-EFFECT</text>
      <rect x="${x + 20}" y="${y + 170}" width="412" height="46" rx="14" fill="${soft}" opacity=".7"/>
      <text x="${x + 34}" y="${y + 190}" font-size="12.5" fill="${INK}" font-weight="600">${lines[0]}</text>
      <text x="${x + 34}" y="${y + 207}" font-size="12.5" fill="${INK}" font-weight="600">${lines[1]}</text>
    </g>`;
  });
  const y = 744;
  s += `<rect x="64" y="${y}" width="720" height="500" rx="28" fill="#FBF8F2" stroke="${INK}" stroke-opacity=".1"/>
  <text x="92" y="${y + 40}" font-size="11" fill="${MUTED}" letter-spacing="3">BUTTON FILL GRAMMARS</text>`;
  const btns = [
    ['Primary · ink wash fills from bottom, arrow slides', INK, '#FBF8F2'],
    ['Glass · paper lift, hairline + ripple on press', '#F1EAE0', INK],
    ['Filter chip · pastel slide + count', '#E4EDE0', '#34533A'],
    ['Link · underline mask expands', 'transparent', INK],
  ];
  btns.forEach(([label, bg, fg], i) => {
    const by = y + 68 + i * 74;
    s += `<rect x="92" y="${by}" width="270" height="46" rx="23" fill="${bg}" stroke="${INK}" stroke-opacity=".18"/>
    <text x="227" y="${by + 28}" text-anchor="middle" font-size="14" font-weight="700" fill="${fg}">${['Explore work →', 'Open overview', 'Web &amp; Apps  02', 'Read privacy note'][i]}</text>
    <text x="384" y="${by + 22}" font-size="12.5" font-weight="600" fill="${INK}">${label.split(' · ')[0]}</text>
    <text x="384" y="${by + 40}" font-size="11.5" fill="${MUTED}">${label.split(' · ')[1]}</text>`;
  });
  s += `<rect x="816" y="${y}" width="720" height="500" rx="28" fill="#FBF8F2" stroke="${INK}" stroke-opacity=".1"/>
  <text x="844" y="${y + 40}" font-size="11" fill="${MUTED}" letter-spacing="3">DRAWER &amp; COOKIE NOTE</text>
  <rect x="844" y="${y + 66}" width="300" height="404" rx="26" fill="#FCF9F3" stroke="${INK}" stroke-opacity=".12"/>
  <line x1="872" y1="${y + 102}" x2="1076" y2="${y + 102}" stroke="${INK}" stroke-opacity=".12"/>
  <rect x="872" y="${y + 120}" width="214" height="18" rx="9" fill="${INK}" opacity=".82"/>
  <rect x="872" y="${y + 150}" width="150" height="11" rx="5" fill="${MUTED}" opacity=".5"/>
  <rect x="872" y="${y + 184}" width="242" height="116" rx="16" fill="#EEE8F3"/>
  <circle cx="993" cy="${y + 242}" r="34" fill="#B9A7C9"/>
  <rect x="872" y="${y + 318}" width="242" height="10" rx="5" fill="${INK}" opacity=".14"/>
  <rect x="872" y="${y + 338}" width="190" height="10" rx="5" fill="${INK}" opacity=".1"/>
  <rect x="872" y="${y + 386}" width="152" height="38" rx="19" fill="${INK}"/>
  <text x="948" y="${y + 410}" text-anchor="middle" font-size="12" font-weight="700" fill="#FBF8F2">Visit project →</text>
  <text x="1176" y="${y + 86}" font-family="Georgia, serif" font-size="28" fill="${INK}">Drawers, not modals</text>
  <text x="1176" y="${y + 116}" font-size="13.5" fill="${MUTED}">Native &lt;dialog&gt; · right sheet / bottom sheet</text>
  <text x="1176" y="${y + 138}" font-size="13.5" fill="${MUTED}">Esc + backdrop close · focus returns</text>
  <rect x="1176" y="${y + 168}" width="330" height="118" rx="20" fill="#F1EAE0" stroke="${INK}" stroke-opacity=".1"/>
  <text x="1196" y="${y + 200}" font-size="13" font-weight="700" fill="${INK}">Cookie slip · 饼</text>
  <text x="1196" y="${y + 224}" font-size="11.5" fill="${MUTED}">Hover bloom · press ripple · Customize opens</text>
  <text x="1196" y="${y + 242}" font-size="11.5" fill="${MUTED}">a pastel preferences drawer with spring height.</text>
  <text x="1196" y="${y + 266}" font-size="11.5" fill="${MUTED}">Accept → prism:cookie-choice; no tracking.</text>
  <text x="1176" y="${y + 336}" font-size="11" fill="${MUTED}" letter-spacing="2">SOURCES (VERIFIED)</text>
  <text x="1176" y="${y + 360}" font-size="12.5" fill="${INK}">Paper Shaders · Apache-2.0 · Motion · MIT</text>
  <text x="1176" y="${y + 382}" font-size="12.5" fill="${INK}">Magic UI ideas (ripple/beam) · MIT · Lenis · MIT</text>
  <text x="1176" y="${y + 404}" font-size="12.5" fill="${INK}">Number Flow · MIT · canvas-confetti · ISC</text>
  <rect x="64" y="1268" width="1472" height="1" fill="${INK}" opacity=".12"/>
  <text x="64" y="1296" font-size="11" fill="${MUTED}" letter-spacing="2">PRISM v3 DESIGN BOARD · 2026-12-22 · IMPORT INTO FIGMA AS VECTOR · ALL COPY &amp; DATA ARE PLACEHOLDERS</text>
  <rect width="${W}" height="${H}" filter="url(#grain)" opacity=".55" style="mix-blend-mode:multiply"/>
</svg>`;
  return s;
}

await mkdir(OUT, { recursive: true });
await writeFile(path.join(OUT, 'prism-v3-moodboard.svg'), moodBoard(), 'utf8');
await writeFile(path.join(OUT, 'prism-v3-components.svg'), componentBoard(), 'utf8');
console.log('design boards written to docs/figma/');
