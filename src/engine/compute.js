// The pipeline (CLAUDE.md section 4). State goes in, results come out.
// Pure: no React, DOM, clock or randomness. state.ui is never read.
//
// Results are plain data (no functions), so two runs can be compared.
// status: 'ok' | 'inputError' | 'notModeled'. With inputError, only the
// findings come back: a wrong number does more harm than a missing one.

import { isIsoDate } from '../lib/dates.js';
import { cents, dollars } from '../lib/money.js';
import { isFederalHoliday } from '../rules/holidays.js';
import {
  baselineCurve,
  exerciseAccounting,
  expenseByQuarter,
  expiryWriteOff,
  fiscalQuarters,
  forfeitureReversal,
  REVERSAL_CITES,
} from './accounting.js';
import { checkConflicts } from './conflicts.js';
import {
  blackoutOn,
  blackoutWindows,
  coolingOff,
  filingItems,
  grantTimingCheck,
  makeAffiliateOn,
  makeBlackoutAppliesOn,
  makeInsiderOn,
  proxyRows,
} from './filings.js';
import { matchedTradeRule } from '../rules/filingRules.js';
import { addCalendarMonths } from '../lib/dates.js';
import { checkInvariants } from './invariants.js';
import { sellsAllHeld, separateSale, sharesSold } from './limits.js';
import { applyLocks } from './locks.js';
import { rulesForYear, yearOf } from './reference.js';
import { cashAndNet, exerciseTax, filingEstimate, formDueDate, saleTax, stateTaxLine } from './tax.js';
import { validateFields, validatePlan } from './validation.js';
import { grantFairValue } from './valuation.js';
import { expirationDate, vestedOn, vestingSchedule } from './vesting.js';
import { applyEvents } from './whatIf.js';

const notModeled = (id, items, values = {}, cite = 'Scope of version 1 (CLAUDE.md section 2)') => ({
  id,
  level: 'notModeled',
  items,
  values,
  cite,
  fix: null,
});

// Stage 1 helper: year values for a date, or null before the earliest file.
function rulesForDate(date) {
  const r = rulesForYear(yearOf(date));
  return r.status === 'ok' ? r.values : null;
}

