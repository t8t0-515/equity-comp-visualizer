// The Filings settings (How It Works sheet 5, editor group 6, CLAUDE.md
// section 6 and 7.11.6).

import { describe, expect, it } from 'vitest';
import { borrowedFields, lensSettingsFields } from '../../src/components/SettingsPanel/LensSettings.jsx';
import { fieldHint } from '../../src/components/SettingsPanel/fieldText.js';
import { compute } from '../../src/engine/compute.js';
import { fieldAt, withLinks } from '../../src/fields/registry.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const S16 = 'settings.filings.section16';
const AFF = 'settings.filings.affiliate';
const ADOPTED = 'settings.filings.tenb51.adoptionDate';

describe('Section 16 turns Affiliate on (CLAUDE.md section 6)', () => {
  it('adds Affiliate to a change that turns Section 16 on', () => {
    expect(withLinks({ [S16]: true })).toEqual({ [AFF]: true, [S16]: true });
  });

  it('leaves Affiliate alone when Section 16 goes off, or Affiliate itself changes', () => {
    expect(withLinks({ [S16]: false })).toEqual({ [S16]: false });
    expect(withLinks({ [AFF]: false })).toEqual({ [AFF]: false });
    expect(withLinks({ 'grant.options': 10 })).toEqual({ 'grant.options': 10 });
  });

  it('keeps a value the change sets itself', () => {
    expect(withLinks({ [S16]: true, [AFF]: false })).toEqual({ [S16]: true, [AFF]: false });
  });
});

describe('where the Filings settings show', () => {
  const panel = (view, changes = {}) => {
    const state = applyChanges(defaults, changes);
    return lensSettingsFields('filings', state, compute(state), view).map((e) => e.path);
  };

  it('keeps holder status in the holder group, borrowed read-only by Filings (CLAUDE.md 7.11.6)', () => {
    expect(fieldAt(S16).group).toBe('holder');
    expect(fieldAt(AFF).group).toBe('holder');
    expect(borrowedFields('filings', defaults).map((e) => e.path)).toEqual([S16, AFF]);
    expect(borrowedFields('tax', defaults)).toEqual([]);
  });

  it("shows each view its own side (sheet 5's Shown in)", () => {
    expect(panel('participant')).toEqual(['settings.filings.showWindows', 'settings.filings.tenb51.enabled']);
    expect(panel('admin')).toEqual([
      'company.fiscalYearEnd',
      'settings.filings.companyFilesForm4',
      'settings.filings.preClearance',
      'settings.filings.proxy',
      'settings.filings.showWindows',
      'settings.filings.windowCloseDay',
      'settings.filings.windowClosedThroughDay',
    ]);
  });

  it('shows the adoption date only with the plan on, and the window days only with windows shown', () => {
    expect(panel('participant', { 'settings.filings.tenb51.enabled': true })).toContain(ADOPTED);
    expect(panel('admin', { 'settings.filings.showWindows': false })).not.toContain('settings.filings.windowCloseDay');
  });
});

describe('Filings hints', () => {
  const hint = (path, changes = {}, view = 'participant') => {
    const state = applyChanges(defaults, changes);
    return fieldHint(fieldAt(path), state, compute(state), view);
  };

  it('names the Form 144 thresholds from the rules file', () => {
    expect(hint(AFF)).toBe('Adds Form 144 above 5,000 shares or $50,000');
  });

  it('names the window days, and hides while one needs a fix', () => {
    expect(hint('settings.filings.showWindows', { 'settings.filings.windowCloseDay': 10 })).toBe(
      "Closed from the 10th of each quarter's last month through the 25th of the next",
    );
    expect(hint('settings.filings.showWindows', { 'settings.filings.windowCloseDay': 0 })).toBeNull();
  });

  it('gives the cooling-off end and the first sale once the plan has a date (CLAUDE.md section 8)', () => {
    const on = { 'settings.filings.tenb51.enabled': true };
    expect(hint(ADOPTED, on)).toBeNull();
    expect(hint(ADOPTED, { ...on, [ADOPTED]: '2029-03-01' })).toBe('Cooling-off through May 30, 2029, so the first sale is May 31, 2029');
    expect(hint(ADOPTED, { ...on, [ADOPTED]: '2028-12-08' })).toBe('Cooling-off through Mar 8, 2029, so the first sale is Mar 9, 2029');
  });
});

describe('Filings input limits', () => {
  const errors = (changes) => compute(applyChanges(defaults, changes)).findings.filter((f) => f.level === 'inputError');

  it('takes window days from 1 to 31', () => {
    expect(errors({ 'settings.filings.windowCloseDay': 31 })).toEqual([]);
    expect(errors({ 'settings.filings.windowCloseDay': 0 }).map((f) => [f.id, f.items[0]])).toEqual([['outOfRange', 'settings.filings.windowCloseDay']]);
    expect(errors({ 'settings.filings.windowClosedThroughDay': 2.5 }).map((f) => f.id)).toEqual(['wholeNumber']);
  });

  it('checks a typed adoption date only while the plan is on', () => {
    expect(errors({ [ADOPTED]: 'soon' })).toEqual([]);
    expect(errors({ 'settings.filings.tenb51.enabled': true, [ADOPTED]: 'soon' }).map((f) => [f.id, f.items[0]])).toEqual([['notADate', ADOPTED]]);
    expect(errors({ 'settings.filings.tenb51.enabled': true, [ADOPTED]: null })).toEqual([]);
  });
});
