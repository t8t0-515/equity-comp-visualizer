// Pipeline stage 2: input errors (CLAUDE.md section 4, section 6 limits).
// Ids are keys in content.json → scenarioTab.errors. Checks run against the
// baseline schedule only; anything a what-if causes is a stage-7 conflict
// (open question 18, recommended reading).

import { isIsoDate } from '../lib/dates.js';
import { vestedOn } from './vesting.js';

const CITE = 'Input limits (How It Works sheets 4 to 6)';

// Limits from CLAUDE.md section 6. Each: [path, min, max, integer?]
const RANGES = [
  ['grant.options', 1, 10_000_000, true],
  ['vesting.lengthMonths', 1, 120, true],
  ['vesting.cliffMonths', 0, 24, true],
  ['settings.accounting.forfeitureRate', 0, 0.5, false],
  ['settings.accounting.volatility', 0.05, 1.5, false],
  ['settings.accounting.riskFreeRate', 0, 0.1, false],
  ['settings.accounting.dividendYield', 0, 0.1, false],
  ['settings.tax.corporateRate', 0, 0.4, false],
  ['settings.whatIf.acceleration.windowMonths', 3, 24, true],
];

const POSITIVE = ['grant.strike', 'grant.fmvAtGrant', 'plan.exercise.fmv', 'plan.sale.price'];

const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

const err = (id, field, values = {}, fix = null) => ({ id, level: 'inputError', items: [field], values, cite: CITE, fix });

// Date fields in use, as [path, value]. A null vesting start follows the
// grant date.
function datesInUse(state) {
  const { vesting, plan, events } = state;
  return [
    ['grant.date', state.grant.date],
    ...(vesting.start === null ? [] : [['vesting.start', vesting.start]]),
    ...(plan.exercise.enabled ? [['plan.exercise.date', plan.exercise.date]] : []),
    ...(plan.sale.enabled ? [['plan.sale.date', plan.sale.date]] : []),
    ...events.map((event, i) => [`events.${i}.date`, event.date]),
  ];
}

/** Field limits. These run first: the schedule can't be built until they pass. */
export function validateFields(state) {
  const errors = [];
  const { plan } = state;

  for (const [path, value] of datesInUse(state)) if (!isIsoDate(value)) errors.push(err('notADate', path));

  for (const [path, min, max, integer] of RANGES) {
    const v = get(state, path);
    if (typeof v !== 'number' || Number.isNaN(v)) errors.push(err('outOfRange', path, { min, max }));
    else if (integer && !Number.isInteger(v)) errors.push(err('wholeNumber', path));
    else if (v < min || v > max) errors.push(err('outOfRange', path, { min, max }));
  }
  if (state.vesting.cliffMonths > state.vesting.lengthMonths && state.vesting.schedule === 'cliffThenPeriodic') {
    errors.push(err('outOfRange', 'vesting.cliffMonths', { min: 0, max: state.vesting.lengthMonths }));
  }

  for (const path of POSITIVE) {
    const v = get(state, path);
    if (path.startsWith('plan.exercise') && !plan.exercise.enabled) continue;
    if (path.startsWith('plan.sale') && !plan.sale.enabled) continue;
    if (!(typeof v === 'number' && v > 0)) errors.push(err('mustBePositive', path));
  }
  if (plan.exercise.enabled && (!Number.isInteger(plan.exercise.shares) || plan.exercise.shares < 1)) {
    errors.push(err('wholeNumber', 'plan.exercise.shares'));
  }
  if (plan.sale.enabled && (!Number.isInteger(plan.sale.shares) || plan.sale.shares < 1)) {
    errors.push(err('wholeNumber', 'plan.sale.shares'));
  }
  return errors;
}

/** Dates and share counts against the baseline schedule. */
export function validatePlan(state, { schedule, expiration }) {
  const errors = [];
  const { grant, plan } = state;

  const inLife = (date) => date >= grant.date && date <= expiration;
  const lifeValues = { grantDate: grant.date, expiration };

  const ex = plan.exercise;
  if (ex.enabled) {
    if (!inLife(ex.date)) errors.push(err('outsideGrantLife', 'plan.exercise.date', lifeValues));
    else {
      const vested = vestedOn(schedule, ex.date);
      if (vested === 0) {
        const firstVest = schedule.tranches[0].date;
        errors.push(err('nothingVested', 'plan.exercise.date', { date: ex.date, firstVest }, { label: 'moveToFirstVest', change: { 'plan.exercise.date': firstVest } }));
      } else if (ex.shares > vested) {
        errors.push(err('tooManyExercised', 'plan.exercise.shares', { vested, date: ex.date }, { label: 'useVested', change: { 'plan.exercise.shares': vested } }));
      }
    }
  }

  const sale = plan.sale;
  if (sale.enabled) {
    const held = ex.enabled ? ex.shares : 0;
    if (sale.shares > held) {
      errors.push(err('tooManySold', 'plan.sale.shares', { held, date: sale.date }, held > 0 ? { label: 'useHeld', change: { 'plan.sale.shares': held } } : null));
    }
    if (ex.enabled && sale.date < ex.date) {
      errors.push(err('saleBeforeExercise', 'plan.sale.date', { exerciseDate: ex.date }, { label: 'sellOnExercise', change: { 'plan.sale.date': ex.date } }));
    }
  }

  state.events.forEach((event, i) => {
    if (!inLife(event.date)) errors.push(err('outsideGrantLife', `events.${i}.date`, lifeValues));
  });

  return errors;
}
