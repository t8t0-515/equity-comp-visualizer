// Deterministic scenario generator for tests/sweep.test.js.
// No Math.random and no clock: a small seeded generator (mulberry32) picks
// from fixed lists, so the same seed always gives the same scenarios.
// A scenario is { id, changes, events }: dotted-path changes applied to
// defaults, as tests/fixtures/answer-key.json does.

import { isIsoDate, addCalendarDays, addCalendarMonths, addCalendarYears } from '../src/lib/dates.js';
import { defaults } from '../src/state/defaults.js';
import { applyChanges } from '../src/state/changes.js';
import { vestingSchedule } from '../src/engine/vesting.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const scenarioState = (s) => ({ ...applyChanges(defaults, s.changes), events: s.events });

// Grant dates: month ends, Feb 28/29, and days next to weekends and federal
// holidays (MLK, Presidents, Memorial, Juneteenth, Jul 4 observed, Labor,
// Thanksgiving, Christmas, New Year), plus years past the latest rule file
// and one before the earliest.
export const GRANT_DATES = [
  '2026-01-31', '2026-02-28', '2028-02-29', '2026-01-30', '2026-05-31', '2026-12-31',
  '2027-01-01', '2026-07-03', '2026-01-16', '2026-01-19', '2026-11-26', '2026-12-24',
  '2028-12-29', '2026-06-18', '2026-09-04', '2026-02-13', '2026-05-22', '2027-03-31',
  '2027-12-24', '2030-06-14', '2032-02-29', '2025-06-30', '2026-01-15', '2026-04-30',
  '2026-10-31', '2026-08-31',
];

export const OPTION_COUNTS = [
  1, 2, 3, 7, 11, 100, 999, 1000, 3999, 4000, 4001, 10_000, 33_333, 99_999, 1_000_000, 7_654_321,
  9_999_999, 10_000_000,
];

const SCHEDULES = ['cliffThenPeriodic', 'periodic', 'allAtOnce'];
const FREQUENCIES = ['month', 'quarter', 'year'];
const LENGTHS = [1, 3, 6, 11, 12, 24, 36, 47, 48, 60, 84, 119, 120];
const CLIFFS = [0, 1, 3, 6, 12, 18, 24];
const TERMS = [5, 7, 10];
const METHODS = ['cash', 'sellToCover', 'sameDaySale', 'netExercise'];
const HOLDERS = ['employee', 'director', 'consultant'];
const FYE = ['12-31', '06-30', '09-30']; // the registry's options
const PRICES = [0.01, 1, 10, 25, 32, 18, 9, 10.5, 333.33, 1000];
const REASONS = ['withoutCause', 'voluntary', 'forCause', 'death', 'disability'];

// Calendar spots that matter for sales and exercises, as month-day, tried in
// the years around the exercise: blackout edges (default close day 15 and
// closed-through day 25), Feb 28/29 and year ends.
const SPOTS = ['03-14', '03-15', '04-25', '04-26', '06-15', '06-25', '06-26', '09-15', '09-26', '12-15', '12-26', '12-31', '01-01', '02-28', '02-29', '03-01', '03-02'];

// A month-day in a year; Feb 29 in a common year is a real input error, so
// the generator uses Feb 28 there and keeps Feb 29 for leap years.
const spotIn = (year, spot) => (isIsoDate(`${year}-${spot}`) ? `${year}-${spot}` : `${year}-02-28`);

const pick = (rng, list) => list[Math.floor(rng() * list.length)];
const chance = (rng, p) => rng() < p;

function aroundDate(rng, base) {
  const offsets = [-3, -2, -1, 0, 0, 1, 2, 3, 30, 89, 90, 91];
  return addCalendarDays(base, pick(rng, offsets));
}

// A date near the one-year mark of `from`, or on a blackout edge or Feb 29.
function saleDateFor(rng, exerciseDate) {
  const kind = Math.floor(rng() * 5);
  if (kind === 0) return addCalendarDays(exerciseDate, pick(rng, [0, 1, 2, 30]));
  if (kind === 1) return addCalendarDays(addCalendarYears(exerciseDate, 1), pick(rng, [-2, -1, 0, 1, 2]));
  if (kind === 2) {
    const year = Number(exerciseDate.slice(0, 4)) + pick(rng, [0, 1, 2]);
    const date = spotIn(year, pick(rng, SPOTS));
    return date < exerciseDate ? exerciseDate : date;
  }
  if (kind === 3) return addCalendarMonths(exerciseDate, pick(rng, [1, 6, 7, 12, 13, 24]));
  return addCalendarDays(exerciseDate, pick(rng, [180, 364, 365, 366, 400]));
}

