// Accounting (CLAUDE.md 7.6). Pure.
//
// Day count (7.6.3): cost recognized at the start of day d =
// total × (d − grant date) ÷ (last vest date − grant date). A quarter's
// balance is read at the start of the day after it ends. Balances are rounded
// and quarters post the difference (7.1.4).

import { differenceInCalendarDays, parseISO } from 'date-fns';
import { addCalendarDays } from '../lib/dates.js';
import { cents, dollars } from '../lib/money.js';
import { DAYS_PER_YEAR } from './valuation.js';
import { vestedOn } from './vesting.js';

export const daysBetween = (from, to) => differenceInCalendarDays(parseISO(to), parseISO(from));

const clamp01 = (x) => Math.min(1, Math.max(0, x));

/**
 * The baseline cumulative-cost curve, unrounded, before any what-if.
 * attribution: 'straight' (with the ASC 718-10-35-8 floor) or 'graded'.
 * forfeitureRate: null for forfeitures as they occur; an annual rate for an
 * estimate (7.6.12). Each unvested tranche's cost is scaled by
 * (1 − rate)^(years to vest); from the start of its vest date it is trued up
 * to its full cost. Graded expenses each tranche over its own period;
 * straight-line expenses the award's expected cost, the sum of the tranches,
 * over the whole service period, so each true-up is a catch-up (7.6.13).
 */
export function baselineCurve({ grantDate, schedule, perOption, attribution, forfeitureRate = null }) {
  const lastVest = schedule.tranches.at(-1).date;
  const serviceDays = daysBetween(grantDate, lastVest);
  const total = schedule.tranches.reduce((sum, t) => sum + t.shares, 0) * perOption;

  const tranches = schedule.tranches.map((t) => {
    const days = daysBetween(grantDate, t.date);
    const survival = forfeitureRate == null ? 1 : (1 - forfeitureRate) ** (Math.max(days, 0) / DAYS_PER_YEAR);
    return { cost: t.shares * perOption, date: t.date, days, expected: t.shares * perOption * survival };
  });

  if (attribution === 'graded') {
    return (d) => {
      const elapsed = daysBetween(grantDate, d);
      if (elapsed <= 0) return 0;
      return tranches.reduce((sum, t) => {
        if (t.days <= 0 || d >= t.date) return sum + t.cost; // vested: actual (trued up)
        return sum + t.expected * clamp01(elapsed / t.days);
      }, 0);
    };
  }
  // The award's expected cost on day d: vested tranches at actual, the rest
  // at their estimate (7.6.13). Without an estimate it's the total.
  const expectedOn = (d) =>
    forfeitureRate == null ? total : tranches.reduce((sum, t) => sum + (t.days <= 0 || d >= t.date ? t.cost : t.expected), 0);

  return (d) => {
    const elapsed = daysBetween(grantDate, d);
    if (elapsed <= 0) return 0;
    const award = expectedOn(d);
    const straight = serviceDays <= 0 ? award : award * clamp01(elapsed / serviceDays);
    // Never below the grant-date value of options vested to date (ASC 718-10-35-8).
    return Math.max(straight, vestedOn(schedule, d) * perOption);
  };
}

/**
 * Fiscal quarters covering [from, to]. fiscalYearEnd is 'MM-DD' at a month
 * end (Dec 31, Jun 30 or Sep 30). A quarter is labeled by the fiscal year it
 * ends in: with a Dec 31 year end, Jan–Mar 2026 is 2026Q1.
 */
export function fiscalQuarters(fiscalYearEnd, from, to) {
  const fyeMonth = Number(fiscalYearEnd.slice(0, 2));
  const pad = (n) => String(n).padStart(2, '0');
  const monthEnd = (y, m) => addCalendarDays(m === 12 ? `${y + 1}-01-01` : `${y}-${pad(m + 1)}-01`, -1);
  const isQuarterEnd = (m) => (m - fyeMonth + 12) % 3 === 0;

  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  while (!isQuarterEnd(m)) {
    m += 1;
    if (m > 12) [y, m] = [y + 1, 1];
  }

  const quarters = [];
  while (true) {
    const end = monthEnd(y, m);
    const startMonth = m - 2 > 0 ? m - 2 : m + 10;
    const start = `${m - 2 > 0 ? y : y - 1}-${pad(startMonth)}-01`;
    const monthsAfterFye = (m - fyeMonth + 12) % 12; // 3, 6, 9 or 0
    const quarter = monthsAfterFye === 0 ? 4 : monthsAfterFye / 3;
    const fiscalYear = m > fyeMonth ? y + 1 : y;
    quarters.push({ id: `${fiscalYear}Q${quarter}`, fiscalYear, quarter, start, end });
    if (end >= to) break;
    m += 3;
    if (m > 12) [y, m] = [y + 1, m - 12];
  }
  return quarters;
}

