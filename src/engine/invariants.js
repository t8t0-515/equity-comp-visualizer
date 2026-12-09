// Pipeline stage 8: invariants (CLAUDE.md section 8). When the engine
// disagrees with itself it says so with a modelError for the lens, rather
// than drawing a wrong number.

import { isBusinessDay } from '../lib/dates.js';
import { dollars } from '../lib/money.js';
import { isFederalHoliday } from '../rules/holidays.js';
import { vestedOn } from './vesting.js';

const modelError = (lens, rule, detail = {}) => ({
  id: 'modelError',
  level: 'modelError',
  items: [lens],
  values: { lens, rule, ...detail },
  cite: 'Engine invariant (CLAUDE.md section 8)',
  fix: null,
});

const sum = (xs) => xs.reduce((s, x) => s + x, 0);

export function checkInvariants(state, r) {
  const errors = [];
  const { outcome, schedule, tax, filings, accounting } = r;
  const options = state.grant.options;

  // Vested on schedule + accelerated + forfeited = options granted.
  if (outcome.vestedOnSchedule + outcome.accelerated + outcome.forfeited !== options) {
    errors.push(modelError('whatIf', 'sharesAddUp'));
  }
  if (schedule.tranches.at(-1).cumulative !== options) errors.push(modelError('timeline', 'scheduleAddsToGrant'));

  // Every displayed total equals the sum of its displayed parts.
  if (tax.status === 'ok') {
    const w = tax.exercise.withheld;
    if (w.total !== w.federal + w.socialSecurity + w.medicare + w.additionalMedicare) errors.push(modelError('tax', 'withheldAddsUp'));
    const f = tax.exercise.employerFica;
    if (f.total !== f.socialSecurity + f.medicare) errors.push(modelError('tax', 'employerFicaAddsUp'));
    if (tax.sale && tax.sale.gainTax.total !== tax.sale.gainTax.incomeTax + tax.sale.gainTax.niit) errors.push(modelError('tax', 'gainTaxAddsUp'));
  }

  if (accounting.status === 'ok') {
    const per = accounting.fairValue.perOption;
    const q = accounting.quarters;
    const cic = outcome.changeInControl;

    // Quarterly expense sums to options × fair value, less reversals.
    let expectedEnd = dollars(options * per);
    if (cic) expectedEnd = cic.acceleration === 'single' ? dollars(options * per) : accounting.bookedBeforeClosing;
    else if (accounting.reversal) expectedEnd = accounting.reversal.vestedValue;
    if (sum(q.map((x) => x.expense)) !== expectedEnd) errors.push(modelError('accounting', 'expenseSumsToTotal'));

    // Cumulative cost recognized ≥ grant-date value of vested options (read at each quarter).
    if (!cic) {
      for (const row of q) {
        const day = row.end;
        const vested = outcome.lastDay && day >= outcome.lastDay ? outcome.kept : vestedOn(schedule, day);
        if (row.balance < dollars(vested * per)) errors.push(modelError('accounting', 'floor', { quarter: row.id }));
      }
    }

    // Deferred tax ends at zero once every option is exercised, forfeited or expired.
    if (accounting.deferredTax && accounting.deferredTax.endBalance !== 0) {
      errors.push(modelError('accounting', 'deferredTaxEndsAtZero', { endBalance: accounting.deferredTax.endBalance }));
    }
  }

  // No due date falls on a weekend or a federal holiday.
  const dues = [
    ...filings.items.filter((i) => i.due).map((i) => ['filings', i.due]),
    ...(tax.status === 'ok' ? [['tax', tax.forms.income.by], ...(tax.forms.form1099B ? [['tax', tax.forms.form1099B.by]] : [])] : []),
  ];
  for (const [lens, due] of dues) {
    if (!isBusinessDay(due, isFederalHoliday)) errors.push(modelError(lens, 'dueOnBusinessDay', { due }));
  }

  return errors;
}
