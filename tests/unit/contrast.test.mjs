import test from 'node:test';
import assert from 'node:assert/strict';

/* WCAG 2.x relative-luminance contrast guards for the PRISM v2 glass system. */

const rgb = (hex) => {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16));
};
const hex = (channels) =>
  `#${channels.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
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
const assertContrast = (fg, bg, min, label) => {
  const ratio = contrast(fg, bg);
  assert.ok(ratio >= min, `${label}: ${fg} on ${bg} = ${ratio.toFixed(2)}:1 (needs ${min}:1)`);
};

const BG = '#070818';
const ACCENTS = {
  aurora: ['#8b7bff', '#3ed8ff', '#ff7ac8', '#ffb86b', '#6ef3c5', '#ff7ad9'],
  solstice: ['#ffb347', '#ffd36e', '#ff7e6b', '#f7a072', '#f6c177', '#d96c8a'],
  abyss: ['#38f2c8', '#3aa8ff', '#5ef2b8', '#44d7e8', '#7af0d1', '#6accff'],
};
const INK = '#f4f6ff';
const INK2 = '#c6cbe6';
const MUTED = '#98a1c4';
const FAINT = '#9aa3c6';
/* Worst-case glass composite: brightest accent / white under dark veil, then 56% dark glass tint */
const worstGlassBackdrops = [...ACCENTS.aurora.slice(0, 4), '#ff7ad9', '#ffffff'].map((bright) => {
  const veiled = mix(bright, BG, 0.38);
  return { bright, glass: mix('#0a0e22', veiled, 0.56), strong: mix('#0a0e22', veiled, 0.76) };
});

test('base surface text tokens clear WCAG AA (and AAA for main copy)', () => {
  assertContrast(INK, BG, 7, 'ink on ground');
  assertContrast(INK2, BG, 7, 'ink-2 on ground');
  assertContrast(MUTED, BG, 4.5, 'muted on ground');
  assertContrast(FAINT, BG, 4.5, 'faint on ground');
});

test('all six accent colours stay legible as coloured labels in every atmosphere', () => {
  for (const [name, colors] of Object.entries(ACCENTS)) {
    for (const color of colors) assertContrast(color, BG, 4.5, `${name} accent ${color}`);
  }
});

test('text on the darkest translucent glass stays readable over bright shader pigments', () => {
  for (const { bright, glass, strong } of worstGlassBackdrops) {
    assertContrast(INK, glass, 4.5, `ink over glass above ${bright}`);
    assertContrast(INK2, glass, 4.5, `ink-2 over glass above ${bright}`);
    assertContrast(MUTED, glass, 4.5, `muted over glass above ${bright}`);
    assertContrast(FAINT, glass, 4.5, `faint over glass above ${bright}`);
    assertContrast(INK, strong, 4.5, `ink over strong glass above ${bright}`);
    assertContrast(MUTED, strong, 4.5, `muted over strong glass above ${bright}`);
  }
});

test('primary button, form fields, errors and placeholder text meet WCAG AA', () => {
  assertContrast('#080a1a', '#ffffff', 7, 'primary button text');
  const inputBg = mix('#ffffff', mix('#0a0e22', mix('#3a2bd0', BG, 0.38), 0.76), 0.085);
  assertContrast(INK, inputBg, 7, 'form input text');
  assertContrast(MUTED, inputBg, 4.5, 'form placeholder text');
  assertContrast('#ffb9c0', inputBg, 4.5, 'field error text on input');
  const errorBg = mix('#ff5c6e', mix('#0a0e22', BG, 0.76), 0.08);
  assertContrast('#ffb9c0', errorBg, 4.5, 'field error text on error tint');
  assertContrast('#ffc4c9', mix('#ff6e80', BG, 0.09), 4.5, 'form summary text');
});

test('solid coloured buttons with dark text meet large / normal thresholds', () => {
  for (const color of [...ACCENTS.aurora, ...ACCENTS.abyss]) {
    assertContrast('#080a1a', color, 4.5, `dark label on accent ${color}`);
  }
});
