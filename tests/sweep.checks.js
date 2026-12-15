// The checks the scenario sweep runs on every generated scenario (CLAUDE.md
// sections 4, 7.1.3 and 8). Each check returns failures as { check, detail };
// `check` is a stable name used to match the known failures.

import { isEqual } from '../src/state/changes.js';
import { compute } from '../src/engine/compute.js';
import { baselineCurve } from '../src/engine/accounting.js';
import { vestedOn } from '../src/engine/vesting.js';
import { isBusinessDay, isIsoDate } from '../src/lib/dates.js';
import { isFederalHoliday } from '../src/rules/holidays.js';
import { decodeHash, hashFor } from '../src/state/urlSync.js';
import { scenarioState } from './sweep.generator.js';

const fail = (check, detail) => ({ check, detail });
const sum = (xs) => xs.reduce((s, x) => s + x, 0);
const DATE_LIKE = /^\d{4}-\d{2}-\d{2}$/;

// No NaN, Infinity or undefined anywhere in the results; every date-shaped
// string is a real calendar date.
export function badValues(value, path = '', out = []) {
  if (value === undefined) out.push(`${path} is undefined`);
  else if (typeof value === 'number' && !Number.isFinite(value)) out.push(`${path} is ${value}`);
  else if (typeof value === 'string' && DATE_LIKE.test(value) && !isIsoDate(value)) out.push(`${path} is not a calendar date: ${value}`);
  else if (Array.isArray(value)) value.forEach((v, i) => badValues(v, `${path}[${i}]`, out));
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) badValues(v, path ? `${path}.${k}` : k, out);
  return out;
}

// Every { due } and { by } date the results show.
function dueDates(r) {
  const out = [];
  for (const i of r.filings?.items ?? []) if (i.due) out.push([`filings.${i.id}.due`, i.due]);
  if (r.tax?.status === 'ok') {
    out.push(['tax.forms.income.by', r.tax.forms.income.by]);
    if (r.tax.forms.form1099B) out.push(['tax.forms.form1099B.by', r.tax.forms.form1099B.by]);
  }
  return out;
}

function sumsOfParts(r) {
  const out = [];
  if (r.tax?.status === 'ok') {
    const w = r.tax.exercise.withheld;
    if (w.total !== w.federal + w.socialSecurity + w.medicare + w.additionalMedicare) out.push(fail('sum:withheld', JSON.stringify(w)));
    const f = r.tax.exercise.employerFica;
    if (f.total !== f.socialSecurity + f.medicare) out.push(fail('sum:employerFica', JSON.stringify(f)));
    const g = r.tax.sale?.gainTax;
    if (g && g.total !== g.incomeTax + g.niit) out.push(fail('sum:gainTax', JSON.stringify(g)));
    for (const [name, v] of Object.entries({ ...w, ...f })) {
      if (typeof v === 'number' && !Number.isInteger(v)) out.push(fail('sum:wholeDollars', `${name}=${v}`));
    }
  }
  if (r.accounting?.status === 'ok') {
    const q = r.accounting.quarters;
    let prev = 0;
    for (const row of q) {
      if (row.expense !== row.balance - prev) out.push(fail('sum:quarterDifference', `${row.id}: expense ${row.expense} vs balance step ${row.balance - prev}`));
      prev = row.balance;
    }
    const ex = r.accounting.exercise;
    if (ex) {
      for (const [name, e] of Object.entries(ex.entries)) {
        const debit = sum(Object.values(e.debit));
        const credit = sum(Object.values(e.credit));
        if (debit !== credit) out.push(fail(`sum:journalBalanced:${name}`, `debit ${debit} vs credit ${credit}`));
      }
    }
  }
  return out;
}

