// Every answer-key figure is checked here against compute(state).
// A scenario is the default state plus its changes (dotted paths, the same
// shape as a fix) and its events. Figures without a resolver stay pending.

import { describe, expect, it } from 'vitest';
import answerKey from './fixtures/answer-key.json';
import { defaults } from '../src/state/defaults.js';
import { applyChanges } from '../src/state/changes.js';
import { compute } from '../src/engine/compute.js';
import { baselineCurve, daysBetween } from '../src/engine/accounting.js';
import { rulesForYear, yearOf } from '../src/engine/reference.js';
import { vestedOn } from '../src/engine/vesting.js';
import { cents } from '../src/lib/money.js';

export const scenarioState = (scenario) => ({ ...applyChanges(defaults, scenario.changes), events: scenario.events });

// Keeps only the keys the answer key lists, so a figure can be checked
// without restating every field the engine returns.
const pick = (obj, expected) => Object.fromEntries(Object.keys(expected).map((k) => [k, obj?.[k]]));

const item = (r, id) => r.filings.items.find((i) => i.id === id);
const finding = (r, id) => r.findings.find((f) => f.id === id);
const quarter = (rows, id) => rows.find((q) => q.id === id);
const gradedRows = (r) => (r.accounting.attribution === 'graded' ? r.accounting.quarters : r.accounting.compare);

// Figure resolvers: (results, expected, state) → value. Shared by every scenario.
const figures = {
  expiration: (r) => r.expiration,
  status: (r) => r.status,
  cliffVest: (r) => pick(r.schedule.tranches[0], { date: 0, shares: 0 }),
  firstVest: (r) => pick(r.schedule.tranches[0], { date: 0, shares: 0 }),
  firstVestDates: (r, e) => r.schedule.tranches.slice(0, e.length).map((t) => t.date),
  vestTranche: (r, e) => pick(r.schedule.tranches.find((t) => t.date === e.date), e),
  lastVestDate: (r) => r.schedule.tranches.at(-1).date,
  monthlyVestSizes: (r) => [...new Set(r.schedule.tranches.slice(1).map((t) => t.shares))].sort((a, b) => a - b),
  vestedOnExerciseDate: (r) => ({ date: r.tx.exercise.date, shares: vestedOn(r.schedule, r.tx.exercise.date) }),

  spread: (r) => r.tax.exercise.spread,
  income: (r) => r.tax.exercise.spread,
  withheld: (r, e) => pick(r.tax.exercise.withheld, e),
  employerFica: (r) => r.tax.exercise.employerFica.total,
  federalAtBracket: (r) => r.tax.filing.federalAtBracket,
  extraAtFiling: (r) => r.tax.filing.extraAtFiling,
  longTermGain: (r) => (r.tax.sale.longTerm ? r.tax.sale.gain : null),
  shortTermLoss: (r) => (!r.tax.sale.longTerm && r.tax.sale.gain < 0 ? -r.tax.sale.gain : null),
  taxProjectedFrom: (r) => r.tax.projectedFrom,
  longTermLoss: (r) => (r.tax.sale.longTerm && r.tax.sale.gain < 0 ? -r.tax.sale.gain : null),
  gainTax: (r) => r.tax.sale.gainTax.total,
  shortTermGainTax: (r) => (r.tax.sale.longTerm ? null : r.tax.sale.gainTax.total),
  longTermFrom: (r) => r.tax.sale.longTermFrom,
  longTermSaving: (r, e, state) => {
    const waited = compute(applyChanges(state, { 'plan.sale.date': r.tax.sale.longTermFrom }));
    return r.tax.sale.gainTax.total - waited.tax.sale.gainTax.total;
  },
  proceeds: (r) => r.tax.sale.proceeds,
  apparentGainOn1099B: (r) => r.tax.sale.apparentGainOn1099B,
  netToParticipant: (r) => r.tax.cash.net,
  cashNeeded: (r) => r.tax.cash.cashNeeded,
  costBasis: (r) => r.tax.costBasis,
  basis1099B: (r) => r.tax.sale.basis1099B,
  w2By: (r) => (r.tax.forms.income.form === 'W-2' ? r.tax.forms.income.by : null),
  w2: (r) => (r.tax.forms.income.form === 'W-2' ? pick(r.tax.forms.income, { taxYear: 0, by: 0 }) : null),
  form1099BBy: (r) => r.tax.forms.form1099B.by,
  nonemployeeComp1099NEC: (r) => (r.tax.forms.income.form === '1099-NEC' ? r.tax.forms.income.amount : null),
  form1099NECBy: (r) => (r.tax.forms.income.form === '1099-NEC' ? r.tax.forms.income.by : null),

  form4Due: (r, e) =>
    pick({ grant: item(r, 'form4Grant')?.due, exercise: item(r, 'form4Exercise')?.due, sale: item(r, 'form4Sale')?.due }, e),
  form4: (r, e) => pick(item(r, 'form4ExerciseAndSale'), e),
  form4GrantItem: (r, e) => pick(item(r, 'form4Grant'), e),
  filingIds: (r) => r.filings.items.map((i) => i.id),
  form4CodeD: (r) => {
    const d = item(r, 'form4Conversion');
    return { code: d.codes.join(''), due: d.due };
  },
  form144: (r, e) =>
    pick(
      {
        required: Boolean(item(r, 'form144')),
        saleValue: r.tx.sale.value,
        thresholdDollars: rulesForYear(yearOf(r.tx.sale.date)).values.form144.dollars,
      },
      e,
    ),
  blackoutConflict: (r) => {
    const f = finding(r, 'saleInBlackout');
    return f && { findingId: f.id, level: f.level, ...pick(f.values, { saleDate: 0, blackoutStart: 0, blackoutEnd: 0 }), fix: f.fix.change };
  },
  findings: (r, e) => Object.fromEntries(Object.keys(e).map((id) => [id, Boolean(finding(r, id))])),
  finding: (r, e) => {
    const f = finding(r, e.findingId);
    return f && { findingId: f.id, level: f.level };
  },
  warning: (r, e) => {
    const f = finding(r, e.findingId);
    return f && { findingId: f.id, level: f.level, count: f.values.count };
  },
  conflict: (r, e) => {
    const f = finding(r, e.findingId);
    return f && { findingId: f.id, level: f.level, count: f.values.count };
  },
  inputError: (r, e) => {
    const f = r.findings.find((x) => x.level === 'inputError' && x.id === e.findingId);
    return f && { findingId: f.id, firstVest: f.values.firstVest, fix: f.fix.change };
  },
  locks: (r) => r.findings.filter((f) => f.level === 'locked').map((f) => f.id),
  coolingOffThrough: (r) => r.filings.coolingOff.through,
  firstSaleDate: (r) => r.filings.coolingOff.firstSaleDate,

  expectedTermYears: (r) => r.accounting.fairValue.expectedTermYears,
  fairValuePerOption: (r) => r.accounting.fairValue.perOption,
  totalExpense: (r) => r.accounting.fairValue.total,
  quarterlyExpense: (r, e) => Object.fromEntries(Object.keys(e).map((id) => [id, quarter(r.accounting.quarters, id)?.expense])),
  quarterCount: (r) => r.accounting.quarters.length,
  quarterlyExpenseSum: (r) => r.accounting.quarters.reduce((s, q) => s + q.expense, 0),
  gradedExpense2027Q2: (r) => quarter(gradedRows(r), '2027Q2').expense,
  deferredTax2027Q4: (r) => quarter(r.accounting.quarters, '2027Q4').deferredTax,
  accountingStatus: (r) => r.accounting.status,
  annualExpense: (r, e) =>
    Object.fromEntries(
      Object.keys(e).map((y) => [y, r.accounting.quarters.filter((q) => q.fiscalYear === Number(y)).reduce((s, q) => s + q.expense, 0)]),
    ),
  deferredTaxEndBalance: (r) => r.accounting.deferredTax.endBalance,
  exerciseEntries: (r) => r.accounting.exercise.entries,
  excessTaxBenefit: (r) => r.accounting.exercise.excessTaxBenefit,
  floorCheck: (r, e) => {
    const perOption = r.accounting.fairValue.perOption;
    const curve = baselineCurve({ grantDate: r.tx.grant.date, schedule: r.schedule, perOption, attribution: 'straight' });
    const total = r.accounting.fairValue.total;
    const days = daysBetween(r.tx.grant.date, e.date);
    const serviceDays = daysBetween(r.tx.grant.date, r.accounting.serviceEnds);
    return { date: e.date, recognized: cents(curve(e.date)), straightLine: cents((total * days) / serviceDays) };
  },

  kept: (r) => r.outcome.kept,
  vested: (r) => r.outcome.vestedOnSchedule,
  accelerated: (r) => r.outcome.accelerated,
  forfeited: (r) => r.outcome.forfeited,
  windowCloses: (r) => r.outcome.window.closes,
  affiliateUntil: (r) => r.outcome.affiliateUntil,
  bookedToDate: (r) => r.accounting.reversal.booked,
  vestedValue: (r) => r.accounting.reversal.vestedValue,
  reversal: (r) => r.accounting.reversal.reversal,
  deferredTaxReversal: (r) => r.accounting.reversal.deferredTaxReversal,
  deferredTaxBalance: (r) => ({ before: r.accounting.reversal.dtaBefore, after: r.accounting.reversal.dtaAfter }),
  dtaWriteOff: (r) => r.accounting.expiry.dtaWriteOff,
  expenseReversalOnExpiry: (r) => r.accounting.expiry.expenseReversal,
  bookedBeforeClosing: (r) => r.accounting.bookedBeforeClosing,
};

