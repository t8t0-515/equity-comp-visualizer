import { describe, expect, it } from 'vitest';
import { lensButton, lensCount } from '../../src/components/LensBar/LensBar.jsx';
import { defaults } from '../../src/state/defaults.js';

const ui = (lenses, focus = lenses.at(-1) ?? null) => ({ ...defaults.ui, lenses, focus });

describe('lens bar (How It Works sheet 20)', () => {
  it('marks open lenses with a check and closed ones with a plus', () => {
    expect(lensButton('tax', ui(['tax'])).label).toBe('✓ Tax');
    expect(lensButton('filings', ui(['tax'])).label).toBe('+ Filings');
    expect(lensButton('whatIf', ui([])).label).toBe('+ What-if events');
  });

  it('gives the lens in focus a ring and says so in its name (20B)', () => {
    const tax = lensButton('tax', ui(['tax']));
    expect(tax.inFocus).toBe(true);
    expect(tax.ariaLabel).toBe('Tax · in focus');
    expect(lensButton('filings', ui(['tax'])).inFocus).toBe(false);
  });

  it('starts its name with the words on the button, so a voice command reaches it (WCAG 2.5.3)', () => {
    const filings = lensButton('filings', ui(['filings']), 0, 'participant', 1);
    expect(filings.ariaLabel).toBe('Filings 1 conflict · in focus');
    expect(filings.ariaLabel.startsWith(`${filings.label.slice(2)} ${filings.conflicts}`)).toBe(true);
  });

  it('counts the what-if events on the What-if button (20E)', () => {
    expect(lensButton('whatIf', ui(['whatIf']), 2).label).toBe('✓ What-if events · 2');
    expect(lensButton('whatIf', ui([]), 0).label).toBe('+ What-if events');
  });

  it('dashes the fourth lens with three open, and says how to get it (20C)', () => {
    const three = ui(['filings', 'accounting', 'whatIf'], 'accounting');
    const tax = lensButton('tax', three);
    expect(tax.blocked).toBe(true);
    expect(tax.tooltip).toBe('Three bands is the limit, so the timeline stays readable. Close one to open Tax.');
    expect(lensButton('filings', three).blocked).toBe(false);
  });

  it('counts the open bands, naming the focus once two or more are open', () => {
    expect(lensCount(ui([]))).toBe('0 of 3 bands open');
    expect(lensCount(ui(['tax']))).toBe('1 of 3 bands open');
    expect(lensCount(ui(['tax', 'filings']))).toBe('2 of 3 bands open · Filings in focus');
  });
});
