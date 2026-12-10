// Pipeline stage 2: input errors (CLAUDE.md section 4, section 6 limits).
// Ids are keys in content.json → scenarioTab.errors. Checks run against the
// baseline schedule only; anything a what-if causes is a stage-7 conflict
// (open question 18, recommended reading).

import { isIsoDate } from '../lib/dates.js';
import { heldOnSaleDate, sellsAllHeld, separateSale } from './limits.js';
import { vestedOn } from './vesting.js';

const CITE = 'Input limits (How It Works sheets 4 to 6)';

// Limits by state path, from CLAUDE.md section 6. The field registry reads
// them from here, so each limit is written once. min and max are inclusive and
// above is exclusive. A max that is a name is a helper in limits.js; that
// limit depends on the schedule and is checked in validatePlan. A nullable
// limit lets the field be empty: null means the setting isn't used.
export const FIELD_LIMITS = {
  'grant.options': { min: 1, max: 10_000_000, integer: true },
  'grant.strike': { above: 0 },
  'grant.fmvAtGrant': { above: 0 },
  'vesting.lengthMonths': { min: 1, max: 120, integer: true },
  'vesting.cliffMonths': { min: 0, max: 24, integer: true },
  'plan.exercise.shares': { min: 1, max: 'vestedOnExerciseDate', integer: true },
  'plan.exercise.fmv': { above: 0 },
  'plan.sale.shares': { min: 1, max: 'heldOnSaleDate', integer: true },
  'plan.sale.price': { above: 0 },
  'settings.accounting.forfeitureRate': { min: 0, max: 0.5 },
  'settings.accounting.volatility': { min: 0.05, max: 1.5 },
  'settings.accounting.riskFreeRate': { min: 0, max: 0.1 },
  'settings.accounting.dividendYield': { min: 0, max: 0.1 },
  'settings.tax.corporateRate': { min: 0, max: 0.4 },
  'settings.tax.participant.stateRate': { min: 0, max: 0.15, nullable: true },
  // Days of the month: a calendar bound, clamped to short months (7.2.8).
  'settings.filings.windowCloseDay': { min: 1, max: 31, integer: true },
  'settings.filings.windowClosedThroughDay': { min: 1, max: 31, integer: true },
  'settings.whatIf.acceleration.windowMonths': { min: 3, max: 24, integer: true },
};

const RANGES = Object.entries(FIELD_LIMITS).filter(([, l]) => typeof l.max === 'number');
const WINDOW_PATHS = [
  ['settings.whatIf.windows.voluntaryOrWithoutCause', false],
  ['settings.whatIf.windows.deathOrDisability', false],
  ['settings.whatIf.windows.forCause', true],
];

const POSITIVE = Object.keys(FIELD_LIMITS).filter((path) => 'above' in FIELD_LIMITS[path]);

const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

const err = (id, field, values = {}, fix = null) => ({ id, level: 'inputError', items: [field], values, cite: CITE, fix });

// A sale needs an exercise: with no exercise planned, the sale's settings are
// kept but not used (stages 1 and 4 read them the same way).
const selling = (plan) => plan.exercise.enabled && plan.sale.enabled;

// The reader's own number of shares sold is used only while the sale isn't
// every share held (CLAUDE.md 7.11.1); otherwise it's kept but not checked.
const ownSaleShares = (state) => selling(state.plan) && !sellsAllHeld(state);

// Date fields in use, as [path, value]. A null vesting start follows the
// grant date. The sale's own date (and price) are used only when it's a
// separate transaction: a same-day sale uses the exercise date and FMV.
function datesInUse(state) {
  const { vesting, plan, events } = state;
  return [
    ['grant.date', state.grant.date],
    ...(vesting.start === null ? [] : [['vesting.start', vesting.start]]),
    ...(plan.exercise.enabled ? [['plan.exercise.date', plan.exercise.date]] : []),
    ...(separateSale(state) ? [['plan.sale.date', plan.sale.date]] : []),
    ...events.map((event, i) => [`events.${i}.date`, event.date]),
    // An unset adoption date means no plan dates yet; a typed one must be a date.
    ...(state.settings.filings.tenb51.enabled && state.settings.filings.tenb51.adoptionDate !== null
      ? [['settings.filings.tenb51.adoptionDate', state.settings.filings.tenb51.adoptionDate]]
      : []),
  ];
}