function buildOne(rng, index) {
  const changes = {};
  const events = [];

  changes['grant.date'] = pick(rng, GRANT_DATES);
  changes['grant.options'] = pick(rng, OPTION_COUNTS);
  changes['grant.strike'] = pick(rng, [0.01, 1, 5, 10, 10.01, 15.5]);
  changes['grant.fmvAtGrant'] = chance(rng, 0.8) ? changes['grant.strike'] : pick(rng, [1, 10, 12, 8]);
  changes['grant.termYears'] = pick(rng, TERMS);

  changes['vesting.schedule'] = pick(rng, SCHEDULES);
  changes['vesting.frequency'] = pick(rng, FREQUENCIES);
  changes['vesting.lengthMonths'] = pick(rng, LENGTHS);
  changes['vesting.cliffMonths'] = pick(rng, CLIFFS);
  // A cliff longer than the schedule is an input error; keep most of them valid.
  if (changes['vesting.cliffMonths'] > changes['vesting.lengthMonths'] && chance(rng, 0.85)) changes['vesting.cliffMonths'] = changes['vesting.lengthMonths'];
  if (chance(rng, 0.1)) changes['vesting.start'] = addCalendarMonths(changes['grant.date'], -pick(rng, [1, 6, 12]));

  const draft = scenarioState({ changes, events: [] });
  const schedule = vestingSchedule(draft);
  const vestDates = schedule.status === 'ok' ? schedule.tranches.map((t) => t.date) : [];

  // Exercise around a vest date, or on a calendar spot (one is Feb 29).
  const exerciseOn = chance(rng, 0.9);
  changes['plan.exercise.enabled'] = exerciseOn;
  let exerciseDate = changes['grant.date'];
  if (vestDates.length && chance(rng, 0.75)) exerciseDate = aroundDate(rng, pick(rng, vestDates));
  else exerciseDate = spotIn(Number(changes['grant.date'].slice(0, 4)) + pick(rng, [1, 2, 3, 4]), pick(rng, SPOTS));
  // Most exercises fall after the first vest; a few before it stay as input errors.
  if (vestDates.length && exerciseDate < vestDates[0] && chance(rng, 0.8)) exerciseDate = vestDates[0];
  changes['plan.exercise.date'] = exerciseDate;
  const vestedNow = schedule.status === 'ok' ? schedule.tranches.filter((t) => t.date <= exerciseDate).at(-1)?.cumulative ?? 0 : 0;
  const shareKind = Math.floor(rng() * 4);
  changes['plan.exercise.shares'] =
    vestedNow < 1 ? 1 : shareKind === 0 ? vestedNow : shareKind === 1 ? Math.max(1, Math.floor(vestedNow / 2)) : shareKind === 2 ? 1 : Math.max(1, vestedNow - 1);
  changes['plan.exercise.fmv'] = pick(rng, PRICES);
  changes['plan.exercise.method'] = pick(rng, METHODS);

  changes['plan.sale.enabled'] = chance(rng, 0.85);
  changes['plan.sale.date'] = saleDateFor(rng, exerciseDate);
  changes['plan.sale.price'] = pick(rng, PRICES);
  changes['plan.sale.allExercised'] = chance(rng, 0.75);
  changes['plan.sale.shares'] = Math.max(1, Math.floor(changes['plan.exercise.shares'] / pick(rng, [1, 2, 3])));

  changes['holder.type'] = pick(rng, HOLDERS);
  changes['company.fiscalYearEnd'] = pick(rng, FYE);

  changes['settings.tax.withholdingMethod'] = 'flat';
  changes['settings.tax.over1M'] = chance(rng, 0.15);
  changes['settings.tax.underSSWageBase'] = chance(rng, 0.8);
  changes['settings.tax.additionalMedicare'] = chance(rng, 0.2);
  changes['settings.tax.corporateRate'] = pick(rng, [0, 0.21, 0.25, 0.4]);
  changes['settings.tax.participant.bracket'] = pick(rng, [0.1, 0.22, 0.32, 0.37]);
  changes['settings.tax.participant.ltRate'] = pick(rng, [0, 0.15, 0.2]);
  changes['settings.tax.participant.niit'] = chance(rng, 0.5);
  changes['settings.tax.participant.stateRate'] = chance(rng, 0.2) ? pick(rng, [0.05, 0.15]) : null;

  changes['settings.filings.section16'] = chance(rng, 0.8);
  changes['settings.filings.affiliate'] = chance(rng, 0.8);
  changes['settings.filings.showWindows'] = chance(rng, 0.85);
  changes['settings.filings.windowCloseDay'] = pick(rng, [1, 15, 28, 30, 31]);
  changes['settings.filings.windowClosedThroughDay'] = pick(rng, [1, 25, 28, 31]);
  changes['settings.filings.preClearance'] = chance(rng, 0.8);
  changes['settings.filings.proxy'] = chance(rng, 0.7);
  if (chance(rng, 0.2)) {
    changes['settings.filings.tenb51'] = { enabled: true, adoptionDate: addCalendarDays(exerciseDate, pick(rng, [-400, -120, -91, -30, 0, 30])) };
  }

  const ifrs = chance(rng, 0.3);
  changes['settings.accounting.standard'] = ifrs ? 'ifrs2' : 'usgaap';
  changes['settings.accounting.attribution'] = pick(rng, ['straight', 'graded']);
  changes['settings.accounting.forfeitures'] = pick(rng, ['asOccur', 'estimate']);
  changes['settings.accounting.forfeitureRate'] = pick(rng, [0, 0.05, 0.5]);
  changes['settings.accounting.volatility'] = pick(rng, [0.05, 0.4, 1.5]);
  changes['settings.accounting.riskFreeRate'] = pick(rng, [0, 0.04, 0.1]);
  changes['settings.accounting.dividendYield'] = pick(rng, [0, 0.02, 0.1]);
  changes['settings.accounting.expectedTerm'] = { method: 'simplified', years: null };

  changes['ui.view'] = pick(rng, ['participant', 'admin']);

  // What-if events (the engine on main builds termination and change in control).
  const eventCount = chance(rng, 0.45) ? (chance(rng, 0.25) ? 2 : 1) : 0;
  const expiration = addCalendarYears(changes['grant.date'], changes['grant.termYears']);
  for (let i = 0; i < eventCount; i += 1) {
    const anchor = vestDates.length && chance(rng, 0.6) ? pick(rng, vestDates) : addCalendarMonths(changes['grant.date'], pick(rng, [1, 5, 13, 20, 30]));
    let date = chance(rng, 0.5) ? anchor : aroundDate(rng, anchor);
    if (date <= changes['grant.date'] || date >= expiration) date = addCalendarMonths(changes['grant.date'], 12);
    if (i === 1 && chance(rng, 0.4) && events[0]) date = events[0].date; // same-day pair
    if (chance(rng, 0.5)) events.push({ id: `e${i + 1}`, type: 'termination', date, reason: pick(rng, REASONS) });
    else events.push({ id: `e${i + 1}`, type: 'changeInControl', date, treatment: pick(rng, ['assumed', 'assumed', 'cashOut', 'cancel']), dealPrice: pick(rng, [5, 30, 100]) });
  }
  if (events.length && chance(rng, 0.3)) {
    changes['settings.whatIf.acceleration'] = { type: pick(rng, ['single', 'double']), windowMonths: pick(rng, [3, 12, 24]) };
  }
  if (events.length && chance(rng, 0.3)) {
    changes['settings.whatIf.windows'] = { voluntaryOrWithoutCause: pick(rng, [{ days: 1 }, { days: 90 }, { months: 12 }, { months: 120 }]), deathOrDisability: { months: 12 }, forCause: null };
  }

  return { id: `s${index}`, changes, events };
}

/** `count` generated scenarios, the same every run. */
export function generateScenarios(count, seed = 20261215) {
  const rng = mulberry32(seed);
  return Array.from({ length: count }, (_, i) => buildOne(rng, i));
}

// A fixed grid on top: every vesting schedule × frequency × a few lengths and
// cliffs, with the default plan, so no combination depends on the seed.
export function gridScenarios() {
  const out = [];
  let n = 0;
  for (const schedule of SCHEDULES) {
    for (const frequency of FREQUENCIES) {
      for (const lengthMonths of [1, 12, 47, 48, 120]) {
        for (const cliffMonths of [0, 1, 12, 24]) {
          for (const date of ['2026-01-31', '2028-02-29', '2026-01-15']) {
            out.push({
              id: `g${n++}`,
              changes: {
                'grant.date': date,
                'vesting.schedule': schedule,
                'vesting.frequency': frequency,
                'vesting.lengthMonths': lengthMonths,
                'vesting.cliffMonths': cliffMonths,
                'plan.exercise.enabled': false,
              },
              events: [],
            });
          }
        }
      }
    }
  }
  return out;
}