export function compute(state) {
  const findings = [];

  // ── Stage 1: reference values ─────────────────────────────────────────
  const plan = state.plan;
  const datesUsed = [
    ['grant', state.grant.date],
    ...(plan.exercise.enabled ? [['exercise', plan.exercise.date]] : []),
    ...(plan.exercise.enabled && plan.sale.enabled ? [['sale', plan.sale.date]] : []),
    ...state.events.map((e) => [e.id, e.date]),
  ];
  const reference = { projected: [], notLoaded: [] };
  // A date that isn't a real calendar date is an input error in stage 2.
  for (const [item, date] of datesUsed.filter(([, d]) => isIsoDate(d))) {
    const r = rulesForYear(yearOf(date));
    if (r.status !== 'ok') reference.notLoaded.push({ item, date, year: r.year });
    else if (r.projectedFrom) reference.projected.push({ item, date, year: r.year, projectedFrom: r.projectedFrom });
  }
  for (const n of reference.notLoaded) {
    findings.push(notModeled('yearNotLoaded', [n.item], { year: n.year, piece: n.item }, 'CLAUDE.md 7.2.13'));
  }

  // ── Stage 2: validation ───────────────────────────────────────────────
  const fieldErrors = validateFields(state);
  if (fieldErrors.length) return { status: 'inputError', findings: [...fieldErrors, ...findings] };
  const expiration = expirationDate(state.grant);
  const schedule = vestingSchedule(state);
  if (schedule.status !== 'ok') {
    return { status: 'notModeled', findings: [...findings, notModeled(schedule.reason, ['vesting'])] };
  }
  const planErrors = validatePlan(state, { schedule, expiration });
  if (planErrors.length) return { status: 'inputError', findings: [...planErrors, ...findings] };

  // ── Stage 3: locks ────────────────────────────────────────────────────
  const { working, findings: locked } = applyLocks(state);
  findings.push(...locked);
  const { settings } = working;

  // ── Stage 4: baseline ─────────────────────────────────────────────────
  const ex = plan.exercise.enabled ? { ...plan.exercise } : null;
  // Shares sold follow the exercise unless the reader turned that off, and a
  // same-day sale sells on the exercise date at the FMV at exercise (7.11.1).
  // The unrounded value (to the cent) is compared with the Form 144 thresholds;
  // rounding is for display only (CLAUDE.md 7.2.11).
  let sale = null;
  if (ex && plan.sale.enabled) {
    const shares = sharesSold(state);
    const { date, price } = separateSale(state) ? plan.sale : { date: ex.date, price: ex.fmv };
    sale = { ...plan.sale, date, price, shares, value: cents(shares * price) };
  }
  const tx = {
    grant: { date: working.grant.date },
    exercise: ex,
    sale,
    sameDaySale: Boolean(ex && sale && ex.method === 'sameDaySale'),
    conversion: null,
  };
  if (working.holder.country !== 'US') findings.push(notModeled('nonUS', ['holder']));

  // ── Stage 5: what-if events ───────────────────────────────────────────
  const outcome = applyEvents({
    state: working,
    schedule,
    expiration,
    // A year before the earliest file is already flagged in stage 1; the
    // lookback length (3 months) is then read from the latest file.
    rulesFor: (date) => rulesForDate(date) ?? rulesForYear(Infinity).values,
  });
  for (const n of outcome.notModeled) findings.push(notModeled(n.reason, [n.eventId], n));
  // Only a deal that assumes the options is modeled. A cash-out or a
  // cancellation changes every lens, so no lens shows a number: the schedule
  // stays for the spine and the vesting row, and the reason comes first
  // (CLAUDE.md 7.7.7).
  const deal = findings.find((f) => f.id === 'cicTreatment');
  if (deal) return { status: 'notModeled', reference, expiration, schedule, findings: [deal, ...findings.filter((f) => f !== deal)] };
  const cic = outcome.changeInControl;
  if (cic) {
    tx.conversion = { date: cic.closing };
    findings.push(notModeled('replacementAwards', ['changeInControl'], { closing: cic.closing }, 'ASC 805-30-30-9 to 30-13'));
  }

  // ── Stage 6: calculations and triggers ────────────────────────────────
  const tax = computeTax({ working, tx, findings });
  const filings = computeFilings({ working, tx, outcome, expiration, schedule });
  // A trade within 6 months after leaving may still need a Form 4 (7.5.8).
  for (const trade of filings.afterLeaving) {
    findings.push(notModeled('form4AfterLeaving', [trade.item], { date: trade.date }, matchedTradeRule.cite));
  }
  const accounting = computeAccounting({ working, schedule, outcome, tx, tax, findings });

  const results = { status: 'ok', reference, expiration, schedule, outcome, tx, tax, filings, accounting };

  // ── Stage 7: conflict checks ──────────────────────────────────────────
  findings.push(
    ...checkConflicts({
      state: working,
      r: results,
      blackoutOn: (date) => blackoutOn(filings.blackouts, date),
      blackoutAppliesOn: filings.blackoutAppliesOn,
      baselineVestedOn: (date) => vestedOn(schedule, date),
      sellsAllHeld: sellsAllHeld(working),
    }),
  );
  delete filings.blackoutAppliesOn; // results stay plain data

  // ── Stage 8: invariants ───────────────────────────────────────────────
  findings.push(...checkInvariants(working, results));

  return { ...results, findings };
}

