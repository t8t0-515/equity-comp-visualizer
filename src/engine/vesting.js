// Vesting schedule and grant life (CLAUDE.md 7.3). Pure: state in, results out.

import { addCalendarMonths, addCalendarYears } from '../lib/dates.js';

const PERIOD_MONTHS = { month: 1, quarter: 3, year: 12 };

/** Expiration: the grant date plus the term (CLAUDE.md section 8: Jan 15, 2036). */
export function expirationDate(grant) {
  return addCalendarYears(grant.date, grant.termYears);
}

/**
 * The share of the grant the cliff vests when no percent is typed: the cliff
 * as a share of the length (CLAUDE.md 7.3.2), 12 of 48 months = 25%. Null
 * when either isn't a usable number yet.
 */
export function cliffPercentFromLength(state) {
  const { cliffMonths, lengthMonths } = state.vesting;
  if (!Number.isFinite(cliffMonths) || !Number.isFinite(lengthMonths) || lengthMonths <= 0) return null;
  return cliffMonths / lengthMonths;
}

/** The vesting start: the grant date unless an earlier start is set. */
export function vestingStart(state) {
  return state.vesting.start ?? state.grant.date;
}

// Months after the start on which a vest can fall.
function vestMonths(vesting) {
  const { schedule, lengthMonths, cliffMonths, frequency } = vesting;
  if (schedule === 'allAtOnce') return [lengthMonths];

  const step = PERIOD_MONTHS[frequency];
  const first = schedule === 'cliffThenPeriodic' && cliffMonths > 0 ? cliffMonths : step;
  const months = [];
  for (let m = first; m < lengthMonths; m += step) months.push(m);
  months.push(lengthMonths); // the last vest brings the total to the grant
  return months;
}

/**
 * The vesting schedule. Each vest falls on the start's day of the month
 * (addMonths from the start, clamped at month end) and is in hand from the
 * start of its date. Cumulative floor: vested after month m =
 * floor(options × m ÷ length), so the cliff is floor(options × cliff ÷ length).
 * Months that add no shares produce no vest.
 *
 * Returns { status: 'ok', start, tranches: [{ date, month, shares, cumulative }] },
 * or { status: 'notModeled', reason } for choices whose rule isn't settled yet.
 */
export function vestingSchedule(state) {
  const { grant, vesting } = state;
  if (vesting.cliffPercent !== null) return { status: 'notModeled', reason: 'cliffPercent' };
  if (vesting.rounding !== 'cumulativeFloor') return { status: 'notModeled', reason: 'roundEachSettleLast' };
  if (vesting.schedule === 'cliffThenPeriodic' && vesting.cliffMonths > vesting.lengthMonths) {
    return { status: 'notModeled', reason: 'cliffAfterLength' };
  }

  const start = vestingStart(state);
  const tranches = [];
  let previous = 0;
  for (const month of vestMonths(vesting)) {
    const cumulative = Math.floor((grant.options * month) / vesting.lengthMonths);
    const shares = cumulative - previous;
    if (shares > 0) tranches.push({ date: addCalendarMonths(start, month), month, shares, cumulative });
    previous = cumulative;
  }
  return { status: 'ok', start, tranches };
}

/** Options vested on a date: every vest dated on or before it (CLAUDE.md 7.3.1, 7.3.3). */
export function vestedOn(schedule, isoDate) {
  let vested = 0;
  for (const t of schedule.tranches) if (t.date <= isoDate) vested = t.cumulative;
  return vested;
}
