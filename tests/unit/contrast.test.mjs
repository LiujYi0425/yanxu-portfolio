import test from 'node:test';
import assert from 'node:assert/strict';

/* WCAG 2.x relative-luminance contrast guards for the design tokens. */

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

test('light theme text meets WCAG AA on paper surfaces', () => {
  const paper = '#f2e9d9';
  const paper2 = '#e9dec9';
  const card = '#f8f2e6';
  assertContrast('#1d1a16', paper, 7, 'ink on paper');
  assertContrast('#3b352c', paper, 7, 'ink-2 on paper');
  assertContrast('#655b4c', paper, 4.5, 'muted on paper');
  assertContrast('#655b4c', paper2, 4.5, 'muted on paper-2');
  assertContrast('#655b4c', card, 4.5, 'muted on card');
  assertContrast('#695f50', paper, 4.5, 'faint on paper');
  assertContrast('#695f50', paper2, 4.5, 'faint on paper-2');
  for (const ink of ['#9e301c', '#164f57', '#74500f', '#20523b', '#733d56', '#223b63']) {
    assertContrast(ink, paper, 4.5, `accent ink ${ink} on paper`);
    assertContrast(ink, paper2, 4.5, `accent ink ${ink} on paper-2`);
  }
});

test('pigment fills carry legible on-colour text', () => {
  const chips = [
    ['#c8462c', '#fffaf0'],
    ['#1f6069', '#f8f2e4'],
    ['#c8912f', '#1d1a16'],
    ['#2f6b50', '#f6f1e3'],
    ['#975a74', '#fff6ee'],
    ['#2c4a78', '#f6f1e3'],
  ];
  for (const [bg, fg] of chips) assertContrast(fg, bg, 4.5, `chip ${fg} on ${bg}`);
});

test('dark theme text and accent inks meet WCAG AA', () => {
  const paper = '#16130f';
  const card = '#1e1a14';
  assertContrast('#f0e7d6', paper, 7, 'ink on dark paper');
  assertContrast('#a99d89', paper, 4.5, 'muted on dark paper');
  assertContrast('#a99d89', card, 4.5, 'muted on dark card');
  assertContrast('#938875', paper, 4.5, 'faint on dark paper');
  assertContrast('#938875', card, 4.5, 'faint on dark card');
  for (const ink of ['#f08c73', '#7cc7ce', '#e8bd67', '#8bcbac', '#dda3ba', '#a2b9e2']) {
    assertContrast(ink, paper, 4.5, `dark accent ${ink}`);
    assertContrast(ink, card, 4.5, `dark accent ${ink} on card`);
  }
});

test('permanent dark sections and footer remain readable', () => {
  for (const ink of ['#f08c73', '#7cc7ce', '#e8bd67', '#8bcbac', '#dda3ba', '#a2b9e2']) {
    assertContrast(ink, '#171410', 4.5, `honors accent ${ink}`);
  }
  assertContrast('#f0e7d5', '#171410', 7, 'honors ink');
  assertContrast('#a69b87', '#171410', 4.5, 'honors muted');
  assertContrast('#f0e7d5', '#15120e', 7, 'footer ink');
  for (const alpha of [0.56, 0.64, 0.68, 0.7]) {
    assertContrast(mix('#f0e7d5', '#15120e', alpha), '#15120e', 4.5, `footer text at alpha ${alpha}`);
  }
  for (const alpha of [0.74, 0.78]) {
    assertContrast(mix('#f2e9d9', '#1e3558', alpha), '#1e3558', 4.5, `contact text at alpha ${alpha}`);
  }
  assertContrast('#f2e9d9', '#1e3558', 7, 'contact body');
  assertContrast('#e8bd67', '#1e3558', 4.5, 'contact gold');
});

test('form paper surface and error states meet WCAG AA', () => {
  const card = '#fbf6ec';
  const input = '#f5eddf';
  assertContrast('#1d1a16', card, 7, 'form ink');
  assertContrast('#3b352c', card, 7, 'form ink-2');
  assertContrast('#655b4c', card, 4.5, 'form muted');
  assertContrast('#655b4c', input, 4.5, 'form input muted');
  assertContrast('#6f6555', input, 4.5, 'form placeholder');
  assertContrast('#962f1b', card, 4.5, 'form error text');
  assertContrast('#962f1b', '#fbede6', 4.5, 'form error text on error fill');
});

test('large display accent still clears the 3:1 threshold', () => {
  assertContrast('#c8462c', '#f2e9d9', 3, 'vermilion display on paper');
});
