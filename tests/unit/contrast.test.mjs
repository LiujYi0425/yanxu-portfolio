import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const tokensCss = readFileSync(path.join(ROOT, 'src/styles/tokens.css'), 'utf8');

/* WCAG 2.x contrast guards for the PRISM Luminous Glass high-chroma light palette. */
const parseColor = (value) => {
  if (Array.isArray(value)) return value.length === 4 ? value : [...value, 1];
  const v = value.trim();
  if (v.startsWith('#')) {
    const hex = v.slice(1);
    const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex.slice(0, 6);
    const alpha = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)).concat(alpha);
  }
  const match = v.match(/rgba?\(([^)]+)\)/);
  assert.ok(match, `unsupported colour token: ${value}`);
  const parts = match[1].split(',').map((part) => parseFloat(part.trim()));
  return [parts[0], parts[1], parts[2], parts[3] ?? 1];
};
const rgb = (value) => parseColor(value).slice(0, 3);
const alphaOf = (value) => parseColor(value)[3];
const composite = (fg, bg) => {
  const [r, g, b, a] = parseColor(fg);
  const base = rgb(bg);
  return [r * a + base[0] * (1 - a), g * a + base[1] * (1 - a), b * a + base[2] * (1 - a)];
};
const mix = (fg, bg, alpha) => {
  const f = rgb(fg);
  const b = rgb(bg);
  return [f[0] * alpha + b[0] * (1 - alpha), f[1] * alpha + b[1] * (1 - alpha), f[2] * alpha + b[2] * (1 - alpha)];
};
const luminance = (value) => {
  const channels = (Array.isArray(value) ? value : rgb(value)).slice(0, 3).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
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
  assert.ok(ratio >= min, `${label} = ${ratio.toFixed(2)}:1 (needs ${min}:1)`);
};

const parseRoot = () => {
  const block = tokensCss.match(/^:root \{([\s\S]*?)\n\}/m);
  assert.ok(block, 'tokens.css must define a shared :root block');
  const vars = {};
  block[1].replace(/--([\w-]+):\s*([^;]+);/g, (_, key, value) => { vars[key] = value.trim(); });
  return vars;
};
const parseMood = (mood) => {
  const block = tokensCss.match(new RegExp(`\\[data-mood='${mood}'\\] \\{([\\s\\S]*?)\\n\\}`));
  assert.ok(block, `tokens.css must define [data-mood='${mood}']`);
  const vars = {};
  block[1].replace(/--([\w-]+):\s*([^;]+);/g, (_, key, value) => { vars[key] = value.trim(); });
  return { ...parseRoot(), ...vars };
};

const MOODS = ['oat', 'porcelain', 'clay'];
const AURORA = ['aurora-1', 'aurora-2', 'aurora-3', 'aurora-4', 'aurora-5'];
const TEXT_GLASS_TIERS = ['glass', 'glass-strong'];