// ── Tax ─────────────────────────────────────────────────────────────────
function computeTax({ working, tx, findings }) {
  const { exercise: ex, sale } = tx;
  if (!ex) return { status: 'none' };
  const exYear = rulesForYear(yearOf(ex.date));
  if (exYear.status !== 'ok') return { status: 'notModeled', reasons: ['yearNotLoaded'] };

  const t = working.settings.tax;
  const strike = working.grant.strike;
  const exercise = exerciseTax({ holderType: working.holder.type, shares: ex.shares, fmv: ex.fmv, strike, tax: t, rules: exYear.values });
  const reasons = [...exercise.notModeled];
  if (['sellToCover', 'netExercise'].includes(ex.method)) reasons.push(ex.method);
  if (reasons.length) {
    for (const reason of reasons) findings.push(notModeled(reason, ['exercise']));
    return { status: 'notModeled', reasons };
  }

  const filing = filingEstimate({ spread: exercise.spread, federalWithheld: exercise.withheld.federal, bracket: t.participant.bracket });

  let saleResult = null;
  if (sale) {
    const saleYear = rulesForYear(yearOf(sale.date));
    if (saleYear.status !== 'ok') return { status: 'notModeled', reasons: ['yearNotLoaded'] };
    saleResult = saleTax({
      soldShares: sale.shares,
      salePrice: sale.price,
      fmvAtExercise: ex.fmv,
      strike,
      exerciseDate: ex.date,
      saleDate: sale.date,
      participant: t.participant,
      rules: saleYear.values,
    });
    saleResult.projectedFrom = saleYear.projectedFrom;

    // A short-term gain: what the same sale would owe on the first long-term
    // day (CLAUDE.md section 8, "long-term from Mar 3, 2029 saves $2,380").
    const from = saleResult.longTermFrom;
    const fromYear = rulesForYear(yearOf(from));
    if (!saleResult.longTerm && saleResult.gain > 0 && fromYear.status === 'ok') {
      const waited = saleTax({
        soldShares: sale.shares,
        salePrice: sale.price,
        fmvAtExercise: ex.fmv,
        strike,
        exerciseDate: ex.date,
        saleDate: from,
        participant: t.participant,
        rules: fromYear.values,
      });
      saleResult.longTermAlternative = { saleDate: from, gainTax: waited.gainTax.total, saving: saleResult.gainTax.total - waited.gainTax.total };
    }
  }

  const exerciseCost = dollars(ex.shares * strike);
  const cash = cashAndNet({
    method: ex.method,
    exerciseCost,
    withheldTotal: exercise.withheld.total,
    extraAtFiling: filing.extraAtFiling,
    sale: saleResult,
  });

  const stateLine = stateTaxLine({ stateRate: t.participant.stateRate, spread: exercise.spread, gain: saleResult?.gain ?? 0 });
  if (stateLine) findings.push(notModeled('stateRules', ['exercise'], {}, 'CLAUDE.md 7.4.6'));

  const incomeFormRule = exercise.form === 'W-2' ? exYear.values.furnishW2 : exYear.values.furnish1099NEC;
  const forms = {
    income: { form: exercise.form, taxYear: yearOf(ex.date), by: formDueDate(ex.date, incomeFormRule, isFederalHoliday), amount: exercise.spread },
    form1099B: sale
      ? { taxYear: yearOf(sale.date), by: formDueDate(sale.date, rulesForYear(yearOf(sale.date)).values.furnish1099B, isFederalHoliday) }
      : null,
  };

  return {
    status: 'ok',
    projectedFrom: exYear.projectedFrom,
    exercise,
    exerciseCost,
    costBasis: dollars(ex.shares * ex.fmv),
    filing,
    sale: saleResult,
    cash,
    state: stateLine,
    forms,
  };
}