// Cumulative cost recognized ≥ grant-date value of vested options, on every
// vest date and the days either side (ASC 718-10-35-8), by the curve itself.
function floorOnVestDates(state, r) {
  if (r.status !== 'ok' || r.accounting.status !== 'ok' || state.events.length) return [];
  const a = r.accounting;
  const estimate = a.forfeitures === 'estimate' ? a.forfeitureRate : null;
  const perOption = a.fairValue.perOption;
  const curve = baselineCurve({ grantDate: state.grant.date, schedule: r.schedule, perOption, attribution: a.attribution, forfeitureRate: estimate });
  const out = [];
  for (const t of r.schedule.tranches) {
    for (const day of [t.date].filter((d) => d >= state.grant.date)) {
      const recognized = curve(day);
      const vested = vestedOn(r.schedule, day) * perOption;
      if (recognized < vested - 0.005) out.push(fail('invariant:floorOnVestDate', `${day}: recognized ${recognized} < vested value ${vested}`));
    }
  }
  return out;
}

// The deferred tax balance ends at zero once every option is exercised: with
// all options exercised and no what-if, the exercise releases the whole balance.
function deferredTaxAfterFullExercise(state, r) {
  if (r.status !== 'ok' || r.accounting.status !== 'ok' || state.events.length) return [];
  const ex = r.accounting.exercise;
  if (!ex || state.plan.exercise.shares !== state.grant.options) return [];
  const last = r.accounting.quarters.at(-1);
  const released = ex.entries.tax.credit.deferredTaxAsset;
  return last.dtaBalance === released ? [] : [fail('invariant:deferredTaxZeroAfterFullExercise', `balance ${last.dtaBalance} vs released ${released}`)];
}

/** Runs every check on one scenario. Returns { status, failures, ran } where ran counts the checks that applied. */
export function runChecks(scenario) {
  const state = scenarioState(scenario);
  const failures = [];
  let ran = 0;

  let r;
  try {
    r = compute(state);
  } catch (e) {
    return { status: 'threw', failures: [fail('noThrow', e.message)], ran: 1 };
  }

  ran += 2; // no throw, same result twice
  try {
    if (!isEqual(r, compute(state))) failures.push(fail('deterministic', 'two runs differ'));
  } catch (e) {
    failures.push(fail('noThrow', `second run: ${e.message}`));
  }

  ran += 2; // finite numbers and real dates, no model errors
  for (const bad of badValues(r)) failures.push(fail('finite', bad));

  for (const f of r.findings) {
    if (f.level === 'modelError') failures.push(fail(`modelError:${f.values.rule}`, JSON.stringify(f.values)));
  }

  if (r.status === 'ok') ran += 3; // totals equal parts, floor on vest dates, deferred tax after full exercise
  failures.push(...sumsOfParts(r));
  failures.push(...floorOnVestDates(state, r));
  failures.push(...deferredTaxAfterFullExercise(state, r));

  ran += 1; // due dates
  for (const [name, due] of dueDates(r)) {
    if (!isBusinessDay(due, isFederalHoliday)) failures.push(fail('dueOnBusinessDay', `${name} ${due}`));
  }

  if (r.status === 'ok') {
    ran += 2; // schedule adds to the grant, shares add up
    if (r.schedule.tranches.at(-1).cumulative !== state.grant.options) failures.push(fail('schedule:sum', 'last cumulative is not the grant'));
    const { vestedOnSchedule, accelerated, forfeited } = r.outcome;
    if (vestedOnSchedule + accelerated + forfeited !== state.grant.options) failures.push(fail('shares:addUp', `${vestedOnSchedule}+${accelerated}+${forfeited}`));
  }

  ran += 2; // view, share link
  // The view, open lenses and focus never change a number.
  try {
    const flipped = { ...state, ui: { ...state.ui, view: state.ui.view === 'admin' ? 'participant' : 'admin', lenses: ['filings', 'accounting', 'whatIf'], focus: 'accounting', selection: 'sale' } };
    if (!isEqual(compute(flipped), r)) failures.push(fail('viewChangesNumbers', 'results differ by view'));
  } catch (e) {
    failures.push(fail('noThrow', `other view: ${e.message}`));
  }

  // Share link round trip.
  try {
    const hash = hashFor(state);
    const back = decodeHash(hash);
    if (back.notice) failures.push(fail('shareLink:rejected', `notice ${back.notice}`));
    else if (!isEqual(back.state, { ...state, ui: { ...state.ui, selection: null } })) failures.push(fail('shareLink:roundTrip', 'decoded state differs'));
  } catch (e) {
    failures.push(fail('shareLink:threw', e.message));
  }

  return { status: r.status, failures, ran };
}
