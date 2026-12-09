import { describe, expect, it } from 'vitest';
import {
  displayValue,
  fieldErrors,
  fieldHint,
  fieldLabel,
  fieldOptions,
  followsText,
} from '../../src/components/SettingsPanel/fieldText.js';
import { compute } from '../../src/engine/compute.js';
import { fieldAt, registry } from '../../src/fields/registry.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const results = compute(defaults);
const at = (path) => fieldAt(path);

describe('field words, from the registry and content.json', () => {
  it('has a label and readable hint for every field, in both views', () => {
    for (const entry of registry) {
      for (const view of ['participant', 'admin']) {
        expect(fieldLabel(entry, view)).toMatch(/\S/);
        const hint = fieldHint(entry, defaults, results, view);
        if (hint !== null) expect(hint).not.toMatch(/[{}]/);
      }
    }
  });

  it('fills hints from the limits, the schedule and the results', () => {
    expect(fieldHint(at('grant.options'), defaults, results)).toBe('1 to 10,000,000');
    expect(fieldHint(at('vesting.lengthMonths'), defaults, results)).toBe('1 to 120 months');
    expect(fieldHint(at('plan.exercise.date'), defaults, results)).toBe('2,083 options vested by then');
    expect(fieldHint(at('plan.exercise.shares'), defaults, results)).toBe('Up to 2,083');
    expect(fieldHint(at('plan.exercise.fmv'), defaults, results)).toBe('Sets the spread: FMV minus $10.00');
    expect(fieldHint(at('plan.sale.date'), defaults, results)).toBe('Long-term from Mar 3, 2029');
    expect(fieldHint(at('plan.sale.shares'), defaults, results)).toBe('Up to the 2,000 exercised');
  });

  it('says how many shares the sale follows, in the singular for one', () => {
    expect(fieldHint(at('plan.sale.allExercised'), defaults, results)).toBe('2,000 shares · follows the exercise');
    const one = applyChanges(defaults, { 'plan.exercise.shares': 1 });
    expect(fieldHint(at('plan.sale.allExercised'), one, compute(one))).toBe('1 share · follows the exercise');
    const off = applyChanges(defaults, { 'plan.sale.allExercised': false });
    expect(fieldHint(at('plan.sale.allExercised'), off, compute(off))).toBe('Sells only the shares entered below');
  });

  it('hides a hint whose value can\'t be known yet', () => {
    const broken = applyChanges(defaults, { 'grant.options': 'abc' });
    expect(fieldHint(at('plan.exercise.date'), broken, compute(broken))).toBeNull();
  });

  it('hides a hint whose value comes from a field that needs a fix (open question 42)', () => {
    const tooMany = applyChanges(defaults, { 'plan.exercise.shares': 3000, 'plan.sale.allExercised': false });
    expect(fieldHint(at('plan.sale.shares'), tooMany, compute(tooMany))).toBeNull();
    const following = applyChanges(defaults, { 'plan.exercise.shares': 3000 });
    expect(fieldHint(at('plan.sale.allExercised'), following, compute(following))).toBeNull();
    const noStrike = applyChanges(defaults, { 'grant.strike': 0 });
    expect(fieldHint(at('plan.exercise.fmv'), noStrike, compute(noStrike))).toBeNull();
    // A hint with no value of its own still shows.
    expect(fieldHint(at('grant.strike'), noStrike, compute(noStrike))).toBe('Per share');
  });

  it('shows hintOff for a toggle that is off', () => {
    const off = applyChanges(defaults, { 'plan.exercise.enabled': false });
    expect(fieldHint(at('plan.exercise.enabled'), off, compute(off))).toBe('Nothing is taxed until you exercise.');
    expect(fieldHint(at('plan.exercise.enabled'), defaults, results)).toBeNull();
  });

  it('labels choices, with short labels for segments and later options marked', () => {
    expect(fieldOptions(at('grant.termYears'), 'participant')).toEqual([
      { value: 5, label: '5 years', later: false },
      { value: 7, label: '7 years', later: false },
      { value: 10, label: '10 years', later: false },
    ]);
    expect(fieldOptions(at('company.type'), 'participant', { short: true })).toEqual([
      { value: 'public', label: 'Public', later: false },
      { value: 'private', label: 'Private · later', later: true },
    ]);
    expect(fieldOptions(at('holder.type'), 'participant', { short: true })[1].label).toBe('Director');
  });

  it('shows values as the reader would type them, and unset values by what they follow', () => {
    expect(displayValue(at('grant.strike'), 10, 'participant')).toBe('$10.00');
    expect(displayValue(at('grant.date'), '2026-01-15', 'participant')).toBe('Jan 15, 2026');
    expect(displayValue(at('vesting.rounding'), 'cumulativeFloor', 'participant')).toBe('Cumulative floor');
    expect(displayValue(at('vesting.start'), null, 'participant')).toBe('Grant date');
    expect(followsText(at('vesting.cliffPercent'), defaults, results, 'participant')).toBe('25% · follows the length');
  });

  it('puts each input error under its field, with its one-click fix (sheet 18F)', () => {
    const state = applyChanges(defaults, { 'plan.exercise.shares': 3000 });
    const errors = fieldErrors(at('plan.exercise.shares'), compute(state), 'participant');
    expect(errors).toEqual([
      {
        id: 'tooManyExercised',
        message: 'Only 2,083 are vested on Mar 2, 2028.',
        fix: { label: 'Use 2,083', change: { 'plan.exercise.shares': 2083 } },
      },
    ]);
    expect(fieldErrors(at('plan.exercise.date'), compute(state), 'participant')).toEqual([]);
  });

  it('names the rates for the exercise year in the Tax settings (sheets 18A and 18B)', () => {
    const method = at('settings.tax.withholdingMethod');
    expect(fieldLabel(method, 'participant')).toBe('Withholding at exercise');
    expect(fieldLabel(method, 'admin')).toBe('Federal withholding method');
    expect(displayValue(method, 'flat', 'participant', defaults, results)).toBe('Flat 22% supplemental');
    expect(fieldHint(method, defaults, results, 'participant')).toBe('Set by your employer');
    expect(fieldOptions(method, 'admin', { short: true, state: defaults })).toEqual([
      { value: 'flat', label: 'Flat 22%', later: false },
      { value: 'aggregate', label: 'Aggregate · next', later: true },
    ]);
    expect(fieldLabel(at('settings.tax.participant.niit'), 'participant', defaults)).toBe('Net investment income tax (3.8%)');
  });

  it("shows a toggle's hint while it's off, unless it has its own words for off", () => {
    expect(fieldHint(at('settings.tax.over1M'), defaults, results, 'admin')).toBe('Forces 37% on the excess');
    expect(fieldHint(at('settings.tax.covered162m'), defaults, results, 'admin')).toBe('Caps the deduction at $1M a year');
    const ssBase = at('settings.tax.underSSWageBase');
    expect(fieldHint(ssBase, defaults, results, 'admin')).toBe('6.2% applies on both sides');
    const over = applyChanges(defaults, { 'settings.tax.underSSWageBase': false });
    expect(fieldHint(ssBase, over, compute(over), 'admin')).toBe('Over the wage base: no 6.2% on either side');
    expect(fieldHint(ssBase, over, compute(over), 'participant')).toBe('Set by your employer');
  });

  it('labels the rate choices as percents, and an unset state rate as None', () => {
    expect(fieldOptions(at('settings.tax.participant.bracket'), 'participant').map((o) => o.label)).toEqual(['10%', '12%', '22%', '24%', '32%', '35%', '37%']);
    expect(fieldOptions(at('settings.tax.participant.ltRate'), 'participant').map((o) => o.label)).toEqual(['0%', '15%', '20%']);
    expect(displayValue(at('settings.tax.participant.stateRate'), null, 'participant')).toBe('None');
    expect(displayValue(at('settings.tax.participant.stateRate'), 0.05, 'participant')).toBe('5%');
    expect(fieldHint(at('settings.tax.corporateRate'), defaults, results, 'admin')).toBe('0% to 40%');
  });

  it('reads limits in the field\'s own format', () => {
    const state = applyChanges(defaults, { 'grant.options': 20_000_000 });
    const [error] = fieldErrors(at('grant.options'), compute(state), 'participant');
    expect(error.message).toBe('Enter a value from 1 to 10,000,000.');
    expect(error.fix).toBeNull();
  });
});
