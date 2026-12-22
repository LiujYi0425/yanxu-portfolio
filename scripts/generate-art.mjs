/**
 * Procedural pastel matte-paper placeholder artwork for PRISM v3.
 * No AI images, no external assets, no baked-in UI text.
 * Usage: node scripts/generate-art.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = (...parts) => path.join(ROOT, 'public', ...parts);

const PAPER = '#F8F4EC';
const INK = '#2C2925';
const PAL = [
  ['#8FA98C', '#C9DAC5', '#3D5A42'],
  ['#D9956F', '#F0C6AE', '#844529'],
  ['#E3C77A', '#F3E4B8', '#6F5619'],
  ['#9BB7C9', '#CFE0EA', '#345B74'],
  ['#B9A7C9', '#DFD3E8', '#574470'],
  ['#D9A3A6', '#F0D4D4', '#804449'],
  ['#84B8A8', '#C4E0D7', '#2F5E51'],
];

function grainDefs(id, w, h) {
  return `<defs>
    <filter id="g${id}" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".78" numOctaves="2" stitchTiles="stitch" result="n"/>
      <feColorMatrix in="n" values="0 0 0 0 0.3  0 0 0 0 0.25  0 0 0 0 0.18  0 0 0 0.22 0"/>
    </filter>
    <filter id="soft${id}" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="26"/>
    </filter>
    <radialGradient id="fade${id}" cx=".5" cy=".42" r=".62">
      <stop offset="0" stop-color="#fffdf8" stop-opacity=".55"/>
      <stop offset="1" stop-color="#fffdf8" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="clip${id}"><rect x="0" y="0" width="${w}" height="${h}" rx="0"/></clipPath>
  </defs>`;
}

function paper(w, h, body, id = 'a') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img">
  ${grainDefs(id, w, h)}
  <g clip-path="url(#clip${id})">
    <rect width="${w}" height="${h}" fill="${PAPER}"/>
    <rect width="${w}" height="${h}" fill="url(#fade${id})"/>
    ${body}
    <rect width="${w}" height="${h}" filter="url(#g${id})" opacity=".85"/>
  </g>
</svg>`;
}

function star(x, y, r, color = INK, opacity = 0.7) {
  return `<path d="M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r}Z" fill="${color}" opacity="${opacity}"/>`;
}

function ring(x, y, r, color = INK, opacity = 0.35, width = 2) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${color}" stroke-width="${width}" opacity="${opacity}"/>`;
}

function arch(x, y, w, h, fill, opacity = 0.9) {
  return `<path d="M${x} ${y + h} L${x} ${y + w / 2} A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2} L${x + w} ${y + h} Z" fill="${fill}" opacity="${opacity}"/>`;
}

function coverSvg(i) {
  const [a, b, ink] = PAL[i % PAL.length];
  const [a2, b2] = PAL[(i + 3) % PAL.length];
  const W = 1200, H = 900;
  let inner = '';
  if (i === 0) {
    inner += `<circle cx="770" cy="440" r="300" fill="${b}" opacity=".85"/>
      <circle cx="770" cy="440" r="205" fill="${a}" opacity=".95"/>
      <circle cx="770" cy="440" r="118" fill="${PAPER}" opacity=".9"/>
      ${ring(770, 440, 262, ink, 0.35, 3)}
      <rect x="120" y="620" width="470" height="170" rx="34" fill="${b2}" opacity=".9" transform="rotate(-6 355 705)"/>
      <rect x="168" y="650" width="370" height="110" rx="24" fill="${PAPER}" opacity=".82" transform="rotate(-6 355 705)"/>
      <path d="M215 700 q80 -60 160 0 t170 0" fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round" opacity=".55"/>
      ${star(220, 210, 40, a, 0.9)} ${star(1020, 180, 22, ink, 0.45)} ${star(950, 700, 28, b2, 0.86)}
      <g stroke="${ink}" stroke-width="2" opacity=".26">${Array.from({ length: 7 }, (_, k) => `<line x1="${120 + k * 26}" y1="150" x2="${120 + k * 26}" y2="230"/>`).join('')}${Array.from({ length: 4 }, (_, k) => `<line x1="120" y1="${150 + k * 26}" x2="276" y2="${150 + k * 26}"/>`).join('')}</g>`;
  } else if (i === 1) {
    inner += `${arch(150, 240, 330, 470, b, 0.86)}
      ${arch(230, 330, 210, 380, a, 0.95)}
      <rect x="560" y="160" width="430" height="510" rx="38" fill="${b2}" opacity=".8" transform="rotate(5 775 415)"/>
      <circle cx="775" cy="415" r="138" fill="none" stroke="${ink}" stroke-width="4" opacity=".45"/>
      <circle cx="775" cy="415" r="82" fill="${PAPER}" opacity=".88"/>
      <path d="M690 610 q85 -70 170 0" fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round" opacity=".55"/>
      ${star(1030, 760, 34, a, 0.9)} ${star(1080, 120, 20, ink, 0.4)} ${star(120, 760, 24, a2, 0.85)}
      <path d="M80 760 h210 M80 780 h130" stroke="${ink}" stroke-width="4" opacity=".3" stroke-linecap="round"/>`;
  } else if (i === 2) {
    inner += `<rect x="190" y="200" width="360" height="360" rx="54" fill="${b}" opacity=".88" transform="rotate(-10 370 380)"/>
      <rect x="270" y="280" width="200" height="200" rx="34" fill="${a}" opacity=".95" transform="rotate(-10 370 380)"/>
      <rect x="650" y="300" width="360" height="360" rx="54" fill="${b2}" opacity=".85" transform="rotate(9 830 480)"/>
      <circle cx="830" cy="480" r="136" fill="${PAPER}" opacity=".86"/>
      <path d="M740 480 q90 -100 180 0 M740 480 q90 100 180 0" fill="none" stroke="${ink}" stroke-width="5" opacity=".5"/>
      ${ring(830, 480, 158, ink, 0.3, 3)}
      ${star(1060, 170, 32, a, 0.9)} ${star(130, 190, 22, ink, 0.4)} ${star(600, 740, 38, a2, 0.8)}`;
  } else if (i === 3) {
    inner += `<circle cx="600" cy="430" r="300" fill="${b}" opacity=".8"/>
      <circle cx="600" cy="430" r="220" fill="${PAPER}" opacity=".85"/>
      <circle cx="600" cy="430" r="160" fill="${a}" opacity=".9"/>
      <path d="M90 640 q170 -150 340 0 t340 0 t340 0" fill="none" stroke="${ink}" stroke-width="5" opacity=".45" stroke-linecap="round"/>
      <path d="M90 700 q170 -130 340 0 t340 0 t340 0" fill="none" stroke="${a2}" stroke-width="7" opacity=".65" stroke-linecap="round"/>
      ${ring(600, 430, 340, ink, 0.22, 2)}
      ${star(250, 190, 34, a, 0.9)} ${star(970, 200, 26, a2, 0.9)} ${star(1020, 720, 22, ink, 0.45)}`;
  } else if (i === 4) {
    inner += `<rect x="170" y="170" width="260" height="580" rx="130" fill="${b}" opacity=".88"/>
      <rect x="470" y="120" width="260" height="580" rx="130" fill="${a}" opacity=".92" transform="rotate(4 600 410)"/>
      <rect x="770" y="170" width="260" height="580" rx="130" fill="${b2}" opacity=".88"/>
      <circle cx="330" cy="620" r="70" fill="${PAPER}" opacity=".82"/>
      <circle cx="900" cy="630" r="96" fill="none" stroke="${ink}" stroke-width="4" opacity=".4"/>
      ${star(600, 250, 42, PAPER, 0.9)} ${star(600, 430, 20, INK, 0.5)} ${star(600, 560, 30, PAPER, 0.8)}
      ${star(110, 140, 24, ink, 0.45)} ${star(1080, 740, 30, a, 0.9)}`;
  } else {
    inner += `<path d="M110 690 C240 260 470 140 640 330 C790 500 930 270 1090 200 L1090 760 L110 760 Z" fill="${b}" opacity=".9"/>
      <path d="M110 760 L110 520 C300 410 470 560 640 510 C800 462 950 350 1090 380 L1090 760 Z" fill="${a}" opacity=".86"/>
      <path d="M150 440 C310 250 520 250 680 340" fill="none" stroke="${PAPER}" stroke-width="14" stroke-linecap="round" opacity=".85"/>
      <path d="M180 640 C360 540 520 640 720 600 C880 568 970 480 1060 500" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round" opacity=".45"/>
      ${ring(820, 260, 120, PAPER, 0.72, 4)}
      <circle cx="820" cy="260" r="50" fill="${PAPER}" opacity=".82"/>
      ${star(250, 200, 32, a, 0.9)} ${star(420, 160, 18, ink, 0.45)} ${star(1010, 140, 24, b2, 0.86)}`;
  }
  inner += `<rect x="26" y="26" width="${W - 52}" height="${H - 52}" rx="34" fill="none" stroke="${INK}" stroke-width="2" opacity=".16"/>`;
  return paper(W, H, inner, `c${i}`);
}

function imageSvg(i) {
  const [a, b, ink] = PAL[(i * 2 + 1) % PAL.length];
  const [a2] = PAL[(i + 4) % PAL.length];
  const W = 800, H = 1000;
  let inner = '';
  if (i === 0) {
    inner += `${arch(130, 280, 540, 610, b, 0.9)}
      <circle cx="400" cy="500" r="168" fill="${a}" opacity=".92"/>
      <circle cx="400" cy="500" r="96" fill="${PAPER}" opacity=".88"/>
      ${ring(400, 500, 210, ink, 0.32, 3)}
      <path d="M130 760 q130 -80 270 0 t270 0" fill="none" stroke="${ink}" stroke-width="4" opacity=".45" stroke-linecap="round"/>
      ${star(400, 150, 36, a, 0.9)} ${star(660, 220, 22, ink, 0.45)} ${star(150, 820, 26, a2, 0.85)}`;
  } else if (i === 1) {
    inner += `<circle cx="400" cy="440" r="280" fill="${b}" opacity=".85"/>
      <circle cx="400" cy="440" r="190" fill="${PAPER}" opacity=".86"/>
      <path d="M250 440 h300 M400 290 v300" stroke="${ink}" stroke-width="4" opacity=".35"/>
      <rect x="170" y="730" width="460" height="140" rx="40" fill="${a2}" opacity=".86"/>
      <path d="M220 800 q90 -50 180 0 t180 0" fill="none" stroke="${ink}" stroke-width="4" opacity=".5" stroke-linecap="round"/>
      ${star(610, 190, 30, a, 0.9)} ${star(190, 190, 20, ink, 0.45)}`;
  } else if (i === 2) {
    inner += `<rect x="140" y="150" width="520" height="700" rx="60" fill="${b}" opacity=".86"/>
      <rect x="220" y="250" width="360" height="500" rx="44" fill="${PAPER}" opacity=".86"/>
      <circle cx="400" cy="420" r="112" fill="${a}" opacity=".9"/>
      <path d="M290 620 q110 -90 220 0" fill="none" stroke="${ink}" stroke-width="5" opacity=".5" stroke-linecap="round"/>
      ${ring(400, 420, 150, ink, 0.3, 3)}
      ${star(400, 90, 30, a2, 0.9)} ${star(690, 760, 26, ink, 0.4)} ${star(110, 230, 20, a, 0.88)}`;
  } else {
    inner += `<rect x="110" y="200" width="580" height="600" rx="70" fill="${b}" opacity=".88" transform="rotate(-4 400 500)"/>
      <circle cx="400" cy="480" r="200" fill="${PAPER}" opacity=".88"/>
      <circle cx="400" cy="480" r="140" fill="${a}" opacity=".92"/>
      <path d="M400 250 q60 230 0 460 M260 480 q140 40 280 0" fill="none" stroke="${ink}" stroke-width="4" opacity=".35"/>
      ${star(610, 250, 34, a2, 0.9)} ${star(190, 760, 26, a, 0.9)} ${star(690, 800, 20, ink, 0.4)}
      <path d="M130 880 h150 M310 880 h90" stroke="${ink}" stroke-width="4" opacity=".3" stroke-linecap="round"/>`;
  }
  inner += `<rect x="20" y="20" width="${W - 40}" height="${H - 40}" rx="30" fill="none" stroke="${INK}" stroke-width="2" opacity=".14"/>`;
  return paper(W, H, inner, `i${i}`);
}

function posterSvg(i) {
  const [a, b, ink] = PAL[[3, 2][i] % PAL.length];
  const [a2, b2] = PAL[[6, 0][i] % PAL.length];
  const W = 1280, H = 720;
  let inner = '';
  if (i === 0) {
    inner += `<circle cx="880" cy="360" r="270" fill="${b}" opacity=".88"/>
      <circle cx="880" cy="360" r="170" fill="${a}" opacity=".94"/>
      <circle cx="880" cy="360" r="84" fill="${PAPER}" opacity=".9"/>
      ${ring(880, 360, 230, ink, 0.32, 4)}
      <path d="M100 520 q170 -190 350 0 t350 0" fill="none" stroke="${ink}" stroke-width="6" opacity=".45" stroke-linecap="round"/>
      <path d="M100 590 q170 -160 350 0 t350 0" fill="none" stroke="${a2}" stroke-width="8" opacity=".7" stroke-linecap="round"/>
      ${star(180, 170, 38, a, 0.9)} ${star(1140, 590, 26, ink, 0.45)} ${star(620, 140, 24, b2, 0.86)}`;
  } else {
    inner += `<rect x="120" y="140" width="440" height="440" rx="60" fill="${b}" opacity=".88" transform="rotate(-7 340 360)"/>
      <circle cx="340" cy="360" r="130" fill="${PAPER}" opacity=".86"/>
      <circle cx="340" cy="360" r="76" fill="${a}" opacity=".94"/>
      <rect x="650" y="160" width="500" height="400" rx="200" fill="${b2}" opacity=".86"/>
      ${arch(740, 230, 220, 260, a2, 0.9)}
      <circle cx="1030" cy="330" r="72" fill="${PAPER}" opacity=".85"/>
      ${star(1180, 140, 26, ink, 0.45)} ${star(600, 600, 32, a, 0.9)} ${star(90, 620, 22, a2, 0.85)}`;
  }
  inner += `<rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="32" fill="none" stroke="${INK}" stroke-width="2" opacity=".14"/>`;
  return paper(W, H, inner, `p${i}`);
}

function ipSvg(i) {
  const [a, b] = i === 0 ? [PAL[4][0], PAL[4][1]] : [PAL[6][0], PAL[6][1]];
  const [a2, b2] = i === 0 ? [PAL[0][0], PAL[0][1]] : [PAL[3][0], PAL[3][1]];
  const W = 800, H = 800;
  const inner = `<circle cx="400" cy="410" r="310" fill="${b}" opacity=".9"/>
    <circle cx="400" cy="410" r="260" fill="${PAPER}" opacity=".72"/>
    ${ring(400, 410, 284, INK, 0.22, 3)}
    <path d="M235 470 C235 320 330 245 400 245 C470 245 565 320 565 470 C565 580 500 640 400 640 C300 640 235 580 235 470 Z" fill="${a}" opacity=".95"/>
    ${i === 0
      ? `<path d="M300 280 C280 200 330 170 360 230 C350 190 400 160 420 220 C440 180 490 200 468 270Z" fill="${a2}" opacity=".92"/>`
      : `<path d="M270 300 C210 240 240 160 310 200 C300 150 380 140 390 220Z" fill="${a2}" opacity=".92"/><path d="M530 300 C590 240 560 160 490 200 C500 150 420 140 410 220Z" fill="${a2}" opacity=".92"/>`}
    <circle cx="335" cy="430" r="18" fill="${INK}"/>
    <circle cx="465" cy="430" r="18" fill="${INK}"/>
    <circle cx="341" cy="424" r="5" fill="${PAPER}"/>
    <circle cx="471" cy="424" r="5" fill="${PAPER}"/>
    <circle cx="285" cy="480" r="26" fill="${b2}" opacity=".9"/>
    <circle cx="515" cy="480" r="26" fill="${b2}" opacity=".9"/>
    <path d="M360 500 q40 42 80 0" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" opacity=".8"/>
    <path d="M400 640 q-24 50 -74 66 M400 640 q24 50 74 66" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" opacity=".45"/>
    ${star(120, 160, 34, a, 0.9)} ${star(680, 180, 26, a2, 0.9)} ${star(650, 650, 22, INK, 0.4)}
    <rect x="20" y="20" width="760" height="760" rx="30" fill="none" stroke="${INK}" stroke-width="2" opacity=".14"/>`;
  return paper(W, H, inner, `ip${i}`);
}

function avatarSvg() {
  const [a, b] = PAL[4];
  const [a2] = PAL[0];
  const W = 700, H = 700;
  const inner = `<rect x="0" y="0" width="700" height="700" fill="${b}" opacity=".76"/>
    <circle cx="350" cy="330" r="215" fill="${PAPER}" opacity=".82"/>
    <path d="M180 580 C190 430 270 360 350 360 C430 360 510 430 520 580Z" fill="${a}" opacity=".95"/>
    <circle cx="350" cy="290" r="112" fill="#F3E2D5" opacity=".95"/>
    <path d="M238 270 C238 180 300 140 350 140 C400 140 462 180 462 270 C430 228 390 214 350 214 C310 214 270 228 238 270Z" fill="${INK}" opacity=".82"/>
    <circle cx="318" cy="300" r="10" fill="${INK}"/>
    <circle cx="382" cy="300" r="10" fill="${INK}"/>
    <path d="M332 338 q18 16 36 0" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" opacity=".75"/>
    <path d="M430 470 q60 20 88 70" fill="none" stroke="${INK}" stroke-width="5" opacity=".35" stroke-linecap="round"/>
    ${arch(500, 90, 120, 168, a2, 0.9)}
    ${ring(350, 330, 252, INK, 0.2, 3)}
    ${star(120, 150, 30, a2, 0.9)} ${star(590, 570, 24, INK, 0.4)} ${star(150, 560, 20, a, 0.9)}
    <rect x="18" y="18" width="664" height="664" rx="40" fill="none" stroke="${INK}" stroke-width="2" opacity=".14"/>`;
  return paper(W, H, inner, 'av');
}

function ogSvg() {
  const W = 1200, H = 630;
  const inner = `<circle cx="920" cy="330" r="230" fill="${PAL[0][1]}" opacity=".9"/>
    <circle cx="920" cy="330" r="150" fill="${PAL[0][0]}" opacity=".95"/>
    <circle cx="920" cy="330" r="78" fill="${PAPER}" opacity=".9"/>
    <circle cx="920" cy="330" r="178" fill="none" stroke="${INK}" stroke-width="3" opacity=".3"/>
    ${arch(720, 120, 150, 250, PAL[2][1], 0.85)}
    ${star(1080, 120, 26, PAL[1][0], 0.9)}
    <text x="90" y="300" font-family="Georgia, 'Times New Roman', serif" font-size="132" fill="${INK}" letter-spacing="8">PRISM</text>
    <text x="94" y="360" font-family="Arial, Helvetica, sans-serif" font-size="22" fill="${INK}" opacity=".7" letter-spacing="6">PORTFOLIO TEMPLATE</text>
    <text x="94" y="520" font-family="Georgia, 'Times New Roman', serif" font-size="32" fill="${INK}" opacity=".65">Light paper · matte glass · seven colours</text>
    <rect x="94" y="420" width="320" height="3" fill="${PAL[0][0]}"/>`;
  return paper(W, H, inner, 'og');
}

function faviconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img">
  <rect x="2" y="2" width="60" height="60" rx="18" fill="#F6F1E7" stroke="#2C2925" stroke-width="2.4"/>
  <circle cx="32" cy="32" r="21" fill="#E4EDE0" opacity=".9"/>
  <circle cx="32" cy="32" r="17" fill="none" stroke="#2C2925" stroke-width="1.8" stroke-dasharray="3 4" opacity=".5"/>
  <path d="M32 16 46 32 32 48 18 32Z" fill="#F1E2B8" stroke="#2C2925" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M32 16v16h14" fill="none" stroke="#2C2925" stroke-width="2" stroke-linecap="round"/>
  <circle cx="32" cy="36" r="3.6" fill="#2C2925"/>
  <circle cx="49" cy="15" r="2.6" fill="#D9956F"/>
</svg>`;
}

async function main() {
  await mkdir(OUT('works'), { recursive: true });
  await mkdir(OUT('assets'), { recursive: true });
  await mkdir(OUT('art'), { recursive: true });
  for (let i = 0; i < 6; i += 1) await writeFile(OUT('works', `slot-0${i + 1}.svg`), coverSvg(i), 'utf8');
  for (let i = 0; i < 4; i += 1) await writeFile(OUT('assets', `image-0${i + 1}.svg`), imageSvg(i), 'utf8');
  for (let i = 0; i < 2; i += 1) await writeFile(OUT('assets', `video-poster-0${i + 1}.svg`), posterSvg(i), 'utf8');
  for (let i = 0; i < 2; i += 1) await writeFile(OUT('assets', `ip-0${i + 1}.svg`), ipSvg(i), 'utf8');
  await writeFile(OUT('art', 'avatar-glass.svg'), avatarSvg(), 'utf8');
  await writeFile(OUT('og-cover.svg'), ogSvg(), 'utf8');
  await writeFile(OUT('favicon.svg'), faviconSvg(), 'utf8');
  console.log('pastel art regenerated: covers 6, images 4, posters 2, ip 2, avatar, og, favicon');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