test('glass material tokens: thick readable fills, ordered blur tiers and gradient specular rims', () => {
  const root = parseRoot();
  for (const token of ['glass-soft', 'glass', 'glass-strong', 'glass-inset', 'glass-border', 'glass-rim', 'glass-rim-strong', 'glass-blur', 'glass-blur-strong', 'glass-saturate', 'shadow-soft', 'shadow-lift']) {
    assert.ok(root[token], `missing glass token --${token}`);
  }
  const soft = alphaOf(root['glass-soft']);
  const mid = alphaOf(root.glass);
  const strong = alphaOf(root['glass-strong']);
  assert.ok(soft >= .45 && soft <= .65, `glass-soft alpha ${soft} should stay in 0.45–0.65`);
  assert.ok(mid >= .65 && mid <= .82, `glass alpha ${mid} should stay in 0.65–0.82 for light-mode body copy`);
  assert.ok(strong >= .78 && strong <= .95, `glass-strong alpha ${strong} should stay in 0.78–0.95`);
  assert.ok(soft < mid && mid < strong, 'glass tiers must increase in opacity');
  assert.match(root['glass-rim'], /linear-gradient\(/);
  assert.match(root['glass-rim-strong'], /linear-gradient\(/);
  assert.match(root['glass-blur'], /^\d+px$/);
  assert.match(root['glass-blur-strong'], /^\d+px$/);
  assert.ok(parseFloat(root['glass-blur-strong']) > parseFloat(root['glass-blur']), 'chrome glass should blur more than cards');
  assert.match(root['glass-saturate'], /^\d+%$/);
  for (const mood of MOODS) {
    const v = parseMood(mood);
    assert.match(v.bg, /^#[0-9A-F]{6}$/i);
    assert.match(v.accent, /^#[0-9A-F]{6}$/i);
    assert.match(v['accent-strong'], /^#[0-9A-F]{6}$/i);
    for (const aurora of AURORA) assert.match(v[aurora], /^#[0-9A-F]{6}$/i, `${mood} ${aurora}`);
    assert.ok(parseFloat(v['mesh-opacity']) >= .6 && parseFloat(v['mesh-opacity']) <= 1, `${mood} mesh opacity should stay in .6–1.0`);
  }
});

test('every mood: deep ink hierarchy clears AA/AAA on canvas, paper and glass over every aura colour', () => {
  for (const mood of MOODS) {
    const v = parseMood(mood);
    assertContrast(v.ink, v.bg, 7, `${mood} ink on canvas`);
    assertContrast(v.ink, v.paper, 7, `${mood} ink on paper`);
    assertContrast(v['ink-2'], v.bg, 7, `${mood} ink-2 on canvas`);
    assertContrast(v['ink-2'], v.paper, 7, `${mood} ink-2 on paper`);
    assertContrast(v.muted, v.bg, 4.5, `${mood} muted on canvas`);
    assertContrast(v.muted, v.paper, 4.5, `${mood} muted on paper`);
    assertContrast(v.faint, v.bg, 4.5, `${mood} faint on canvas`);
    assertContrast(v.faint, v.paper, 4.5, `${mood} faint on paper`);
    for (const aurora of AURORA) {
      for (const tier of TEXT_GLASS_TIERS) {
        const glassOverAura = composite(v[tier], v[aurora]);
        assertContrast(v.ink, glassOverAura, 7, `${mood} ink on ${tier}/${aurora}`);
        assertContrast(v['ink-2'], glassOverAura, 7, `${mood} ink-2 on ${tier}/${aurora}`);
        assertContrast(v.muted, glassOverAura, 4.5, `${mood} muted on ${tier}/${aurora}`);
      }
      const inset = composite(v['glass-inset'], composite(v.glass, v[aurora]));
      assertContrast(v.ink, inset, 7, `${mood} ink on inset over glass/${aurora}`);
      assertContrast(v.faint, inset, 4.5, `${mood} faint in input/inset over ${aurora}`);
      const meshBg = composite('rgba(255,255,255,0.25)', mix(v[aurora], v.bg, 0.45));
      assertContrast(v.ink, meshBg, 7, `${mood} ink on blended mesh/${aurora}`);
      assertContrast(v['ink-2'], meshBg, 7, `${mood} ink-2 on blended mesh/${aurora}`);
    }
  }
});

test('all seven accent inks stay legible on soft tints, washed fills, tinted glass and canvas', () => {
  for (const mood of MOODS) {
    const v = parseMood(mood);
    for (let i = 1; i <= 7; i += 1) {
      const cink = v[`a${i}i`];
      const csoft = v[`a${i}s`];
      const glassOverSoft = composite(v.glass, csoft);
      const washed = mix(csoft, v.paper, 0.55);
      assertContrast(cink, csoft, 4.5, `${mood} a${i} ink on soft tint`);
      assertContrast(cink, v.bg, 4.5, `${mood} a${i} ink on canvas`);
      assertContrast(cink, v.paper, 4.5, `${mood} a${i} ink on paper`);
      assertContrast(cink, glassOverSoft, 4.5, `${mood} a${i} ink on tinted glass`);
      assertContrast(cink, washed, 4.5, `${mood} a${i} ink on washed tint`);
      assertContrast(v.ink, csoft, 7, `${mood} ink on a${i} soft tint`);
    }
  }
});

test('primary buttons, glass buttons, forms and error copy clear WCAG AA/AAA in every mood', () => {
  for (const mood of MOODS) {
    const v = parseMood(mood);
    assertContrast('#FFFFFF', v.accent, 7, `${mood} primary button white label on accent`);
    assertContrast('#FFFFFF', v['accent-strong'], 7, `${mood} primary button white label on accent-strong`);
    assertContrast(v.ink, composite(v['glass-strong'], v['aurora-2']), 7, `${mood} glass button label over aura`);
    assertContrast(v['ink-2'], composite(v['glass-inset'], v.bg), 4.5, `${mood} glass pill label on inset`);
    const input = composite(v['glass-inset'], composite(v.glass, v['aurora-2']));
    assertContrast(v.ink, input, 7, `${mood} input value over tinted glass`);
    assertContrast(v.faint, input, 4.5, `${mood} placeholder over input`);
    assertContrast(v.muted, input, 4.5, `${mood} field hint over input`);
    assertContrast(v.error, v['error-bg'], 4.5, `${mood} error text on error surface`);
    assertContrast(v.ink, v['error-bg'], 7, `${mood} ink on error surface`);
    assertContrast(v['ink-2'], composite(v['glass-strong'], v['aurora-3']), 4.5, `${mood} secondary text on strong glass`);
  }
});

test('active chips, focus rings and accent text remain legible on every surface', () => {
  for (const mood of MOODS) {
    const v = parseMood(mood);
    assertContrast('#FFFFFF', v.accent, 4.5, `${mood} active filter label on accent`);
    assertContrast(v['accent-ink'], v['accent-soft'], 4.5, `${mood} accent ink on accent-soft`);
    assertContrast(v.ink, v['accent-soft'], 7, `${mood} ink on accent-soft`);
    for (let i = 1; i <= 7; i += 1) {
      const chip = mix(v[`a${i}s`], v.paper, 0.2);
      const chipWashed = mix(v[`a${i}s`], v.paper, 0.55);
      assertContrast(v.ink, chip, 7, `${mood} a${i} active chip label`);
      assertContrast(v[`a${i}i`], chip, 4.5, `${mood} a${i} active chip ink`);
      assertContrast(v[`a${i}i`], chipWashed, 4.5, `${mood} a${i} washed chip ink`);
      assertContrast(v[`a${i}i`], composite(v['glass-strong'], v['aurora-2']), 4.5, `${mood} a${i} ink on tinted chrome`);
    }
    assertContrast(v.focus, v.bg, 3, `${mood} focus ring on canvas`);
    assertContrast(v.focus, v.paper, 3, `${mood} focus ring on paper`);
    assertContrast(v.focus, composite(v['glass-strong'], v.bg), 3, `${mood} focus ring on glass`);
    assertContrast(v.focus, v['accent-soft'], 3, `${mood} focus ring on accent tint`);
    for (const aurora of AURORA) {
      assertContrast(v.focus, composite(v['glass-strong'], v[aurora]), 3, `${mood} focus ring on chrome/${aurora}`);
    }
  }
  assert.ok(checked >= 400, `expected at least 400 contrast checks, ran ${checked}`);
  console.log(`contrast assertions: ${checked}`);
});