/** Field limits. These run first: the schedule can't be built until they pass. */
export function validateFields(state) {
  const errors = [];
  const { plan } = state;

  for (const [path, value] of datesInUse(state)) if (!isIsoDate(value)) errors.push(err('notADate', path));

  for (const [path, { min, max, integer, nullable }] of RANGES) {
    const v = get(state, path);
    if (nullable && v === null) continue;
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
    if (path.startsWith('plan.sale') && !separateSale(state)) continue;
    if (!(typeof v === 'number' && v > FIELD_LIMITS[path].above)) errors.push(err('mustBePositive', path));
  }
  // Exercise windows: a whole number of days or months, 1 or more; for cause
  // may be empty, for none. A window never runs past the original expiration
  // (7.7.3), so there's no upper limit (CLAUDE.md section 6).
  for (const [path, nullable] of WINDOW_PATHS) {
    const v = get(state, path);
    if (nullable && v === null) continue;
    const n = v && typeof v === 'object' ? (v.days ?? v.months) : undefined;
    if (!(Number.isInteger(n) && n >= 1)) errors.push(err('windowLength', path));
  }
  state.events.forEach((event, i) => {
    if (event.type === 'changeInControl' && event.dealPrice != null && !(typeof event.dealPrice === 'number' && event.dealPrice > 0)) {
      errors.push(err('mustBePositive', `events.${i}.dealPrice`));
    }
  });

  const exerciseMin = FIELD_LIMITS['plan.exercise.shares'].min;
  if (plan.exercise.enabled && (!Number.isInteger(plan.exercise.shares) || plan.exercise.shares < exerciseMin)) {
    errors.push(err('wholeNumber', 'plan.exercise.shares'));
  }
  const saleMin = FIELD_LIMITS['plan.sale.shares'].min;
  if (ownSaleShares(state) && (!Number.isInteger(plan.sale.shares) || plan.sale.shares < saleMin)) {
    errors.push(err('wholeNumber', 'plan.sale.shares'));
  }
  return errors;
}

// A change in control on or before the exercise can accelerate vesting, so
// the baseline schedule no longer limits the exercise: stage 7 checks it
// against what the events leave exercisable (CLAUDE.md 7.11.7).
const accelerationPossible = (state, date) => state.events.some((e) => e.type === 'changeInControl' && e.date <= date);

/** Dates and share counts against the baseline schedule. */
export function validatePlan(state, { schedule, expiration }) {
  const errors = [];
  const { grant, plan } = state;

  const inLife = (date) => date >= grant.date && date <= expiration;
  const lifeValues = { grantDate: grant.date, expiration };

  const ex = plan.exercise;
  if (ex.enabled) {
    if (!inLife(ex.date)) errors.push(err('outsideGrantLife', 'plan.exercise.date', lifeValues));
    else if (!accelerationPossible(state, ex.date)) {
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
  if (selling(plan)) {
    const held = heldOnSaleDate(state);
    if (ownSaleShares(state) && sale.shares > held) {
      errors.push(err('tooManySold', 'plan.sale.shares', { held, date: sale.date }, held > 0 ? { label: 'useHeld', change: { 'plan.sale.shares': held } } : null));
    }
    if (separateSale(state) && sale.date < ex.date) {
      errors.push(err('saleBeforeExercise', 'plan.sale.date', { exerciseDate: ex.date }, { label: 'sellOnExercise', change: { 'plan.sale.date': ex.date } }));
    }
  }

  state.events.forEach((event, i) => {
    if (!inLife(event.date)) errors.push(err('outsideGrantLife', `events.${i}.date`, lifeValues));
  });

  return errors;
}
