import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const tokensCss = readFileSync(path.join(ROOT, 'src/styles/tokens.css'), 'utf8');

/* WCAG 2.x contrast guards for the PRISM v4 light matte palette tokens. */
const rgb = (hex) => {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16));
};
const hex = (channels) => `#${channels.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const mix = (fg, bg, alpha) => {
  const f = rgb(fg);
  const b = rgb(bg);
  return hex(f.map((v, i) => v * alpha + b[i] * (1 - alpha)));
};
const luminance = (value) => {
  const [r, g, b] = rgb(value).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

let checked = 0;
const assertContrast = (fg, bg, min, label) => {
  const ratio = contrast(fg, bg);
  checked += 1;
  assert.ok(ratio >= min, `${label}: ${fg} on ${bg} = ${ratio.toFixed(2)}:1 (needs ${min}:1)`);
};

const parseMood = (mood) => {
  const block = tokensCss.match(new RegExp(`\\[data-mood='${mood}'\\] \\{([\\s\\S]*?)\\n\\}`));
  assert.ok(block, `tokens.css must define [data-mood='${mood}']`);
  const vars = {};
  block[1].replace(/--([\w-]+):\s*([^;]+);/g, (_, key, value) => {
    vars[key] = value.trim();
  });
  return vars;
};

const MOODS = ['oat', 'porcelain', 'clay'];
const GLASS = '#FFFCF6';
const TINT = 0.62;

test('every mood: ink, secondary text and muted labels clear WCAG AA/AAA on bg and paper', () => {
  for (const mood of MOODS) {
    const v = parseMood(mood);
    assertContrast(v.ink, v.bg, 7, `${mood} ink on bg`);
    assertContrast(v['ink-2'], v.bg, 7, `${mood} ink-2 on bg`);
    assertContrast(v.muted, v.bg, 4.5, `${mood} muted on bg`);
    assertContrast(v.faint, v.bg, 4.5, `${mood} faint on bg`);
    assertContrast(v.ink, v.paper, 7, `${mood} ink on paper`);
    assertContrast(v['ink-2'], v.paper, 7, `${mood} ink-2 on paper`);
    assertContrast(v.muted, v.paper, 4.5, `${mood} muted on paper`);
    assertContrast(v.faint, v.paper, 4.5, `${mood} faint on paper`);
  }
});

test('frosted paper surfaces stay readable over bright pastel backdrops', () => {
  for (const mood of MOODS) {
    const v = parseMood(mood);
    const glassOverBg = mix(GLASS, v.bg, TINT);
    const glassOverPastel = mix(GLASS, mix(v.a2, v.bg, 0.6), TINT);
    assertContrast(v.ink, glassOverBg, 7, `${mood} ink over glass/bg`);
    assertContrast(v.ink, glassOverPastel, 7, `${mood} ink over glass/pastel`);
    assertContrast(v['ink-2'], glassOverPastel, 4.5, `${mood} ink-2 over glass/pastel`);
    assertContrast(v.muted, glassOverPastel, 4.5, `${mood} muted over glass/pastel`);
    assertContrast(v.faint, glassOverPastel, 4.5, `${mood} faint over glass/pastel`);
  }
});

test('all seven accent ink colours and chassis tints stay legible in every mood', () => {
  for (const mood of MOODS) {
    const v = parseMood(mood);
    for (let i = 1; i <= 7; i += 1) {
      const cink = v[`a${i}i`];
      const csoft = v[`a${i}s`];
      const cardGlass = mix(GLASS, mix(csoft, v.paper, 0.45), TINT);
      assertContrast(cink, v.paper, 4.5, `${mood} a${i} cink on paper`);
      assertContrast(cink, v.bg, 4.5, `${mood} a${i} cink on bg`);
      assertContrast(cink, csoft, 4.5, `${mood} a${i} cink on soft tint`);
      assertContrast(v.ink, csoft, 7, `${mood} a${i} ink on soft tint`);
      assertContrast(cink, cardGlass, 4.5, `${mood} a${i} cink on card glass`);
      assertContrast(v.muted, cardGlass, 4.5, `${mood} a${i} muted on card glass`);
    }
  }
});

test('form fields, placeholders and error copy meet WCAG AA in every mood', () => {
  for (const mood of MOODS) {
    const v = parseMood(mood);
    const input = mix(GLASS, mix(v.a3s, v.paper, 0.4), 0.74);
    assertContrast(v.ink, input, 7, `${mood} input text`);
    assertContrast(v.faint, input, 4.5, `${mood} placeholder text`);
    assertContrast(v.muted, input, 4.5, `${mood} field hint`);
  }
  assertContrast('#8F2C20', '#FBF2EF', 4.5, 'field error text');
  assertContrast('#82281C', '#FBF1EE', 4.5, 'form summary text');
  assertContrast('#7B261B', '#FBF1EE', 4.5, 'form alert text');
});

test('buttons, seals and navigation pills meet WCAG AA', () => {
  const oat = parseMood('oat');
  assertContrast(oat.paper, oat.ink, 7, 'primary button paper text on ink');
  assertContrast(oat.ink, mix(GLASS, oat.bg, 0.66), 7, 'glass button ink on frosted pill');
  assertContrast(oat['ink-2'], mix(GLASS, oat.bg, 0.66), 4.5, 'glass pill secondary text');
  for (const mood of MOODS) {
    const v = parseMood(mood);
    const activeChip = mix(v.a1s, v.paper, 0.2);
    assertContrast(v.ink, activeChip, 7, `${mood} active filter label`);
    assertContrast(v.a1i, activeChip, 4.5, `${mood} active filter count`);
    assertContrast(v.focus, v.bg, 3, `${mood} focus ring on paper background`);
    assertContrast(v.focus, v.paper, 3, `${mood} focus ring on card paper`);
  }
  assert.ok(checked >= 190, `expected at least 190 contrast checks, ran ${checked}`);
});