describe('answer key fixture', () => {
  it('has unique scenario ids, each with a source and expected values', () => {
    const all = [...answerKey.scenarios, ...answerKey.edgeCases];
    const ids = all.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of all) {
      expect(s.source, s.id).toMatch(/CLAUDE\.md/);
      expect(Object.keys(s.expected).length, s.id).toBeGreaterThan(0);
      expect(Array.isArray(s.events), s.id).toBe(true);
    }
  });

  it('stores dates as YYYY-MM-DD strings', () => {
    const dates = JSON.stringify(answerKey).match(/"\d{4}-\d{2}-\d{2}"/g) ?? [];
    expect(dates.length).toBeGreaterThan(0);
  });
});

const runScenario = (scenario) => {
  describe(`answer key: ${scenario.title}`, () => {
    const state = scenarioState(scenario);
    const results = compute(state);
    const expectedStatus = scenario.expected.status ?? 'ok';

    it(`computes with status ${expectedStatus} and no model errors`, () => {
      expect(results.status).toBe(expectedStatus);
      expect(results.findings.filter((f) => f.level === 'modelError')).toEqual([]);
    });

    for (const [figure, expected] of Object.entries(scenario.expected)) {
      if (figure === 'status') continue;
      const resolve = figures[figure];
      // pending: figures whose rule isn't settled yet; the reason says which question.
      if (resolve && !scenario.pending?.[figure]) it(figure, () => expect(resolve(results, expected, state)).toEqual(expected));
      else it.todo(scenario.pending?.[figure] ? `${figure}: ${scenario.pending[figure]}` : figure);
    }
  });
};

answerKey.scenarios.forEach(runScenario);
answerKey.edgeCases.forEach(runScenario);
