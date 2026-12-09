import { describe, expect, it } from 'vitest';
import { defaults } from '../../src/state/defaults.js';
import { rulesForYear } from '../../src/engine/reference.js';
import { cashAndNet, exerciseTax, filingEstimate, formDueDate, saleTax, stateTaxLine } from '../../src/engine/tax.js';
import { isFederalHoliday } from '../../src/rules/holidays.js';

const rules2028 = rulesForYear(2028).values;
const tax = defaults.settings.tax;
const participant = tax.participant;

const ex = (overrides = {}) =>
  exerciseTax({ holderType: 'employee', shares: 2000, fmv: 25, strike: 10, tax, rules: rules2028, ...overrides });

describe('rulesForYear (CLAUDE.md 7.2.13)', () => {
  it('projects later years from the latest file', () => {
    expect(rulesForYear(2026)).toMatchObject({ status: 'ok', projectedFrom: null });
    expect(rulesForYear(2028)).toMatchObject({ status: 'ok', projectedFrom: 2026 });
    expect(rulesForYear(2028).values.supplementalFlatRate).toBe(0.22);
  });

  it('does not model years before the earliest file', () => {
    expect(rulesForYear(2025)).toEqual({ status: 'notModeled', reason: 'yearNotLoaded', year: 2025 });
  });
});

describe('exerciseTax: default example', () => {
  it('withholds $8,895 on a $30,000 spread', () => {
    const r = ex();
    expect(r.spread).toBe(30000);
    expect(r.withheld).toEqual({ federal: 6600, socialSecurity: 1860, medicare: 435, additionalMedicare: 0, total: 8895 });
    expect(r.employerFica.total).toBe(2295);
    expect(r.form).toBe('W-2');
    expect(r.notModeled).toEqual([]);
  });

  it('withholds $7,409 on 1,666 shares (termination, Dec 1, 2027)', () => {
    const r = ex({ shares: 1666, rules: rulesForYear(2027).values });
    expect(r.spread).toBe(24990);
    expect(r.withheld).toMatchObject({ federal: 5498, socialSecurity: 1549, medicare: 362, total: 7409 });
    expect(r.employerFica.total).toBe(1911);
  });

  it('withholds $9,264 on 2,083 shares (7.4.5 example)', () => {
    expect(ex({ shares: 2083 }).withheld).toMatchObject({ federal: 6874, socialSecurity: 1937, medicare: 453, total: 9264 });
  });

  it('gives a director a 1099-NEC with no withholding', () => {
    const r = ex({ holderType: 'director' });
    expect(r).toMatchObject({ spread: 30000, form: '1099-NEC' });
    expect(r.withheld.total).toBe(0);
    expect(r.employerFica.total).toBe(0);
  });
});

describe('exerciseTax: thresholds apply to the excess (CLAUDE.md 7.4.3)', () => {
  it('uses 37% when the year is already over $1M of supplemental wages', () => {
    expect(ex({ tax: { ...tax, over1M: true } }).withheld.federal).toBe(11100);
  });

  it('adds 0.9% when wages are already over $200,000, with no employer match', () => {
    const r = ex({ tax: { ...tax, additionalMedicare: true } });
    expect(r.withheld.additionalMedicare).toBe(270);
    expect(r.employerFica.total).toBe(2295);
  });

  it('drops Social Security when over the wage base', () => {
    expect(ex({ tax: { ...tax, underSSWageBase: false } }).withheld.socialSecurity).toBe(0);
  });

  it('marks a spread that crosses a threshold as not modeled', () => {
    expect(ex({ shares: 100000 }).notModeled).toEqual(['crossesOver1M', 'crossesAdditionalMedicare']);
    expect(ex({ shares: 15000 }).notModeled).toEqual(['crossesAdditionalMedicare']); // $225,000
  });
});

describe('filingEstimate (CLAUDE.md 7.4.5)', () => {
  it('matches the default and the editor wireframes', () => {
    expect(filingEstimate({ spread: 30000, federalWithheld: 6600, bracket: 0.32 }).extraAtFiling).toBe(3000);
    expect(filingEstimate({ spread: 31245, federalWithheld: 6874, bracket: 0.32 })).toEqual({ federalAtBracket: 9998, extraAtFiling: 3124 });
    expect(filingEstimate({ spread: 24990, federalWithheld: 5498, bracket: 0.32 }).extraAtFiling).toBe(2499);
    expect(filingEstimate({ spread: 30000, federalWithheld: 6600, bracket: 0.35 }).extraAtFiling).toBe(3900);
  });
});

