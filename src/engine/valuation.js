// Fair value (CLAUDE.md 7.6.1–7.6.2). Pure.

import { differenceInCalendarDays, parseISO } from 'date-fns';
import { cents, roundHalfUp } from '../lib/money.js';

// 365 matches the wireframe's "average vesting 2.16 years" (365.25 gives 2.15). Open question 27.
const DAYS_PER_YEAR = 365;

/**
 * Standard normal CDF, double precision (Hart 1968, as given by West 2005).
 */
export function normCdf(x) {
  const z = Math.abs(x);
  let c = 0;
  if (z <= 37) {
    const e = Math.exp((-z * z) / 2);
    if (z < 7.07106781186547) {
      let n = 3.52624965998911e-2 * z + 0.700383064443688;
      n = n * z + 6.37396220353165;
      n = n * z + 33.912866078383;
      n = n * z + 112.079291497871;
      n = n * z + 221.213596169931;
      n = n * z + 220.206867912376;
      let d = 8.83883476483184e-2 * z + 1.75566716318264;
      d = d * z + 16.064177579207;
      d = d * z + 86.7807322029461;
      d = d * z + 296.564248779674;
      d = d * z + 637.333633378831;
      d = d * z + 793.826512519948;
      d = d * z + 440.413735824752;
      c = (e * n) / d;
    } else {
      let b = z + 0.65;
      b = z + 4 / b;
      b = z + 3 / b;
      b = z + 2 / b;
      b = z + 1 / b;
      c = e / b / 2.506628274631;
    }
  }
  return x > 0 ? 1 - c : c;
}

/** Black-Scholes value of a call with a continuous dividend yield. */
export function blackScholesCall({ price, strike, years, volatility, riskFreeRate, dividendYield }) {
  const sqrtT = Math.sqrt(years);
  const d1 =
    (Math.log(price / strike) + (riskFreeRate - dividendYield + (volatility * volatility) / 2) * years) /
    (volatility * sqrtT);
  const d2 = d1 - volatility * sqrtT;
  return (
    price * Math.exp(-dividendYield * years) * normCdf(d1) -
    strike * Math.exp(-riskFreeRate * years) * normCdf(d2)
  );
}

/**
 * Simplified expected term = (average time to vest + contractual term) ÷ 2,
 * with time to vest weighted by tranche and counted from the grant date
 * (SEC SAB Topic 14.D.2). Unrounded.
 */
export function simplifiedExpectedTerm(grant, schedule) {
  const grantDay = parseISO(grant.date);
  let weighted = 0;
  for (const t of schedule.tranches) {
    weighted += t.shares * (differenceInCalendarDays(parseISO(t.date), grantDay) / DAYS_PER_YEAR);
  }
  const averageTimeToVest = weighted / grant.options;
  return { averageTimeToVest, years: (averageTimeToVest + grant.termYears) / 2 };
}

/**
 * Fair value per option: Black-Scholes with the expected term rounded to
 * 2 decimals first, then the value rounded to the cent. Total = options ×
 * rounded fair value.
 */
export function grantFairValue(state, schedule) {
  const { grant, settings } = state;
  const a = settings.accounting;
  if (a.model !== 'blackScholes') return { status: 'notModeled', reason: 'lattice' };

  const term =
    a.expectedTerm.method === 'simplified'
      ? simplifiedExpectedTerm(grant, schedule).years
      : a.expectedTerm.years;
  const expectedTermYears = roundHalfUp(term, 2);
  const perOption = cents(
    blackScholesCall({
      price: grant.fmvAtGrant,
      strike: grant.strike,
      years: expectedTermYears,
      volatility: a.volatility,
      riskFreeRate: a.riskFreeRate,
      dividendYield: a.dividendYield,
    }),
  );
  return {
    status: 'ok',
    expectedTermYears,
    perOption,
    total: cents(grant.options * perOption),
    cite: 'ASC 718-10-55; SEC SAB Topic 14.D.2',
  };
}
