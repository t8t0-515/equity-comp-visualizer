// Tax (CLAUDE.md 7.4). Pure. Every amount is rounded to whole dollars per
// component, and totals are sums of the rounded parts (7.1.3).

import { addCalendarDays, addCalendarYears, onOrNextBusinessDay } from '../lib/dates.js';
import { dollars } from '../lib/money.js';

const EMPLOYEE = 'employee';

/**
 * Income and withholding at exercise. `rules` are the values for the
 * exercise year (reference.js).
 */
export function exerciseTax({ holderType, shares, fmv, strike, tax, rules }) {
  const spread = dollars(shares * (fmv - strike));
  const notModeled = [];

  if (holderType !== EMPLOYEE) {
    // A director or consultant gets a 1099-NEC: no withholding and no FICA (7.4.1).
    return {
      spread,
      form: '1099-NEC',
      withheld: { federal: 0, socialSecurity: 0, medicare: 0, additionalMedicare: 0, total: 0 },
      employerFica: { socialSecurity: 0, medicare: 0, total: 0 },
      federalRate: 0,
      notModeled,
      cite: 'IRC §83(a); IRC §6041',
    };
  }

  if (tax.withholdingMethod !== 'flat') notModeled.push('aggregateWithholding');

  // Thresholds apply to the excess only (7.4.3). A setting that is on means
  // the year's wages had already passed the threshold, so the whole spread is
  // the excess. A spread that itself crosses a threshold is not modeled.
  let federalRate = rules.supplementalFlatRate;
  if (tax.over1M) federalRate = rules.mandatorySupplementalRate;
  else if (spread > rules.mandatorySupplementalThreshold) notModeled.push('crossesOver1M');

  let additionalMedicare = 0;
  if (tax.additionalMedicare) additionalMedicare = dollars(spread * rules.additionalMedicareRate);
  else if (spread > rules.additionalMedicareThreshold) notModeled.push('crossesAdditionalMedicare');

  const federal = dollars(spread * federalRate);
  const socialSecurity = tax.underSSWageBase ? dollars(spread * rules.socialSecurityRate) : 0;
  const medicare = dollars(spread * rules.medicareRate);

  return {
    spread,
    form: 'W-2',
    withheld: {
      federal,
      socialSecurity,
      medicare,
      additionalMedicare,
      total: federal + socialSecurity + medicare + additionalMedicare,
    },
    // Employer FICA matches Social Security and Medicare, with no Additional Medicare match (7.4.4).
    employerFica: { socialSecurity, medicare, total: socialSecurity + medicare },
    federalRate,
    notModeled,
    cite: 'IRC §83(a); Treas. Reg. §31.3402(g)-1; IRC §§3101, 3111',
  };
}

/** Extra federal tax at filing = round(spread × bracket) − rounded federal withheld (7.4.5). */
export function filingEstimate({ spread, federalWithheld, bracket }) {
  const federalAtBracket = dollars(spread * bracket);
  return { federalAtBracket, extraAtFiling: federalAtBracket - federalWithheld };
}

/** Long-term means sold after the one-year anniversary of the exercise (7.2.12). */
export function longTermFrom(exerciseDate, years = 1) {
  return addCalendarDays(addCalendarYears(exerciseDate, years), 1);
}

/** Gain or loss on the sale, and the participant's estimated tax on it (7.4.5, 7.4.7). */
export function saleTax({ soldShares, salePrice, fmvAtExercise, strike, exerciseDate, saleDate, participant, rules }) {
  const proceeds = dollars(soldShares * salePrice);
  const costBasis = dollars(soldShares * fmvAtExercise);
  const basis1099B = dollars(soldShares * strike);
  const gain = proceeds - costBasis;
  const ltFrom = longTermFrom(exerciseDate, rules.longTermHoldingYears);
  const longTerm = saleDate >= ltFrom;

  let incomeTax = 0;
  let niit = 0;
  if (gain > 0) {
    incomeTax = dollars(gain * (longTerm ? participant.ltRate : participant.bracket));
    niit = participant.niit ? dollars(gain * rules.niitRate) : 0;
  }
  return {
    proceeds,
    costBasis,
    basis1099B,
    gain,
    longTerm,
    longTermFrom: ltFrom,
    gainTax: { incomeTax, niit, total: incomeTax + niit },
    capitalLoss: gain < 0 ? -gain : 0,
    apparentGainOn1099B: proceeds - basis1099B,
    cite: longTerm ? 'IRC §1(h); IRC §1222(3); IRC §1411' : 'IRC §1; IRC §1222(1); IRC §1411',
  };
}

/** State tax, when a flat rate is set: its own line, marked not modeled (7.4.6). */
export function stateTaxLine({ stateRate, spread, gain }) {
  if (stateRate === null) return null;
  const onSpread = dollars(spread * stateRate);
  const onGain = gain > 0 ? dollars(gain * stateRate) : 0;
  return { onSpread, onGain, total: onSpread + onGain, notModeled: true };
}

/**
 * Cash needed on exercise day and net to the participant (7.4.8).
 * Sell-to-cover and net exercise are open (docs/open-questions.md, 11).
 */
export function cashAndNet({ method, exerciseCost, withheldTotal, extraAtFiling, sale }) {
  if (method === 'sellToCover' || method === 'netExercise') {
    return { status: 'notModeled', reason: method };
  }
  const cashNeeded = method === 'sameDaySale' ? 0 : exerciseCost + withheldTotal;
  const net = sale ? sale.proceeds - exerciseCost - withheldTotal - extraAtFiling - sale.gainTax.total : null;
  return { status: 'ok', cashNeeded, net };
}

/** A holder tax form due date: month-day of the next year, on or after a business day (7.2.7). */
export function formDueDate(eventDate, { month, day }, isHoliday) {
  const nextYear = Number(eventDate.slice(0, 4)) + 1;
  const date = `${nextYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return onOrNextBusinessDay(date, isHoliday);
}
