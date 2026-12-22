/**
 * Procedural original placeholder artwork for PRISM v2 (no AI images, no external assets).
 * Generates abstract luminous glass SVGs for work covers, image/video/IP asset slots,
 * the profile visual and the Open Graph image.
 *
 * Usage: node scripts/generate-art.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = (...parts) => path.join(ROOT, 'public', ...parts);

const PALETTES = {
  a1: ['#8b7bff', '#3ed8ff', '#ff7ac8'],
  a2: ['#3ed8ff', '#6ef3c5', '#8b7bff'],
  a3: ['#ff7ac8', '#ffb86b', '#8b7bff'],
  a4: ['#ffb86b', '#ff6b8b', '#3ed8ff'],
  a5: ['#6ef3c5', '#5aa7ff', '#ff7ac8'],
  a6: ['#6c6cff', '#ff7ad9', '#3ed8ff'],
};

const FONT = `font-family="Sora, 'Helvetica Neue', Arial, sans-serif"`;
const MONO = `font-family="'DM Mono', Consolas, monospace"`;

function defs(a, b, c, { blur = 64 } = {}) {
  return `
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#050714"/>
      <stop offset=".52" stop-color="#0c1132"/>
      <stop offset="1" stop-color="#050714"/>
    </linearGradient>
    <radialGradient id="orbA" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="${a}" stop-opacity=".95"/>
      <stop offset=".55" stop-color="${a}" stop-opacity=".32"/>
      <stop offset="1" stop-color="${a}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="orbB" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="${b}" stop-opacity=".9"/>
      <stop offset=".55" stop-color="${b}" stop-opacity=".28"/>
      <stop offset="1" stop-color="${b}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="orbC" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="${c}" stop-opacity=".88"/>
      <stop offset=".55" stop-color="${c}" stop-opacity=".26"/>
      <stop offset="1" stop-color="${c}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".34"/>
      <stop offset=".45" stop-color="#ffffff" stop-opacity=".06"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity=".18"/>
    </linearGradient>
    <linearGradient id="glassDark" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0a0e24" stop-opacity=".72"/>
      <stop offset="1" stop-color="#101838" stop-opacity=".34"/>
    </linearGradient>
    <linearGradient id="line" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${a}"/>
      <stop offset=".52" stop-color="${b}"/>
      <stop offset="1" stop-color="${c}"/>
    </linearGradient>
    <linearGradient id="sphere" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".9"/>
      <stop offset=".22" stop-color="${a}" stop-opacity=".92"/>
      <stop offset=".72" stop-color="${b}" stop-opacity=".85"/>
      <stop offset="1" stop-color="#0a0d24" stop-opacity=".95"/>
    </linearGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="${blur}"/></filter>
    <filter id="blurS"><feGaussianBlur stdDeviation="14"/></filter>
    <filter id="glow"><feGaussianBlur stdDeviation="22" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <pattern id="grid" width="64" height="64" patternUnits="userSpaceOnUse">
      <path d="M64 0H0V64" fill="none" stroke="#ffffff" stroke-opacity=".055"/>
    </pattern>
    <pattern id="dots" width="34" height="34" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.1" fill="#ffffff" fill-opacity=".16"/>
    </pattern>
  </defs>`;
}

function orbs(layout) {
  const sets = [
    [[860, 330, 330, 'orbA'], [1010, 560, 300, 'orbB'], [300, 700, 300, 'orbC']],
    [[240, 260, 320, 'orbA'], [940, 230, 280, 'orbC'], [720, 700, 340, 'orbB']],
    [[120, 440, 320, 'orbC'], [980, 420, 330, 'orbA'], [560, 760, 280, 'orbB']],
    [[960, 240, 330, 'orbB'], [170, 640, 320, 'orbA'], [620, 380, 220, 'orbC']],
    [[700, 220, 330, 'orbA'], [1010, 640, 300, 'orbC'], [200, 460, 290, 'orbB']],
    [[160, 260, 300, 'orbB'], [860, 240, 300, 'orbC'], [760, 660, 330, 'orbA']],
  ];
  return (sets[layout % sets.length] ?? sets[0])
    .map(([cx, cy, r, id]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})" filter="url(#blur)"/>`)
    .join('');
}

function coverScene(i) {
  switch (i % 6) {
    case 0:
      return `
      <g transform="rotate(-7 760 420)">
        <rect x="500" y="230" width="540" height="380" rx="58" fill="url(#glass)" stroke="#fff" stroke-opacity=".3" stroke-width="2"/>
        <rect x="534" y="266" width="200" height="26" rx="13" fill="#fff" fill-opacity=".22"/>
        <rect x="750" y="266" width="90" height="26" rx="13" fill="#fff" fill-opacity=".12"/>
        <circle cx="880" cy="466" r="104" fill="none" stroke="url(#line)" stroke-width="12"/>
        <circle cx="880" cy="466" r="46" fill="url(#sphere)" filter="url(#glow)"/>
        <path d="M548 542c90-62 190-70 300-24" fill="none" stroke="url(#line)" stroke-width="6" stroke-linecap="round" opacity=".85"/>
        <circle cx="622" cy="490" r="58" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-dasharray="5 9"/>
      </g>
      <circle cx="330" cy="520" r="192" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="2"/>
      <circle cx="330" cy="520" r="132" fill="none" stroke="url(#line)" stroke-width="6" opacity=".85"/>
      <path d="M330 348v344M158 520h344" stroke="#fff" stroke-opacity=".16" stroke-width="1.5"/>`;
    case 1:
      return `
      <g transform="rotate(-10 330 430)">
        <rect x="160" y="230" width="380" height="440" rx="46" fill="url(#glassDark)" stroke="#fff" stroke-opacity=".22" stroke-width="2"/>
        <rect x="196" y="276" width="120" height="120" rx="34" fill="url(#line)" opacity=".9"/>
        <rect x="196" y="428" width="268" height="18" rx="9" fill="#fff" fill-opacity=".5"/>
        <rect x="196" y="462" width="206" height="14" rx="7" fill="#fff" fill-opacity=".24"/>
        <rect x="196" y="500" width="240" height="14" rx="7" fill="#fff" fill-opacity=".18"/>
        <rect x="196" y="570" width="128" height="46" rx="23" fill="url(#line)"/>
      </g>
      <g transform="rotate(8 850 470)">
        <rect x="650" y="250" width="400" height="440" rx="52" fill="url(#glass)" stroke="#fff" stroke-opacity=".3" stroke-width="2"/>
        <circle cx="852" cy="438" r="104" fill="url(#sphere)" filter="url(#glow)"/>
        <rect x="700" y="586" width="200" height="18" rx="9" fill="#fff" fill-opacity=".45"/>
        <rect x="700" y="618" width="140" height="12" rx="6" fill="#fff" fill-opacity=".22"/>
      </g>
      <rect x="536" y="588" width="140" height="44" rx="22" fill="#0a0e24" fill-opacity=".68" stroke="#fff" stroke-opacity=".28"/>
      <rect x="560" y="606" width="92" height="8" rx="4" fill="url(#line)"/>`;
    case 2:
      return `
      <g>
        <circle cx="610" cy="420" r="290" fill="none" stroke="url(#line)" stroke-width="2.5" opacity=".9"/>
        <circle cx="610" cy="420" r="226" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="1.5" stroke-dasharray="3 10"/>
        <circle cx="610" cy="420" r="162" fill="none" stroke="url(#line)" stroke-width="8" opacity=".75"/>
        <path d="M610 232 792 420 610 608 428 420Z" fill="url(#glass)" stroke="#fff" stroke-opacity=".45" stroke-width="2.5"/>
        <path d="M610 232v376M428 420h364" stroke="#fff" stroke-opacity=".25" stroke-width="1.5"/>
        <circle cx="610" cy="420" r="58" fill="url(#sphere)" filter="url(#glow)"/>
        <circle cx="842" cy="300" r="16" fill="${'#fff'}" fill-opacity=".85"/>
        <circle cx="386" cy="548" r="11" fill="#fff" fill-opacity=".6"/>
        <rect x="852" y="478" width="180" height="92" rx="26" fill="url(#glassDark)" stroke="#fff" stroke-opacity=".24"/>
        <rect x="878" y="502" width="96" height="12" rx="6" fill="#fff" fill-opacity=".5"/>
        <rect x="878" y="528" width="126" height="10" rx="5" fill="#fff" fill-opacity=".22"/>
      </g>`;
    case 3:
      return `
      <g fill="none" stroke-linecap="round">
        <path d="M92 512c150-230 352-262 560-118s382 134 476-34" stroke="url(#line)" stroke-width="42" opacity=".5" filter="url(#blurS)"/>
        <path d="M92 512c150-230 352-262 560-118s382 134 476-34" stroke="url(#line)" stroke-width="10" opacity=".95"/>
        <path d="M100 592c160-200 344-220 544-92s372 124 476-6" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>
        <path d="M130 662c164-160 330-176 510-70s352 104 462 12" stroke="url(#line)" stroke-width="5" opacity=".65"/>
      </g>
      <g transform="rotate(-8 720 400)">
        <rect x="470" y="270" width="470" height="250" rx="46" fill="url(#glass)" stroke="#fff" stroke-opacity=".3" stroke-width="2"/>
        <circle cx="600" cy="396" r="58" fill="url(#sphere)" filter="url(#glow)"/>
        <rect x="694" y="352" width="190" height="22" rx="11" fill="#fff" fill-opacity=".6"/>
        <rect x="694" y="394" width="140" height="14" rx="7" fill="#fff" fill-opacity=".26"/>
        <rect x="694" y="424" width="164" height="14" rx="7" fill="#fff" fill-opacity=".18"/>
      </g>
      <circle cx="280" cy="300" r="68" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="2" stroke-dasharray="4 8"/>`;
    case 4:
      return `
      <g>
        <rect x="420" y="210" width="300" height="230" rx="44" fill="url(#glass)" stroke="#fff" stroke-opacity=".3" stroke-width="2"/>
        <circle cx="570" cy="325" r="64" fill="url(#sphere)" filter="url(#glow)"/>
        <rect x="740" y="270" width="330" height="170" rx="38" fill="url(#glassDark)" stroke="#fff" stroke-opacity=".24" stroke-width="2"/>
        <rect x="776" y="312" width="164" height="18" rx="9" fill="#fff" fill-opacity=".55"/>
        <rect x="776" y="346" width="228" height="12" rx="6" fill="#fff" fill-opacity=".24"/>
        <rect x="776" y="374" width="190" height="12" rx="6" fill="#fff" fill-opacity=".18"/>
        <rect x="420" y="480" width="650" height="168" rx="42" fill="url(#glass)" stroke="#fff" stroke-opacity=".28" stroke-width="2"/>
        <circle cx="502" cy="564" r="40" fill="none" stroke="url(#line)" stroke-width="8"/>
        <circle cx="502" cy="564" r="14" fill="#fff" fill-opacity=".8"/>
        <rect x="576" y="532" width="300" height="20" rx="10" fill="#fff" fill-opacity=".5"/>
        <rect x="576" y="570" width="220" height="14" rx="7" fill="#fff" fill-opacity=".24"/>
        <rect x="916" y="534" width="112" height="60" rx="30" fill="url(#line)"/>
      </g>
      <circle cx="252" cy="386" r="118" fill="none" stroke="url(#line)" stroke-width="3" stroke-dasharray="2 10"/>
      <circle cx="252" cy="386" r="54" fill="url(#sphere)" filter="url(#glow)"/>`;
    default:
      return `
      <g>
        <circle cx="760" cy="430" r="280" fill="none" stroke="url(#line)" stroke-width="12" opacity=".35"/>
        <circle cx="760" cy="430" r="232" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="2"/>
        <circle cx="760" cy="430" r="184" fill="url(#glassDark)" stroke="#fff" stroke-opacity=".3" stroke-width="2"/>
        <circle cx="760" cy="430" r="118" fill="none" stroke="url(#line)" stroke-width="8"/>
        <circle cx="760" cy="430" r="52" fill="url(#sphere)" filter="url(#glow)"/>
        <path d="M760 150v560M480 430h560" stroke="#fff" stroke-opacity=".18" stroke-width="1.5"/>
        <rect x="150" y="300" width="250" height="250" rx="56" fill="url(#glass)" stroke="#fff" stroke-opacity=".3" stroke-width="2" transform="rotate(12 275 425)"/>
        <rect x="196" y="356" width="118" height="18" rx="9" fill="#fff" fill-opacity=".55" transform="rotate(12 275 425)"/>
        <rect x="196" y="390" width="158" height="12" rx="6" fill="#fff" fill-opacity=".24" transform="rotate(12 275 425)"/>
        <rect x="196" y="446" width="120" height="36" rx="18" fill="url(#line)" transform="rotate(12 275 425)"/>
      </g>`;
  }
}

function coverSvg(i) {
  const n = String(i + 1).padStart(2, '0');
  const [a, b, c] = PALETTES[`a${i + 1}`];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900" role="img" aria-label="Project ${n} placeholder cover">
  ${defs(a, b, c)}
  <rect width="1200" height="900" fill="url(#bg)"/>
  <rect width="1200" height="900" fill="url(#grid)"/>
  <g>${orbs(i)}</g>
  <rect x="30" y="30" width="1140" height="840" rx="34" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="1.5"/>
  ${coverScene(i)}
  <g ${MONO} font-size="15" fill="#fff" fill-opacity=".62" letter-spacing="4">
    <text x="58" y="76">PRISM / PROJECT COVER</text>
    <text x="1142" y="76" text-anchor="end">SLOT ${n}</text>
  </g>
  <text x="1138" y="822" text-anchor="end" ${FONT} font-size="150" font-weight="700" fill="none" stroke="url(#line)" stroke-opacity=".7" stroke-width="1.6" letter-spacing="-4">${n}</text>
  <g ${FONT}>
    <text x="58" y="798" font-size="56" font-weight="700" fill="#ffffff" letter-spacing="-1.5">PROJECT ${n}</text>
    <text x="60" y="836" ${MONO} font-size="13" fill="#ffffff" fill-opacity=".58" letter-spacing="2">PLACEHOLDER COVER · 1200 × 900 · 4:3</text>
  </g>
  <rect x="60" y="122" width="9" height="60" rx="4.5" fill="url(#line)"/>
</svg>
`;
}

/* ---------------- Image slots (4:5) ---------------- */
function imageSvg(i) {
  const n = String(i + 1).padStart(2, '0');
  const [a, b, c] = PALETTES[`a${[1, 2, 4, 6][i]}`];
  const scenes = [
    `<g filter="url(#blur)"><ellipse cx="430" cy="380" rx="330" ry="240" fill="${a}" opacity=".55"/><ellipse cx="250" cy="720" rx="300" ry="220" fill="${c}" opacity=".45"/><ellipse cx="620" cy="760" rx="260" ry="180" fill="${b}" opacity=".4"/></g>
     <path d="M0 700c150-130 300-160 470-90s360 80 530-20v310H0Z" fill="url(#glass)" opacity=".5"/>
     <path d="M0 780c170-110 330-120 500-50s330 60 500-30v200H0Z" fill="#070a1c" fill-opacity=".55"/>
     <circle cx="560" cy="300" r="92" fill="url(#sphere)" filter="url(#glow)"/>
     <circle cx="560" cy="300" r="150" fill="none" stroke="url(#line)" stroke-width="2" stroke-dasharray="3 9"/>
     <g ${FONT} fill="#fff"><text x="60" y="640" font-size="66" font-weight="700" letter-spacing="-2">IMAGE ${n}</text></g>`,
    `<g fill="none" stroke-linecap="round">
       <path d="M120 690c-40-280 180-470 420-420s350 260 260 470-460 240-620 20" stroke="url(#line)" stroke-width="64" opacity=".55" filter="url(#blurS)"/>
       <path d="M120 690c-40-280 180-470 420-420s350 260 260 470-460 240-620 20" stroke="url(#line)" stroke-width="18"/>
       <path d="M210 660c-24-200 130-330 300-300s250 190 190 340-340 170-470 0" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>
     </g>
     <rect x="250" y="310" width="300" height="300" rx="80" fill="url(#glass)" stroke="#fff" stroke-opacity=".3" stroke-width="2" transform="rotate(14 400 460)"/>
     <circle cx="400" cy="460" r="62" fill="url(#sphere)" filter="url(#glow)"/>
     <text x="60" y="900" ${FONT} font-size="66" font-weight="700" fill="#fff" letter-spacing="-2">GLAZE ${n}</text>`,
    `<g stroke="#fff" stroke-opacity=".18" stroke-width="1.5">
       <path d="M120 200h560M120 360h560M120 520h560M120 680h560M220 140v600M380 140v600M540 140v600M680 140v600"/>
     </g>
     <rect x="160" y="190" width="250" height="330" rx="34" fill="url(#glass)" stroke="#fff" stroke-opacity=".32" stroke-width="2"/>
     <rect x="380" y="370" width="260" height="330" rx="34" fill="url(#glassDark)" stroke="#fff" stroke-opacity=".26" stroke-width="2" transform="rotate(-7 510 535)"/>
     <circle cx="520" cy="330" r="112" fill="url(#sphere)" filter="url(#glow)"/>
     <polline/>
     <text x="60" y="900" ${FONT} font-size="66" font-weight="700" fill="#fff" letter-spacing="-2">LATTICE ${n}</text>`,
    `<circle cx="500" cy="340" r="210" fill="url(#orbA)" filter="url(#blur)"/>
     <circle cx="500" cy="340" r="108" fill="url(#sphere)" filter="url(#glow)"/>
     <circle cx="500" cy="340" r="170" fill="none" stroke="url(#line)" stroke-width="3"/>
     <circle cx="500" cy="340" r="220" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.5" stroke-dasharray="3 10"/>
     <g stroke="url(#line)" stroke-width="5" stroke-linecap="round" opacity=".85">
       <path d="M140 640h300M180 690h420M120 740h260M320 790h360M160 840h540M260 590h160"/>
     </g>
     <text x="60" y="900" ${FONT} font-size="66" font-weight="700" fill="#fff" letter-spacing="-2">NIGHT ${n}</text>`,
  ];
  const scene = (scenes[i] ?? scenes[0]).replace('<polline/>', '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" role="img" aria-label="Image ${n} placeholder">
  ${defs(a, b, c)}
  <rect width="800" height="1000" fill="url(#bg)"/>
  <rect width="800" height="1000" fill="url(#dots)"/>
  <rect x="26" y="26" width="748" height="948" rx="34" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="1.5"/>
  ${scene}
  <g ${MONO} font-size="13" fill="#fff" fill-opacity=".6" letter-spacing="3">
    <text x="52" y="72">PRISM / IMAGE ASSET</text>
    <text x="748" y="72" text-anchor="end">SLOT ${n}</text>
    <text x="52" y="954">PLACEHOLDER · 800 × 1000 · 4:5</text>
  </g>
</svg>
`;
}

/* ---------------- Motion posters (16:9) ---------------- */
function posterSvg(i) {
  const n = String(i + 1).padStart(2, '0');
  const palKey = i === 0 ? 'a1' : 'a6';
  const [a, b, c] = PALETTES[palKey];
  const orb = i === 0
    ? `<circle cx="920" cy="330" r="290" fill="url(#orbA)" filter="url(#blur)"/><circle cx="1010" cy="470" r="220" fill="url(#orbB)" filter="url(#blur)"/>`
    : `<circle cx="260" cy="250" r="300" fill="url(#orbB)" filter="url(#blur)"/><circle cx="920" cy="500" r="280" fill="url(#orbC)" filter="url(#blur)"/>`;
  const center = i === 0
    ? `<g transform="rotate(-5 900 360)">
         <rect x="690" y="170" width="430" height="380" rx="54" fill="url(#glass)" stroke="#fff" stroke-opacity=".32" stroke-width="2.5"/>
         <circle cx="905" cy="340" r="112" fill="none" stroke="url(#line)" stroke-width="10"/>
         <path d="M882 288l58 52-58 52Z" fill="url(#line)" filter="url(#glow)"/>
         <circle cx="905" cy="340" r="164" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="1.5" stroke-dasharray="4 10"/>
       </g>`
    : `<g>
         <circle cx="900" cy="350" r="180" fill="none" stroke="url(#line)" stroke-width="12" opacity=".45"/>
         <circle cx="900" cy="350" r="132" fill="url(#glassDark)" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>
         <circle cx="900" cy="350" r="62" fill="url(#sphere)" filter="url(#glow)"/>
         <circle cx="900" cy="350" r="220" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.5" stroke-dasharray="3 9"/>
         <rect x="770" y="560" width="260" height="60" rx="30" fill="url(#line)" opacity=".9"/>
       </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" role="img" aria-label="Motion poster ${n} placeholder">
  ${defs(a, b, c)}
  <rect width="1280" height="720" fill="url(#bg)"/>
  <rect width="1280" height="720" fill="url(#grid)"/>
  ${orb}
  ${center}
  <rect x="28" y="28" width="1224" height="664" rx="34" fill="none" stroke="#fff" stroke-opacity=".15" stroke-width="1.5"/>
  <g ${FONT}>
    <text x="70" y="132" font-size="74" font-weight="700" fill="#fff" letter-spacing="-2">MOTION ${n}</text>
    <text x="72" y="176" ${MONO} font-size="15" fill="#fff" fill-opacity=".62" letter-spacing="3">PRISM / VIDEO POSTER · 16:9</text>
    <text x="70" y="614" ${MONO} font-size="14" fill="#fff" fill-opacity=".72" letter-spacing="3">DEMO LOOP · 00:06 · REPLACE MP4</text>
  </g>
  <rect x="70" y="226" width="210" height="44" rx="22" fill="rgba(255,255,255,.12)" stroke="#fff" stroke-opacity=".25"/>
  <rect x="94" y="244" width="162" height="8" rx="4" fill="url(#line)"/>
  <text x="1210" y="646" text-anchor="end" ${MONO} font-size="13" fill="#fff" fill-opacity=".5" letter-spacing="3">1280 × 720</text>
</svg>
`;
}

/* ---------------- IP characters (1:1) ---------------- */
function ipSvg(i) {
  const n = String(i + 1).padStart(2, '0');
  const [a, b, c] = i === 0 ? PALETTES.a1 : ['#38f2c8', '#3aa8ff', '#ff7ad9'];
  const face = `
    <ellipse cx="330" cy="408" rx="22" ry="34" fill="#fff" fill-opacity=".95"/>
    <ellipse cx="470" cy="408" rx="22" ry="34" fill="#fff" fill-opacity=".95"/>
    <circle cx="336" cy="424" r="13" fill="#0a0d24"/>
    <circle cx="476" cy="424" r="13" fill="#0a0d24"/>
    <circle cx="340" cy="416" r="5" fill="#fff"/>
    <circle cx="480" cy="416" r="5" fill="#fff"/>
    <path d="M372 466c18 18 42 18 60 0" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="9" stroke-linecap="round"/>
    <ellipse cx="262" cy="452" rx="32" ry="18" fill="${c}" fill-opacity=".55"/>
    <ellipse cx="538" cy="452" rx="32" ry="18" fill="${c}" fill-opacity=".55"/>`;
  const body = i === 0
    ? `<circle cx="400" cy="420" r="198" fill="url(#sphere)" filter="url(#glow)"/>
       <ellipse cx="336" cy="304" rx="88" ry="46" fill="#fff" fill-opacity=".34" transform="rotate(-28 336 304)"/>
       <path d="M400 222c-8-54 10-92 44-118" fill="none" stroke="url(#line)" stroke-width="14" stroke-linecap="round"/>
       <path d="M444 112c44-34 92-32 130-6-30 44-78 52-130 6Z" fill="url(#line)"/>
       <circle cx="614" cy="252" r="34" fill="url(#glass)" stroke="#fff" stroke-opacity=".5" stroke-width="2"/>
       <circle cx="196" cy="560" r="22" fill="url(#glass)" stroke="#fff" stroke-opacity=".45" stroke-width="2"/>
       ${face}`
    : `<path d="M400 208c124 0 214 102 214 222 0 112-92 178-214 178S186 542 186 430c0-120 90-222 214-222Z" fill="url(#sphere)" filter="url(#glow)"/>
       <ellipse cx="326" cy="300" rx="80" ry="42" fill="#fff" fill-opacity=".32" transform="rotate(-24 326 300)"/>
       <circle cx="246" cy="214" r="58" fill="url(#glass)" stroke="#fff" stroke-opacity=".42" stroke-width="2"/>
       <circle cx="554" cy="214" r="58" fill="url(#glass)" stroke="#fff" stroke-opacity=".42" stroke-width="2"/>
       <circle cx="246" cy="214" r="24" fill="url(#line)"/>
       <circle cx="554" cy="214" r="24" fill="url(#line)"/>
       <circle cx="638" cy="480" r="26" fill="url(#glass)" stroke="#fff" stroke-opacity=".4" stroke-width="2"/>
       ${face}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" role="img" aria-label="IP placeholder ${n}">
  ${defs(a, b, c, { blur: 52 })}
  <rect width="800" height="800" fill="url(#bg)"/>
  <circle cx="400" cy="410" r="290" fill="url(#orbA)" filter="url(#blur)"/>
  <circle cx="600" cy="600" r="230" fill="url(#orbC)" filter="url(#blur)"/>
  <circle cx="400" cy="410" r="300" fill="none" stroke="url(#line)" stroke-width="2.5" stroke-dasharray="4 12" opacity=".7"/>
  <rect x="26" y="26" width="748" height="748" rx="40" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="1.5"/>
  ${body}
  <g ${MONO} font-size="13" fill="#fff" fill-opacity=".62" letter-spacing="3">
    <text x="54" y="70">PRISM / IP CHARACTER</text>
    <text x="746" y="70" text-anchor="end">IP SLOT ${n}</text>
    <text x="54" y="742">PLACEHOLDER · 800 × 800 · 1:1</text>
  </g>
  <text x="742" y="700" text-anchor="end" ${FONT} font-size="88" font-weight="700" fill="none" stroke="url(#line)" stroke-opacity=".65" stroke-width="1.5">${n}</text>
</svg>
`;
}

/* ---------------- Profile visual (avatar slot) ---------------- */
function avatarSvg() {
  const [a, b, c] = PALETTES.a1;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 700" role="img" aria-label="Profile visual placeholder">
  ${defs(a, b, c, { blur: 60 })}
  <rect width="700" height="700" fill="url(#bg)"/>
  <circle cx="350" cy="330" r="270" fill="url(#orbA)" filter="url(#blur)"/>
  <circle cx="520" cy="540" r="220" fill="url(#orbC)" filter="url(#blur)"/>
  <circle cx="350" cy="350" r="250" fill="none" stroke="url(#line)" stroke-width="3" stroke-dasharray="3 11" opacity=".8"/>
  <circle cx="350" cy="350" r="206" fill="url(#glassDark)" stroke="#fff" stroke-opacity=".28" stroke-width="2"/>
  <g>
    <path d="M196 560c22-104 86-156 154-156s132 52 154 156v34H196Z" fill="url(#glass)" stroke="#fff" stroke-opacity=".3" stroke-width="2"/>
    <circle cx="350" cy="304" r="94" fill="url(#sphere)" filter="url(#glow)"/>
    <ellipse cx="318" cy="270" rx="40" ry="22" fill="#fff" fill-opacity=".35" transform="rotate(-24 318 270)"/>
    <path d="M262 306c0-52 40-90 88-90s88 38 88 90" fill="none" stroke="#fff" stroke-opacity=".36" stroke-width="2"/>
  </g>
  <g stroke="#fff" stroke-opacity=".25" stroke-width="1.5">
    <path d="M70 120h140M70 120v44M630 120H490M630 120v44M70 600h140M70 600v-44M630 600H490M630 600v-44"/>
  </g>
  <g ${MONO} font-size="13" fill="#fff" fill-opacity=".66" letter-spacing="3">
    <text x="60" y="70">PRISM / PROFILE VISUAL</text>
    <text x="640" y="70" text-anchor="end">AVATAR SLOT</text>
    <text x="60" y="652">REPLACE WITH YOUR PORTRAIT · 700 × 700</text>
  </g>
</svg>
`;
}

/* ---------------- Open Graph cover (1200×630) ---------------- */
function ogSvg() {
  const [a, b, c] = PALETTES.a1;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" role="img" aria-label="PRISM portfolio template cover">
  ${defs(a, b, c, { blur: 60 })}
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#grid)"/>
  <circle cx="980" cy="300" r="300" fill="url(#orbA)" filter="url(#blur)"/>
  <circle cx="860" cy="560" r="280" fill="url(#orbB)" filter="url(#blur)"/>
  <circle cx="1120" cy="120" r="240" fill="url(#orbC)" filter="url(#blur)"/>
  <g transform="translate(770 140)">
    <rect width="360" height="370" rx="44" fill="url(#glass)" stroke="#fff" stroke-opacity=".3" stroke-width="2"/>
    <circle cx="180" cy="164" r="104" fill="none" stroke="url(#line)" stroke-width="11"/>
    <path d="M180 78 244 164 180 250 116 164Z" fill="url(#glassDark)" stroke="#fff" stroke-opacity=".55" stroke-width="2.5"/>
    <circle cx="180" cy="164" r="30" fill="#fff" fill-opacity=".92"/>
    <circle cx="180" cy="164" r="150" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="1.5" stroke-dasharray="4 10"/>
    <rect x="60" y="300" width="150" height="16" rx="8" fill="#fff" fill-opacity=".55"/>
    <rect x="60" y="328" width="94" height="12" rx="6" fill="#fff" fill-opacity=".26"/>
  </g>
  <g ${MONO} font-size="17" fill="#fff" fill-opacity=".66" letter-spacing="5">
    <text x="72" y="88">PORTFOLIO TEMPLATE · 2026</text>
  </g>
  <text x="66" y="248" ${FONT} font-size="128" font-weight="700" fill="#fff" letter-spacing="-5">PRISM</text>
  <text x="72" y="322" ${FONT} font-size="38" font-weight="600" fill="url(#line)" letter-spacing="-1">Fluid Light · Glassmorphism · All-in-One</text>
  <text x="72" y="386" ${FONT} font-size="23" fill="#ffffff" fill-opacity=".78" letter-spacing="1">[ YOUR NAME ] — replace every placeholder in src/content/</text>
  <g transform="translate(72 430)">
    <rect width="190" height="46" rx="23" fill="url(#line)"/>
    <text x="95" y="30" text-anchor="middle" ${FONT} font-size="17" font-weight="600" fill="#080a1a">WORK · HONORS · CV</text>
    <rect x="208" width="190" height="46" rx="23" fill="rgba(255,255,255,.1)" stroke="#fff" stroke-opacity=".28"/>
    <text x="303" y="30" text-anchor="middle" ${FONT} font-size="17" font-weight="600" fill="#fff">VAULT · CONTACT</text>
  </g>
  <g ${MONO} font-size="14" fill="#fff" fill-opacity=".5" letter-spacing="3">
    <text x="72" y="588">VITE + REACT + TYPESCRIPT · WEBGL MESH GRADIENT · GLASS UI</text>
    <text x="1128" y="588" text-anchor="end">1200 × 630</text>
  </g>
</svg>
`;
}

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b7bff"/><stop offset=".55" stop-color="#3ed8ff"/><stop offset="1" stop-color="#ff7ac8"/></linearGradient>
    <linearGradient id="t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#141a44"/><stop offset="1" stop-color="#060818"/></linearGradient>
  </defs>
  <rect x="4" y="4" width="120" height="120" rx="34" fill="url(#t)"/>
  <rect x="10" y="10" width="108" height="108" rx="29" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="2"/>
  <circle cx="64" cy="64" r="43" fill="none" stroke="url(#g)" stroke-width="4" stroke-dasharray="150 70" stroke-linecap="round"/>
  <path d="M64 30 98 64 64 98 30 64Z" fill="rgba(139,123,255,.25)" stroke="url(#g)" stroke-width="4" stroke-linejoin="round"/>
  <path d="M64 30v68M30 64h68" stroke="#fff" stroke-opacity=".42" stroke-width="2"/>
  <circle cx="64" cy="64" r="10" fill="#fff"/>
</svg>
`;

const stripText = (svg) => svg.replace(/\s*<text[\s\S]*?<\/text>/g, '');

async function main() {
  await mkdir(OUT('works'), { recursive: true });
  await mkdir(OUT('assets'), { recursive: true });
  await mkdir(OUT('art'), { recursive: true });

  for (let i = 0; i < 6; i += 1) {
    await writeFile(OUT('works', `slot-0${i + 1}.svg`), stripText(coverSvg(i)), 'utf8');
  }
  for (let i = 0; i < 4; i += 1) {
    await writeFile(OUT('assets', `image-0${i + 1}.svg`), stripText(imageSvg(i)), 'utf8');
  }
  for (let i = 0; i < 2; i += 1) {
    await writeFile(OUT('assets', `video-poster-0${i + 1}.svg`), stripText(posterSvg(i)), 'utf8');
    await writeFile(OUT('assets', `ip-0${i + 1}.svg`), stripText(ipSvg(i)), 'utf8');
  }
  await writeFile(OUT('art', 'avatar-glass.svg'), stripText(avatarSvg()), 'utf8');
  await writeFile(OUT('og-cover.svg'), ogSvg(), 'utf8');
  await writeFile(OUT('favicon.svg'), favicon, 'utf8');
  console.log('generated 6 covers, 4 images, 2 posters, 2 IPs, avatar, og-cover.svg, favicon.svg');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
