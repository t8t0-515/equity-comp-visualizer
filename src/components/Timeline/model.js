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
  const tranches = results.schedule?.tranches ?? null; // kept when a deal isn't modeled (7.7.7)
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

// Conflicts that leave the planned exercise impossible: it and its sale are
// cancelled by the events (walkthrough page 11).
const CANCELLING = ['exerciseAfterWindow', 'nothingKept'];

/**
 * The spine marks the events cancel (sheet 22D, CLAUDE.md 7.8.4): an exercise
 * they rule out and its sale, and every vest milestone after vesting stops or
 * accelerates. They stay on screen, dashed and struck through, while the
 * baseline is shown.
 */
function cancelledMarks(state, results) {
  const ids = new Set();
  if (results.status !== 'ok' || state.events.length === 0) return ids;
  const o = results.outcome;
  const stops = o.acceleratedOn ?? o.lastDay;
  const tranches = results.schedule.tranches;
  if (stops && stops < tranches.at(-1).date) ids.add('fullyVested');
  if (stops && stops < tranches[0].date) ids.add('cliff');
  if (results.findings.some((f) => CANCELLING.includes(f.id))) ['exercise', 'sale'].forEach((id) => ids.add(id));
  return ids;
}

/**
 * The events as purple diamonds below the spine (CLAUDE.md 7.8.4), in date
 * order: [{ id, eventId, type, date, dateText, name, notModeled }].
 */
function diamonds(state, results, view) {
  const { t, tf } = forView(view);
  const skipped = new Set(results.findings.filter((f) => f.level === 'notModeled' && f.values?.eventId).map((f) => f.values.eventId));
  return state.events
    .map((e) => ({
      id: `event-${e.id}`,
      eventId: e.id,
      type: e.type,
      date: e.date,
      dateText: formatDate(e.date),
      name: tf('timeline.events.whatIf', { event: t(`events.types.${e.type}.name`), date: e.date }),
      notModeled: skipped.has(e.id),
    }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * Where vesting stops or speeds up, for the vesting row (sheet 22D–E): the
 * solid bar ends there, and the rest of the baseline is dashed. Null when
 * nothing changes the schedule.
 */
function vestingStop(state, results, view) {
  if (results.status !== 'ok' || state.events.length === 0) return null;
  const o = results.outcome;
  const date = o.acceleratedOn ?? o.lastDay;
  if (!date || date >= results.schedule.tranches.at(-1).date) return null;
  const { tf } = forView(view);
  const single = o.changeInControl?.acceleration === 'single';
  return {
    date,
    vestedLabel: tf('timeline.vesting.vestedForfeited', { vested: o.vestedOnSchedule }),
    forfeitedLabel: o.forfeited > 0 ? tf('timeline.vesting.forfeitedLastDay', { forfeited: o.forfeited }) : null,
    accelerated:
      o.accelerated > 0
        ? { date: o.acceleratedOn, label: tf(`timeline.vesting.${single ? 'acceleratedSingle' : 'accelerated'}`, { accelerated: o.accelerated, date: o.acceleratedOn }) }
        : null,
  };
}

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
 * The timeline for a scenario that has results (status 'ok' or 'notModeled').
 * Returns { domain, range, years, events, expiry, vesting }:
 * - domain: [first day, day after the last day] of the axis.
 * - years: [{ year, date }] for each Jan 1 on the axis.
 * - events: the spine's marks in date order, [{ id, kind, date, name, dateText }].
 *   kind 'event' is a filled dot, 'milestone' a hollow one (CLAUDE.md 7.8.4);
 *   conflict marks one a conflict names, while its lens is open.
 * - expiry: the expiration, which sits at the right end, past the axis when
 *   it's later (sheet 22A).
 * - vesting: { status: 'ok', start, firstVest, lastVest, vests: [{ date, cliff }], summary }
 *   or { status: 'notModeled', start, end }.
 */
export function timelineModel(state, results, view = 'participant', lenses = []) {
  const { t, tf } = forView(view);
  const start = vestingStart(state) < state.grant.date ? vestingStart(state) : state.grant.date;
  const marks = markConflicts(
    events(state, results, view).map((e) => ({ ...e, dateText: formatDate(e.date) })),
    state,
    results,
    view,
    lenses,
  );
  const showBaseline = state.settings.whatIf.showBaseline;
  const cancelled = cancelledMarks(state, results);
  const spine = marks
    .map((m) => (cancelled.has(m.id) ? { ...m, cancelled: true, conflict: false } : m))
    .filter((m) => showBaseline || !m.cancelled);
  const tranches = results.schedule?.tranches ?? null; // kept when a deal isn't modeled (7.7.7)
  const vestEnd = tranches ? tranches.at(-1).date : addCalendarMonths(vestingStart(state), state.vesting.lengthMonths);
  const eventDates = state.events.map((e) => e.date);
  const last = maxDate([vestEnd, ...marks.map((e) => e.date), ...eventDates]);
  const expiration = results.expiration ?? null;

  let end = monthStart(addCalendarMonths(last, TAIL_MONTHS));
  if (expiration && expiration < end) end = addCalendarMonths(monthStart(expiration), 1);
  const domain = [monthStart(minDate([start, ...marks.map((e) => e.date), ...eventDates])), end];

  const years = [];
  for (let year = Number(domain[0].slice(0, 4)); `${year}-01-01` < domain[1]; year += 1) {
    if (`${year}-01-01` >= domain[0]) years.push({ year, date: `${year}-01-01` });
  }

  let expiry = expiration
    ? { date: expiration, name: t('timeline.events.expires'), dateText: formatDate(expiration), past: expiration >= domain[1] }
    : null;
  // After a termination the options end when the window closes (walkthrough page 11).
  const window = results.status === 'ok' ? results.outcome.window : null;
  if (expiry && window) expiry = { ...expiry, cancelled: true, now: tf('timeline.events.expiresNow', { windowClose: window.closes }) };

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
      stop: vestingStop(state, results, view),
      showBaseline,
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

  return { domain, range, years, events: spine, diamonds: diamonds(state, results, view), expiry, vesting };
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
