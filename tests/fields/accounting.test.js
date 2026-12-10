// The Accounting settings (How It Works sheet 6, editor group 7, Participant
// vs Admin screens 3 and 7) and the IFRS 2 locks (pipeline stage 3).

import { describe, expect, it } from 'vitest';
import { borrowedFields, lensSettingsFields } from '../../src/components/SettingsPanel/LensSettings.jsx';
import { accountingSummary } from '../../src/components/SettingsPanel/accountingSummary.js';
import { displayValue, fieldHint, fieldLock } from '../../src/components/SettingsPanel/fieldText.js';
import { compute } from '../../src/engine/compute.js';
import { effectiveValue } from '../../src/engine/locks.js';
import { fieldAt } from '../../src/fields/registry.js';
import { applyChanges, getPath } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const ATTR = 'settings.accounting.attribution';
const FORF = 'settings.accounting.forfeitures';
const ifrs = applyChanges(defaults, { 'settings.accounting.standard': 'ifrs2' });
const termination = applyChanges(defaults, { events: [{ id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' }] });

describe('the IFRS 2 locks (CLAUDE.md section 4, sheet 9 "Under IFRS 2")', () => {
  it('shows the forced value and the reason while IFRS 2 holds them', () => {
    const attr = fieldLock(fieldAt(ATTR), ifrs, 'admin');
    expect(attr).toMatchObject({ value: 'graded', text: 'Graded', reason: 'IFRS 2 treats each tranche as its own award', tag: 'Locked by IFRS 2', cite: 'IFRS 2.15 and IG11' });
    const forf = fieldLock(fieldAt(FORF), ifrs, 'admin');
    expect(forf).toMatchObject({ value: 'estimate', text: 'Estimate', reason: 'IFRS 2 requires an estimate', cite: 'IFRS 2.20' });
  });

  it("keeps the reader's own choices in state, and brings them back under US GAAP", () => {
    expect(getPath(ifrs, ATTR)).toBe('straight');
    expect(getPath(ifrs, FORF)).toBe('asOccur');
    expect(effectiveValue(ifrs, ATTR)).toBe('graded');
    expect(fieldLock(fieldAt(ATTR), defaults, 'admin')).toBeNull();
    expect(fieldHint(fieldAt(ATTR), defaults, compute(defaults), 'admin')).toBe('Locks to graded under IFRS 2');
  });

  it('matches the locked findings stage 3 produces', () => {
    const locked = compute(ifrs).findings.filter((f) => f.level === 'locked');
    expect(locked.map((f) => [f.id, f.items[0], f.values.forced])).toEqual([
      ['ifrs2Graded', ATTR, 'graded'],
      ['ifrs2Estimate', FORF, 'estimate'],
    ]);
  });
});

describe('where the Accounting settings show', () => {
  const panel = (view, state = defaults) => lensSettingsFields('accounting', state, compute(state), view).map((e) => e.path.split('.').slice(2).join('.'));

  it('gives administrators full controls, with the rate only while estimating (screen 7, editor group 7)', () => {
    expect(panel('admin')).toEqual(['standard', 'attribution', 'forfeitures', 'model', 'expectedTerm.method', 'volatility', 'riskFreeRate', 'dividendYield']);
    expect(panel('admin', ifrs)).toContain('forfeitureRate');
  });

  it('gives participants the standard and model read-only, and the plain-language switch (screen 3)', () => {
    expect(panel('participant')).toEqual(['standard', 'model', 'plainLanguage']);
  });

  it('borrows the corporate rate from Tax for administrators only', () => {
    expect(borrowedFields('accounting', defaults, 'admin').map((e) => e.path)).toEqual(['settings.tax.corporateRate']);
    expect(borrowedFields('accounting', defaults, 'participant')).toEqual([]);
  });

  it('names the expected term and the input ranges in hints', () => {
    const r = compute(defaults);
    expect(fieldHint(fieldAt('settings.accounting.expectedTerm.method'), defaults, r, 'admin')).toBe('6.08 years, by the simplified method (SEC SAB Topic 14)');
    expect(fieldHint(fieldAt('settings.accounting.volatility'), defaults, r, 'admin')).toBe('5% to 150%');
    expect(fieldHint(fieldAt('settings.accounting.forfeitureRate'), defaults, r, 'admin')).toBe('0% to 50% a year');
    expect(displayValue(fieldAt('settings.accounting.model'), 'blackScholes', 'participant')).toBe('Black-Scholes');
  });
});

describe('the summary under the fields (screens 3, 7 and 8)', () => {
  it('shows the fair value and the total to expense', () => {
    const s = accountingSummary(defaults, compute(defaults), 'admin');
    expect(s.fairValue).toEqual({ label: 'Fair value per option', perOption: '$4.55', line: '× 4,000 = $18,200 to expense' });
    expect(s.rows).toEqual([]);
    expect(s.estimateHint).toBeNull();
  });

  it('tells participants how the cost is spread, by the attribution in force', () => {
    expect(accountingSummary(defaults, compute(defaults), 'participant').rows).toEqual([{ id: 'spreadOver', label: 'Spread over', value: '4 years, evenly' }]);
    expect(accountingSummary(ifrs, compute(ifrs), 'participant').rows[0].value).toBe('4 years, front-loaded');
  });

  it('offers the estimate after a termination under as-they-occur (screen 8)', () => {
    expect(accountingSummary(termination, compute(termination), 'admin').estimateHint).toBe(
      'Switch to Estimate and the $193 reversal becomes a true-up against the estimated rate.',
    );
  });

  it('shows nothing while an input needs a fix', () => {
    const bad = applyChanges(defaults, { 'settings.accounting.volatility': 2 });
    expect(accountingSummary(bad, compute(bad), 'admin')).toBeNull();
  });
});