describe('saleTax', () => {
  const sale = (overrides = {}) =>
    saleTax({
      soldShares: 2000,
      salePrice: 32,
      fmvAtExercise: 25,
      strike: 10,
      exerciseDate: '2028-03-02',
      saleDate: '2029-04-10',
      participant,
      rules: rulesForYear(2029).values,
      ...overrides,
    });

  it('taxes a $14,000 long-term gain at $2,632', () => {
    const r = sale();
    expect(r).toMatchObject({ proceeds: 64000, costBasis: 50000, basis1099B: 20000, gain: 14000, longTerm: true });
    expect(r.gainTax).toEqual({ incomeTax: 2100, niit: 532, total: 2632 });
    expect(r.longTermFrom).toBe('2029-03-03');
  });

  it('taxes a sale on Nov 1, 2028 as short-term: $5,012', () => {
    const r = sale({ saleDate: '2028-11-01' });
    expect(r.longTerm).toBe(false);
    expect(r.gainTax.total).toBe(5012);
  });

  it('treats Mar 2, 2029 as short-term and Mar 3 as long-term', () => {
    expect(sale({ saleDate: '2029-03-02' }).longTerm).toBe(false);
    expect(sale({ saleDate: '2029-03-03' }).longTerm).toBe(true);
  });

  it('has no tax on a loss, and shows the 1099-B trap', () => {
    const r = sale({ salePrice: 18, saleDate: '2029-04-26' });
    expect(r).toMatchObject({ proceeds: 36000, gain: -14000, capitalLoss: 14000, apparentGainOn1099B: 16000 });
    expect(r.gainTax.total).toBe(0);
  });

  it('taxes the 1,666-share gain at $2,192', () => {
    expect(sale({ soldShares: 1666, exerciseDate: '2027-12-01' }).gainTax.total).toBe(2192);
  });

  it('long-term starts Mar 1 after a Feb 29 exercise', () => {
    expect(sale({ exerciseDate: '2028-02-29' }).longTermFrom).toBe('2029-03-01');
  });
});

describe('cashAndNet (CLAUDE.md 7.4.8)', () => {
  const s = (proceeds, gainTax) => ({ proceeds, gainTax: { total: gainTax } });

  it('matches section 8', () => {
    expect(cashAndNet({ method: 'cash', exerciseCost: 20000, withheldTotal: 8895, extraAtFiling: 3000, sale: s(64000, 2632) }))
      .toEqual({ status: 'ok', cashNeeded: 28895, net: 29473 });
    expect(cashAndNet({ method: 'sameDaySale', exerciseCost: 20000, withheldTotal: 8895, extraAtFiling: 3000, sale: s(50000, 0) }))
      .toEqual({ status: 'ok', cashNeeded: 0, net: 18105 });
    expect(cashAndNet({ method: 'cash', exerciseCost: 16660, withheldTotal: 7409, extraAtFiling: 2499, sale: s(53312, 2192) }))
      .toEqual({ status: 'ok', cashNeeded: 24069, net: 24552 });
    expect(cashAndNet({ method: 'cash', exerciseCost: 20000, withheldTotal: 8895, extraAtFiling: 3000, sale: s(64000, 5012) }).net).toBe(27093);
    expect(cashAndNet({ method: 'cash', exerciseCost: 20000, withheldTotal: 8895, extraAtFiling: 3000, sale: s(36000, 0) }).net).toBe(4105);
  });

  it('leaves sell-to-cover and net exercise unmodeled', () => {
    expect(cashAndNet({ method: 'netExercise' }).status).toBe('notModeled');
  });
});

describe('stateTaxLine (CLAUDE.md 7.4.6)', () => {
  it('is a flat rate on the spread and any gain, marked not modeled', () => {
    expect(stateTaxLine({ stateRate: 0.05, spread: 30000, gain: 0 })).toEqual({ onSpread: 1500, onGain: 0, total: 1500, notModeled: true });
    expect(stateTaxLine({ stateRate: null, spread: 30000, gain: 0 })).toBeNull();
  });
});

describe('formDueDate (CLAUDE.md 7.2.7)', () => {
  it('matches section 8', () => {
    const w2 = rules2028.furnishW2;
    const b = rules2028.furnish1099B;
    expect(formDueDate('2028-03-02', w2, isFederalHoliday)).toBe('2029-01-31');
    expect(formDueDate('2029-04-10', b, isFederalHoliday)).toBe('2030-02-15');
    expect(formDueDate('2027-12-01', w2, isFederalHoliday)).toBe('2028-01-31');
    expect(formDueDate('2028-03-02', b, isFederalHoliday)).toBe('2029-02-15');
  });
});
