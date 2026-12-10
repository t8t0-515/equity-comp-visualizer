// The palette (CLAUDE.md 7.8) meets WCAG AA wherever it carries text or
// meaning (section 3): 4.5:1 for text, 3:1 for lines and marks that a reader
// has to see (WCAG 1.4.11). Read from tokens.css, so a change there is checked.
// The rendered page is audited in the browser for each milestone; dimmed and
// inactive controls are exempt there, as WCAG 1.4.3 allows.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');
const tokens = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map(([, name, value]) => [name, value.toLowerCase()]));

const channel = (hex, i) => {
  const v = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex) => 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const pair = (fg, bg) => contrast(tokens[fg], tokens[bg]);

const LENS = ['tax', 'filings', 'accounting', 'whatif'];

describe('design tokens', () => {
  it('holds the brief’s palette exactly (CLAUDE.md 7.8.1 to 7.8.3)', () => {
    expect(tokens['tax-line']).toBe('#2563eb');
    expect(tokens['filings-fill']).toBe('#ffedd5');
    expect(tokens['accounting-text']).toBe('#18181b');
    expect(tokens['whatif-line']).toBe('#6d28d9');
    expect(tokens['conflict-red']).toBe('#b91c1c');
    expect(tokens['warning-text']).toBe('#78350f');
    expect(tokens['fixed-border']).toBe('#86efac');
    expect(['#18181b', '#3f3f46', '#52525b', '#a1a1aa', '#d4d4d8', '#e4e4e7', '#f4f4f5', '#ffffff'].every((c) => Object.values(tokens).includes(c))).toBe(true);
  });

  it('gives every lens readable text on its fill and on white', () => {
    for (const lens of LENS) {
      expect(pair(`${lens}-text`, `${lens}-fill`), lens).toBeGreaterThanOrEqual(4.5);
      expect(pair(`${lens}-text`, 'white'), lens).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('draws every lens line visibly on white and on its fill', () => {
    for (const lens of LENS) {
      expect(pair(`${lens}-line`, 'white'), lens).toBeGreaterThanOrEqual(3);
      expect(pair(`${lens}-line`, `${lens}-fill`), lens).toBeGreaterThanOrEqual(3);
    }
  });

  it('gives every banner readable text on its fill', () => {
    for (const banner of ['conflict', 'warning', 'fixed']) expect(pair(`${banner}-text`, `${banner}-fill`), banner).toBeGreaterThanOrEqual(4.5);
    expect(pair('conflict-red', 'conflict-fill')).toBeGreaterThanOrEqual(4.5);
    expect(pair('conflict-red', 'white')).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the text neutrals readable on white and on the lightest gray', () => {
    for (const ink of ['ink-900', 'ink-700', 'ink-600']) {
      expect(pair(ink, 'white'), ink).toBeGreaterThanOrEqual(4.5);
      expect(pair(ink, 'ink-100'), ink).toBeGreaterThanOrEqual(4.5);
    }
    expect(pair('white', 'ink-900')).toBeGreaterThanOrEqual(4.5);
    expect(pair('ink-900', 'highlight')).toBeGreaterThanOrEqual(4.5);
  });
});