// ── Filings ─────────────────────────────────────────────────────────────
function computeFilings({ working, tx, outcome, expiration, schedule }) {
  const f = working.settings.filings;
  const fye = working.company.fiscalYearEnd;
  const lastDay = outcome.lastDay;
  const to = tx.sale && tx.sale.date > expiration ? tx.sale.date : expiration;
  const blackouts = f.showWindows
    ? blackoutWindows({ fiscalYearEnd: fye, closeDay: f.windowCloseDay, closedThroughDay: f.windowClosedThroughDay, from: working.grant.date, to })
    : [];

  const insiderOn = makeInsiderOn({ section16: f.section16, lastDay });
  const affiliateOn = makeAffiliateOn({ affiliate: f.affiliate, lastDay, affiliateUntil: outcome.affiliateUntil });
  const items = filingItems({ tx, insiderOn, affiliateOn, rulesFor: rulesForDate });

  const plan10b51 = f.tenb51.enabled && f.tenb51.adoptionDate ? coolingOff({ adoptionDate: f.tenb51.adoptionDate, fiscalYearEnd: fye }) : null;

  // Whether the sale needs a Form 144, and why not when it doesn't: the band
  // explains a missing form (sheet 8). null when Affiliate is off or there's no sale.
  let form144 = null;
  if (f.affiliate && tx.sale) {
    const required = items.some((i) => i.id === 'form144');
    const affiliate = affiliateOn(tx.sale.date);
    form144 = {
      status: required ? 'required' : affiliate ? 'belowThreshold' : 'notAffiliate',
      date: tx.sale.date,
      shares: tx.sale.shares,
      saleValue: tx.sale.value,
      thresholds: rulesForDate(tx.sale.date)?.form144 ?? null,
      affiliateUntil: outcome.affiliateUntil,
    };
  }

  // Proxy rows and the Item 402(x) check, for a named executive officer (7.5.2, 7.5.5, 7.5.6).
  const proxy = f.proxy
    ? {
        rows: proxyRows({ grantDate: working.grant.date, exerciseDate: tx.exercise?.date ?? null, lastVestDate: schedule.tranches.at(-1).date, fiscalYearEnd: fye }),
        grantTiming: grantTimingCheck({ grantDate: working.grant.date, fiscalYearEnd: fye }),
      }
    : null;

  // Trades after officer status ends, within the matched-trade months (7.5.8).
  const afterLeaving =
    f.section16 && lastDay
      ? [tx.sameDaySale ? null : tx.exercise, tx.sale]
          .filter((trade) => trade && trade.date > lastDay && trade.date <= addCalendarMonths(lastDay, matchedTradeRule.months))
          .map((trade) => ({ item: trade === tx.sale ? 'sale' : 'exercise', date: trade.date }))
      : [];

  return {
    status: 'ok',
    items,
    blackouts,
    coolingOff: plan10b51,
    form144,
    proxy,
    afterLeaving,
    officerStatusEnds: f.section16 ? lastDay : null,
    affiliateUntil: f.affiliate && lastDay ? outcome.affiliateUntil : null,
    companyFilesForm4: f.companyFilesForm4,
    blackoutAppliesOn: makeBlackoutAppliesOn({ section16: f.section16, lastDay, windows: blackouts }),
  };
}

