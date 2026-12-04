import { describe, expect, it } from 'vitest';
import { defaults } from '../../src/state/defaults.js';
import { vestingSchedule } from '../../src/engine/vesting.js';
import { blackScholesCall, grantFairValue, normCdf, simplifiedExpectedTerm } from '../../src/engine/valuation.js';
import { roundHalfUp } from '../../src/lib/money.js';

describe('normCdf', () => {
  it('matches known values', () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 12);
    expect(normCdf(1.96)).toBeCloseTo(0.9750021048517795, 12);
    expect(normCdf(-1)).toBeCloseTo(0.15865525393145702, 12);
  });
});

describe('roundHalfUp', () => {
  it('rounds a true half up, even with float noise', () => {
    expect(roundHalfUp(3124.5)).toBe(3125);
    expect(roundHalfUp(31245 * (0.32 - 0.22))).toBe(3125);
    expect(roundHalfUp(4.5456932, 2)).toBe(4.55);
    expect(roundHalfUp(-2.5)).toBe(-3);
  });
});

describe('fair value: default example (CLAUDE.md 7.6.1, section 8)', () => {
  const schedule = vestingSchedule(defaults);

  it('uses a simplified expected term of 6.08 years', () => {
    const { averageTimeToVest, years } = simplifiedExpectedTerm(defaults.grant, schedule);
    expect(roundHalfUp(averageTimeToVest, 2)).toBe(2.16); // How It Works sheet 3
    expect(roundHalfUp(years, 2)).toBe(6.08);
  });

  it('values each option at $4.55, $18,200 in total', () => {
    expect(grantFairValue(defaults, schedule)).toMatchObject({
      status: 'ok',
      expectedTermYears: 6.08,
      perOption: 4.55,
      total: 18200,
    });
  });

  it('would give $4.54 with an unrounded term, which is why the term is rounded first', () => {
    const unrounded = blackScholesCall({
      price: 10,
      strike: 10,
      years: simplifiedExpectedTerm(defaults.grant, schedule).years,
      volatility: 0.4,
      riskFreeRate: 0.04,
      dividendYield: 0,
    });
    expect(roundHalfUp(unrounded, 2)).toBe(4.54);
  });

  it('uses a typed expected term when set', () => {
    const state = {
      ...defaults,
      settings: {
        ...defaults.settings,
        accounting: { ...defaults.settings.accounting, expectedTerm: { method: 'typed', years: 6.08 } },
      },
    };
    expect(grantFairValue(state, schedule).perOption).toBe(4.55);
  });
});
