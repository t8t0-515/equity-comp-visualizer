// What the timeline draws (How It Works sheet 22): one date axis, the events
// row (the spine) and the vesting row. Each open lens adds a band under them;
// the bands arrive with their lenses (milestones 3 to 6).
//
// Pure: the scenario and its results in, plain marks out. Positions are dates;
// the component turns them into pixels with d3-scale.

import { scaleUtc } from 'd3-scale';
import { addCalendarDays, addCalendarMonths } from '../../lib/dates.js';
import { forView, hasKey } from '../../lib/text.js';
import { date as formatDate, percent } from '../../lib/format.js';
import { sharesSold } from '../../engine/limits.js';
import { vestingStart } from '../../engine/vesting.js';
import { sortEvents } from '../../engine/whatIf.js';
import { FINDING_LENS } from '../ConflictBanner/banner.js';

// The axis runs past the last dated item by this much, so its label has room.
const TAIL_MONTHS = 6;

const monthStart = (iso) => `${iso.slice(0, 7)}-01`;
const maxDate = (dates) => dates.filter(Boolean).reduce((a, b) => (b > a ? b : a));
const minDate = (dates) => dates.filter(Boolean).reduce((a, b) => (b < a ? b : a));

/** A calendar date as a UTC instant, so no time zone can shift its day. */
export function toUtc(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Dates to pixels across a track of the given width. */
export function makeScale([start, end], width) {
  return scaleUtc().domain([toUtc(start), toUtc(end)]).range([0, width]);
}

const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
const PERIOD_MONTHS = { month: 1, quarter: 3, year: 12 };

// The vesting row in words, for screen readers: "25% at the cliff, then 1/48
// a month", "1/48 a month, with no cliff" or "All at once on Jan 15, 2030".
// A cliff of 0 months reads as periodic.
function vestingSummary(state, tranches, view) {
  const v = state.vesting;
  const { t, tf } = forView(view);
  if (v.schedule === 'allAtOnce') return tf('timeline.vesting.summaryAllAtOnce', { date: tranches.at(-1).date });
  const step = PERIOD_MONTHS[v.frequency];
  const divisor = gcd(step, v.lengthMonths);
  const rhythm = {
    fraction: `${step / divisor}/${v.lengthMonths / divisor}`,
    unit: t(`fields.vestingFrequency.unit.${v.frequency}`),
  };
  if (v.schedule === 'periodic' || v.cliffMonths === 0) return t('timeline.vesting.summaryPeriodic', rhythm);
  return t('timeline.vesting.summary', { cliffPct: percent(v.cliffMonths / v.lengthMonths), ...rhythm });
}

function events(state, results, view) {
  const { t, tf } = forView(view);
  const ex = state.plan.exercise;
  const sale = state.plan.sale;
  const sameDaySale = ex.enabled && sale.enabled && ex.method === 'sameDaySale';
  const tranches = results.status === 'ok' ? results.schedule.tranches : null;
  const list = [{ id: 'grant', kind: 'event', date: state.grant.date, name: t('timeline.events.grant') }];

  if (tranches && state.vesting.schedule === 'cliffThenPeriodic' && state.vesting.cliffMonths > 0 && tranches.length > 1) {
    list.push({ id: 'cliff', kind: 'milestone', date: tranches[0].date, name: tf('timeline.events.cliff', { shares: tranches[0].shares }) });
  }
  if (ex.enabled) {
    const name = sameDaySale
      ? tf('timeline.events.exerciseAndSell', { shares: ex.shares })
      : tf('timeline.events.exercise', { shares: ex.shares });
    list.push({ id: 'exercise', kind: 'event', date: ex.date, name });
    if (sale.enabled && !sameDaySale) {
      list.push({ id: 'sale', kind: 'event', date: sale.date, name: tf('timeline.events.sale', { shares: sharesSold(state) }) });
    }
  }
  if (tranches) list.push({ id: 'fullyVested', kind: 'milestone', date: tranches.at(-1).date, name: t('timeline.events.fullyVested') });
  return list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// Spine items a finding can name, by the id the finding uses.
const SPINE_ITEMS = ['grant', 'exercise', 'sale'];

/**
 * Marks the spine items a conflict names red, while the conflict's lens is
 * open (sheet 22C, CLAUDE.md 7.8.4). A sale in a blackout says so on the
 * spine: blocked, or waiting for clearance in the admin view (7.5.7).
 */
function markConflicts(list, state, results, view, lenses) {
  const { t, tf } = forView(view);
  const conflicts = results.findings.filter((f) => f.level === 'conflict' && lenses.includes(FINDING_LENS[f.id]));
  return list.map((mark) => {
    const hits = conflicts.filter((f) => SPINE_ITEMS.includes(mark.id) && f.items.includes(mark.id));
    if (hits.length === 0) return mark;
    let { name } = mark;
    if (mark.id === 'sale' && hits.some((f) => f.id === 'saleInBlackout')) {
      name =
        view === 'admin' && state.settings.filings.preClearance
          ? t('timeline.events.saleNeedsClearance')
          : tf('timeline.events.saleBlocked', { shares: sharesSold(state) });
    }
    return { ...mark, name, conflict: true };
  });
}

/**
 * What a what-if cancels on the spine (CLAUDE.md 7.8.4, walkthrough page 11):
 * the exercise when it falls after the window, the sale that follows it, and
 * the baseline's fully vested date when vesting stops or speeds up. The
 * reader sees them dashed and struck through, or not at all with "Show the
 * baseline" off.
 */
/**
 * The baseline items a what-if cancels (walkthrough page 11): the full vest
 * when vesting stops early, and the exercise and sale when the exercise falls
 * after the window. The spine dashes them; the grant strip dims them.
 */
export function cancelledItems(state, results) {
  if (results?.status !== 'ok') return new Set();
  const { outcome, schedule } = results;
  const lastVest = schedule.tranches.at(-1).date;
  const stopsOn = outcome.acceleratedOn ?? outcome.lastDay;
  const exerciseLate = Boolean(outcome.window && state.plan.exercise.enabled && state.plan.exercise.date > outcome.window.closes);
  return new Set([...(stopsOn && stopsOn < lastVest ? ['fullyVested'] : []), ...(exerciseLate ? ['exercise', 'sale'] : [])]);
}

function markCancelled(list, state, results) {
  if (results.status !== 'ok') return list;
  const cancelled = cancelledItems(state, results);
  const marked = list.map((mark) => (cancelled.has(mark.id) ? { ...mark, cancelled: true, conflict: false } : mark));
  return state.settings.whatIf.showBaseline ? marked : marked.filter((mark) => !mark.cancelled);
}

/** The what-if events, as purple diamonds below the spine (sheet 10). */
function whatIfMarks(state, view) {
  const { t, tf } = forView(view);
  return sortEvents(state.events).map((event) => ({
    id: event.id,
    type: event.type,
    date: event.date,
    name: tf('timeline.whatIfMark', { event: t(`events.types.${event.type}.name`), date: event.date }),
  }));
}

// Where vesting stops or speeds up, and what it leaves (walkthrough pages
// 11 and 13): the kept count, the forfeited remainder and any acceleration.
function vestingStop(state, results, view, lastVest) {
  const { tf } = forView(view);
  const { outcome } = results;
  const stopsOn = outcome.acceleratedOn ?? outcome.lastDay;
  if (!stopsOn || stopsOn >= lastVest) return null;
  const forfeitedKey = view === 'admin' ? 'timeline.vesting.cancelledLastDay' : 'timeline.vesting.forfeitedLastDay';
  const single = outcome.changeInControl?.acceleration === 'single' && outcome.acceleratedOn === outcome.changeInControl.closing;
  return {
    date: stopsOn,
    baselineEnd: lastVest,
    showBaseline: state.settings.whatIf.showBaseline,
    kept: tf('timeline.vesting.vestedForfeited', { vested: outcome.kept }),
    forfeited: outcome.forfeited > 0 ? tf(forfeitedKey, { forfeited: outcome.forfeited }) : null,
    accelerated:
      outcome.accelerated > 0
        ? tf(single ? 'timeline.vesting.acceleratedSingle' : 'timeline.vesting.accelerated', { accelerated: outcome.accelerated, date: outcome.acceleratedOn })
        : null,
  };
}

/**
 * The timeline for a scenario that has results (status 'ok' or 'notModeled').
 * Returns { domain, range, years, events, whatIf, expiry, vesting }:
 * - domain: [first day, day after the last day] of the axis.
 * - years: [{ year, date }] for each Jan 1 on the axis.
 * - events: the spine's marks in date order, [{ id, kind, date, name, dateText }].
 *   kind 'event' is a filled dot, 'milestone' a hollow one (CLAUDE.md 7.8.4);
 *   conflict marks one a conflict names, while its lens is open.
 * - whatIf: the what-if events, below the spine: [{ id, type, date, name }].
 *   events marks a mark cancelled when a what-if cancels it (7.8.4).
 * - expiry: the expiration, which sits at the right end, past the axis when
 *   it's later (sheet 22A).
 * - vesting: { status: 'ok', start, firstVest, lastVest, vests: [{ date, cliff }], summary, stop }
 *   stop: null, or where a what-if stops or speeds up vesting, with its words.
 *   or { status: 'notModeled', start, end }.
 */
export function timelineModel(state, results, view = 'participant', lenses = []) {
  const { t, tf } = forView(view);
  const start = vestingStart(state) < state.grant.date ? vestingStart(state) : state.grant.date;
  const marks = markCancelled(
    markConflicts(
      events(state, results, view).map((e) => ({ ...e, dateText: formatDate(e.date) })),
      state,
      results,
      view,
      lenses,
    ),
    state,
    results,
  );
  const whatIf = whatIfMarks(state, view);
  const tranches = results.status === 'ok' ? results.schedule.tranches : null;
  const vestEnd = tranches ? tranches.at(-1).date : addCalendarMonths(vestingStart(state), state.vesting.lengthMonths);
  const last = maxDate([vestEnd, ...marks.map((e) => e.date), ...whatIf.map((e) => e.date)]);
  const expiration = results.status === 'ok' ? results.expiration : null;

  let end = monthStart(addCalendarMonths(last, TAIL_MONTHS));
  if (expiration && expiration < end) end = addCalendarMonths(monthStart(expiration), 1);
  const domain = [monthStart(minDate([start, ...marks.map((e) => e.date)])), end];

  const years = [];
  for (let year = Number(domain[0].slice(0, 4)); `${year}-01-01` < domain[1]; year += 1) {
    if (`${year}-01-01` >= domain[0]) years.push({ year, date: `${year}-01-01` });
  }

  const expiry = expiration
    ? { date: expiration, name: t('timeline.events.expires'), dateText: formatDate(expiration), past: expiration >= domain[1] }
    : null;

  const range = tf('timeline.range', { startMonth: domain[0], endMonth: addCalendarDays(domain[1], -1) });

  let vesting;
  if (tranches) {
    vesting = {
      status: 'ok',
      start: vestingStart(state),
      firstVest: tranches[0].date,
      lastVest: tranches.at(-1).date,
      vests: tranches.map((tr, i) => ({ date: tr.date, cliff: i === 0 && state.vesting.schedule !== 'periodic' })),
      summary: vestingSummary(state, tranches, view),
      stop: vestingStop(state, results, view, tranches.at(-1).date),
    };
  } else {
    // Name what's left out (open question 46), from the finding stage 1 raised.
    const reason = results.findings.find((f) => f.level === 'notModeled' && f.items.includes('vesting'))?.id;
    const item = reason && hasKey(`states.notModeledItems.${reason}`) ? `states.notModeledItems.${reason}` : null;
    vesting = {
      status: 'notModeled',
      start: vestingStart(state),
      end: vestEnd,
      label: item ? t(`${item}.label`) : t('app.notModeled'),
      text: item ? t(`${item}.text`) : null,
    };
  }

  return { domain, range, years, events: marks, whatIf, expiry, vesting };
}

/**
 * Lifts event labels that would overlap onto a second line (sheet 22 shows
 * one line; the full label layout is the design pass, milestone 8). widths
 * are the labels' widths in pixels; x their centers. Returns a row (0 or 1)
 * for each label, in the order given, which must be by date.
 */
export function stackLabels(labels, gap = 12) {
  const rightEdge = [-Infinity, -Infinity];
  return labels.map(({ x, width }) => {
    const left = x - width / 2;
    const row = left >= rightEdge[0] + gap ? 0 : left >= rightEdge[1] + gap ? 1 : 0;
    rightEdge[row] = Math.max(rightEdge[row], x + width / 2);
    return row;
  });
}