/**
 * Expense and deferred tax by quarter with running-balance rounding.
 * curve(d) gives unrounded cumulative cost at the start of day d.
 * `jumps` are event entries ({ date, amount }) posted separately, so a
 * quarter's accrual = Δbalance − jumps in it.
 */
export function expenseByQuarter({ curve, quarters, corporateRate, jumps = [] }) {
  let prevBalance = 0;
  let prevDta = 0;
  return quarters.map((q) => {
    const balance = dollars(curve(addCalendarDays(q.end, 1)));
    const dtaBalance = dollars(balance * corporateRate);
    const change = balance - prevBalance;
    const jumpTotal = jumps.filter((j) => j.date >= q.start && j.date <= q.end).reduce((s, j) => s + j.amount, 0);
    const row = {
      ...q,
      balance,
      expense: change,
      accrual: change - jumpTotal,
      dtaBalance,
      deferredTax: dtaBalance - prevDta,
    };
    prevBalance = balance;
    prevDta = dtaBalance;
    return row;
  });
}

// The rule behind a termination's reversal, by forfeiture policy. An estimate
// trues unvested tranches up to zero, so the amount is the same (7.6.12); the
// rule is the true-up's: a cumulative catch-up under US GAAP (7.6.13), the
// estimate IFRS 2 requires.
export const REVERSAL_CITES = {
  asOccur: 'ASC 718-10 (forfeitures as they occur)',
  estimate: { usgaap: 'ASC 718-10-35-3 (estimated forfeitures, trued up to actual)', ifrs2: 'IFRS 2.20 (estimated forfeitures, trued up to actual)' },
};

/**
 * Forfeitures as they occur (7.6.7): on termination, reverse cumulative cost
 * recognized − (vested options × fair value). Deferred tax moves to the
 * rounded deferred tax on the remaining cost. Under an estimate the reversal
 * is the same amount (7.6.12), with the true-up's rule as its cite.
 */
export function forfeitureReversal({ curve, terminationDate, keptOptions, perOption, corporateRate, cite = REVERSAL_CITES.asOccur }) {
  const booked = dollars(curve(terminationDate));
  const vestedValue = dollars(keptOptions * perOption);
  const reversal = booked - vestedValue;
  const dtaBefore = dollars(booked * corporateRate);
  const dtaAfter = dollars(vestedValue * corporateRate);
  return {
    date: terminationDate,
    booked,
    vestedValue,
    reversal,
    dtaBefore,
    dtaAfter,
    deferredTaxReversal: dtaBefore - dtaAfter,
    cite,
  };
}

/**
 * Exercise (7.6.9): book expense for the exercised options = shares × fair
 * value. Excess (or shortfall) = (deduction − book expense) × corporate rate,
 * shown as the rounded parts: taxes payable − deferred tax asset.
 * US GAAP: to income tax expense. IFRS (IAS 12): to equity.
 */
export function exerciseAccounting({ shares, perOption, exerciseCost, deduction, corporateRate, standard }) {
  const bookExpense = cents(shares * perOption);
  const taxesPayable = dollars(deduction * corporateRate);
  const dtaReleased = dollars(bookExpense * corporateRate);
  const excess = taxesPayable - dtaReleased;
  const excessTo = standard === 'ifrs2' ? 'equity' : 'incomeTaxExpense';
  return {
    bookExpense,
    excessTaxBenefit: excess,
    kind: excess >= 0 ? 'excess' : 'shortfall',
    excessTo,
    entries: {
      equity: {
        debit: { cash: exerciseCost, apicStockOptions: dollars(bookExpense) },
        credit: { commonStockAndApic: exerciseCost + dollars(bookExpense) },
      },
      tax: {
        debit: { incomeTaxesPayable: taxesPayable },
        credit: { deferredTaxAsset: dtaReleased, [excessTo]: excess },
      },
    },
    cite: standard === 'ifrs2' ? 'IAS 12 (excess to equity)' : 'ASC 718-740 (excess to income tax expense)',
  };
}

/**
 * Vested options that expire (7.6.10): no expense reverses; the remaining
 * deferred tax asset for them is written off to income tax expense.
 */
export function expiryWriteOff({ date, dtaBalance }) {
  return { date, expenseReversal: 0, dtaWriteOff: dtaBalance, cite: 'ASC 718-740 (deferred tax asset write-off)' };
}
