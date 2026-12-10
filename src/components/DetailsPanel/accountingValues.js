// Every raw value an Accounting topic can name (How It Works sheets 9 and
// 24; Participant vs Admin screens 3, 7 and 8). Only the ones a text uses are
// formatted. Some depend on the item: a bar names its own quarter. Pure.

import { simplifiedExpectedTerm } from '../../engine/valuation.js';
import { daysBetween } from '../../engine/accounting.js';
import { dollars } from '../../lib/money.js';
import { t } from '../../lib/text.js';

/** The values for the Accounting topics, or {} when there's no accounting result. */
export function accountingValues(state, results, item) {
  if (results.status !== 'ok' || results.accounting?.status !== 'ok') return {};
  const a = results.accounting;
  const fv = a.fairValue;
  const s = state.settings.accounting;
  const values = {
    fairValue: fv.perOption,
    totalExpense: fv.total,
    options: state.grant.options,
    model: t(`fields.valuationModel.options.${s.model}`),
    fmvGrant: state.grant.fmvAtGrant,
    strike: state.grant.strike,
    volatility: s.volatility,
    riskFreeRate: s.riskFreeRate,
    dividendYield: s.dividendYield,
    expectedTerm: fv.expectedTermYears.toFixed(2),
    avgVesting: simplifiedExpectedTerm(state.grant, results.schedule).averageTimeToVest.toFixed(2),
    termYears: state.grant.termYears,
    corporateRate: state.settings.tax.corporateRate,
    count: results.schedule.tranches.length,
  };

  // A bar: its quarter under each attribution (sheet 9, "Straight-line vs. graded").
  const index = item?.n ? a.quarters.findIndex((q) => `q${q.id}` === item.id) : -1;
  if (index >= 0) {
    const chosen = a.quarters[index].expense;
    const other = a.compare?.[index]?.expense ?? null;
    values.quarter = item.quarter;
    values.quarterSL = a.attribution === 'straight' ? chosen : other;
    values.quarterGraded = a.attribution === 'graded' ? chosen : other;
  }

  if (a.exercise) {
    const ex = a.exercise;
    const book = dollars(ex.bookExpense);
    values.shares = Math.round(ex.bookExpense / fv.perOption);
    values.bookExpense = book;
    values.deduction = results.tax.exercise.spread;
    values.excessAmount = values.deduction - book;
    values.excessTaxBenefit = ex.excessTaxBenefit;
  }

  if (a.reversal) {
    const r = a.reversal;
    Object.assign(values, {
      date: r.date,
      bookedToDate: r.booked,
      keptShares: results.outcome.kept,
      vestedValue: r.vestedValue,
      reversal: r.reversal,
      daysElapsed: daysBetween(state.grant.date, r.date),
      daysTotal: daysBetween(state.grant.date, a.serviceEnds),
    });
  }
  if (a.expiry) values.dtaWriteOff = a.expiry.dtaWriteOff;
  return values;
}