// ── Accounting ──────────────────────────────────────────────────────────
function computeAccounting({ working, schedule, outcome, tx, tax, findings }) {
  const a = working.settings.accounting;
  const corporateRate = working.settings.tax.corporateRate;
  const fv = grantFairValue(working, schedule);
  if (fv.status !== 'ok') {
    findings.push(notModeled(fv.reason, ['accounting']));
    return { status: 'notModeled', reasons: [fv.reason] };
  }
  const estimate = a.forfeitures === 'estimate' ? a.forfeitureRate : null;
  const reversalCite = estimate == null ? REVERSAL_CITES.asOccur : REVERSAL_CITES.estimate[a.standard];

  const grantDate = working.grant.date;
  const perOption = fv.perOption;
  // Both attributions use the same forfeiture policy, so the compare outline
  // differs only by attribution (7.6.13).
  const curves = {
    graded: baselineCurve({ grantDate, schedule, perOption, attribution: 'graded', forfeitureRate: estimate }),
    straight: baselineCurve({ grantDate, schedule, perOption, attribution: 'straight', forfeitureRate: estimate }),
  };
  const lastVest = schedule.tranches.at(-1).date;
  const cic = outcome.changeInControl;
  const total = working.grant.options * perOption;

  // Shapes the baseline curve by the what-if outcome.
  let endDate = lastVest;
  let reversal = null;
  const shape = (base) => {
    if (cic) {
      // The target's expense stops at closing (7.6.11). A single trigger
      // accelerates at closing under the original terms.
      const atClose = cic.acceleration === 'single' ? total : base(cic.closing);
      return (d) => (d <= cic.closing ? base(d) : atClose);
    }
    if (outcome.lastDay) {
      const keptValue = outcome.kept * perOption;
      return (d) => (d <= outcome.lastDay ? base(d) : keptValue);
    }
    return base;
  };
  if (cic) endDate = cic.closing < lastVest ? cic.closing : lastVest;
  else if (outcome.lastDay && outcome.lastDay < lastVest) endDate = outcome.lastDay;

  const quarters = fiscalQuarters(working.company.fiscalYearEnd, grantDate, endDate);
  const byAttribution = {};
  for (const name of Object.keys(curves)) {
    const curve = shape(curves[name]);
    const r =
      !cic && outcome.lastDay
        ? forfeitureReversal({ curve: curves[name], terminationDate: outcome.lastDay, keptOptions: outcome.kept, perOption, corporateRate, cite: reversalCite })
        : null;
    const jumps = r ? [{ date: r.date, amount: -r.reversal }] : [];
    byAttribution[name] = { quarters: expenseByQuarter({ curve, quarters, corporateRate, jumps }), reversal: r };
  }
  const chosen = byAttribution[a.attribution];
  reversal = chosen.reversal;

  // Booked before closing, by the chosen attribution.
  const beforeClosing = cic ? dollars(curves[a.attribution](cic.closing)) : null;

  // Exercise entries: only options exercised while they're held.
  const window = outcome.window;
  const exercisedInTime = tx.exercise && (!window || tx.exercise.date <= window.closes) ? tx.exercise.shares : 0;
  let exercise = null;
  if (exercisedInTime && tax.status === 'ok') {
    exercise = exerciseAccounting({
      shares: exercisedInTime,
      perOption,
      exerciseCost: tax.exerciseCost,
      deduction: tax.exercise.spread,
      corporateRate,
      standard: a.standard,
    });
    exercise.date = tx.exercise.date;
  }

  // Vested options that expire unexercised after a termination (7.6.10).
  let expiry = null;
  if (window && !cic) {
    const unexercised = outcome.kept - exercisedInTime;
    if (unexercised > 0) {
      const dtaOnKept = reversal ? reversal.dtaAfter : dollars(dollars(outcome.kept * perOption) * corporateRate);
      const released = exercise ? dollars(exercise.bookExpense * corporateRate) : 0;
      expiry = { ...expiryWriteOff({ date: window.closes, dtaBalance: dtaOnKept - released }), options: unexercised };
    }
  }

  return {
    status: 'ok',
    standard: a.standard,
    attribution: a.attribution,
    fairValue: fv,
    serviceEnds: lastVest,
    quarters: chosen.quarters,
    forfeitures: a.forfeitures,
    forfeitureRate: estimate,
    compare: byAttribution[a.attribution === 'straight' ? 'graded' : 'straight']?.quarters ?? null,
    reversal,
    bookedBeforeClosing: beforeClosing,
    exercise,
    expiry,
    deferredTax: deferredTaxLedger({ reversal, exercise, expiry }),
  };
}

/** Deferred tax asset movements after expense stops, for the zero-balance invariant. */
function deferredTaxLedger({ reversal, exercise, expiry }) {
  if (!reversal) return null;
  const steps = [{ id: 'booked', balance: reversal.dtaBefore }];
  let balance = reversal.dtaAfter;
  steps.push({ id: 'reversal', amount: -reversal.deferredTaxReversal, balance });
  if (exercise) {
    balance -= exercise.entries.tax.credit.deferredTaxAsset;
    steps.push({ id: 'exercise', amount: -exercise.entries.tax.credit.deferredTaxAsset, balance });
  }
  if (expiry) {
    balance -= expiry.dtaWriteOff;
    steps.push({ id: 'expiry', amount: -expiry.dtaWriteOff, balance });
  }
  // After a termination every kept option is exercised in the window or expires.
  return { steps, endBalance: balance };
}
