import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const tokensCss = readFileSync(path.join(ROOT, 'src/styles/tokens.css'), 'utf8');

/* WCAG 2.x contrast guards for the PRISM Frosted Prism light glass palette. */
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
const GLASS_TIERS = ['glass-soft', 'glass', 'glass-strong'];

test('glass material tokens stay in a frosted, readable range', () => {
  const root = parseRoot();
  for (const tier of GLASS_TIERS) assert.ok(root[tier], `missing ${tier}`);
  assert.ok(alphaOf(root['glass-soft']) >= 0.3 && alphaOf(root['glass-soft']) <= 0.5, 'glass-soft should stay translucent but readable');
  assert.ok(alphaOf(root.glass) >= 0.45 && alphaOf(root.glass) <= 0.65, 'glass should stay translucent but readable');
  assert.ok(alphaOf(root['glass-strong']) >= 0.65 && alphaOf(root['glass-strong']) <= 0.85, 'glass-strong should stay strong');
  assert.match(root['glass-blur'], /^\d+px$/);
  assert.match(root['glass-blur-strong'], /^\d+px$/);
  assert.ok(parseFloat(root['glass-blur-strong']) > parseFloat(root['glass-blur']), 'strong glass should blur more');
  for (const mood of MOODS) {
    const v = parseMood(mood);
    assert.match(v.bg, /^#[0-9A-F]{6}$/i);
    for (const aurora of AURORA) assert.match(v[aurora], /^#[0-9A-F]{6}$/i, `${mood} ${aurora}`);
  }
});

test('every mood: ink hierarchy clears WCAG AA/AAA on canvas, paper and every glass tier over aurora light', () => {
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
      for (const tier of GLASS_TIERS) {
        const glassOverAurora = composite(v[tier], v[aurora]);
        assertContrast(v.ink, glassOverAurora, 7, `${mood} ink on ${tier}/${aurora}`);
        assertContrast(v['ink-2'], glassOverAurora, 7, `${mood} ink-2 on ${tier}/${aurora}`);
        assertContrast(v.muted, glassOverAurora, 4.5, `${mood} muted on ${tier}/${aurora}`);
        assertContrast(v.faint, glassOverAurora, 4.5, `${mood} faint on ${tier}/${aurora}`);
      }
    }
  }
});

test('all seven accent inks stay legible on soft tints, tinted glass and canvas in every mood', () => {
  for (const mood of MOODS) {
    const v = parseMood(mood);
    for (let i = 1; i <= 7; i += 1) {
      const cink = v[`a${i}i`];
      const csoft = v[`a${i}s`];
      const cardGlass = composite(v.glass, csoft);
      const washed = mix(csoft, v.paper, 0.55);
      assertContrast(cink, csoft, 4.5, `${mood} a${i} ink on soft tint`);
      assertContrast(cink, v.bg, 4.5, `${mood} a${i} ink on canvas`);
      assertContrast(cink, v.paper, 4.5, `${mood} a${i} ink on paper`);
      assertContrast(cink, cardGlass, 4.5, `${mood} a${i} ink on tinted glass`);
      assertContrast(cink, washed, 4.5, `${mood} a${i} ink on washed tint`);
      assertContrast(v.ink, csoft, 7, `${mood} ink on a${i} soft tint`);
    }
  }
});

test('glass forms, error copy and buttons clear WCAG AA in every mood', () => {
  for (const mood of MOODS) {
    const v = parseMood(mood);
    const panelGlass = composite(v.glass, v['aurora-2']);
    const input = composite('rgba(255,255,255,0.55)', panelGlass);
    assertContrast(v.ink, input, 7, `${mood} input value`);
    assertContrast(v.faint, input, 4.5, `${mood} placeholder`);
    assertContrast(v.muted, input, 4.5, `${mood} field hint`);
    assertContrast(v.error, v['error-bg'], 4.5, `${mood} error text on error surface`);
    assertContrast(v.ink, v['error-bg'], 7, `${mood} ink on error surface`);
    assertContrast(v.paper, v.ink, 7, `${mood} primary button label on ink`);
    const primaryEnd = mix(v.ink, v.a2i, 0.78);
    assertContrast(v.paper, primaryEnd, 7, `${mood} primary button label on accent end`);
    assertContrast(v.ink, composite(v.glass, v['aurora-1']), 7, `${mood} glass button label`);
    assertContrast(v['ink-2'], composite(v['glass-soft'], v['aurora-2']), 4.5, `${mood} glass pill secondary text`);
  }
});

test('active chips, badges and focus rings stay visible against canvas and glass', () => {
  for (const mood of MOODS) {
    const v = parseMood(mood);
    for (let i = 1; i <= 7; i += 1) {
      const chip = mix(v[`a${i}s`], v.paper, 0.2);
      const chipWashed = mix(v[`a${i}s`], v.paper, 0.55);
      assertContrast(v.ink, chip, 7, `${mood} a${i} active chip label`);
      assertContrast(v[`a${i}i`], chip, 4.5, `${mood} a${i} active chip ink`);
      assertContrast(v[`a${i}i`], chipWashed, 4.5, `${mood} a${i} washed chip ink`);
    }
    assertContrast(v.focus, v.bg, 3, `${mood} focus ring on canvas`);
    assertContrast(v.focus, v.paper, 3, `${mood} focus ring on paper`);
    assertContrast(v.focus, composite(v.glass, v.bg), 3, `${mood} focus ring on glass`);
    assertContrast(v.focus, v.a2s, 3, `${mood} focus ring on accent tint`);
    assertContrast(v.focus, v['aurora-2'], 3, `${mood} focus ring on aurora light`);
    assertContrast(v.ink, v.a2s, 7, `${mood} accent ink on accent soft`);
  }
  assert.ok(checked >= 400, `expected at least 400 contrast checks, ran ${checked}`);
  console.log(`contrast assertions: ${checked}`);
});
