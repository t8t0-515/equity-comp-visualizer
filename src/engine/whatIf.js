// Pipeline stage 5: what-if events (CLAUDE.md 7.3.3–7.3.4, 7.7). Pure.
// Built in v1: termination and change in control (assumed). Other event
// types and treatments come back as not modeled.

import { addCalendarDays, addCalendarMonths } from '../lib/dates.js';
import { vestedOn } from './vesting.js';

const BUILT = new Set(['termination', 'changeInControl']);
const TYPE_ORDER = { changeInControl: 0, termination: 1 }; // same date: change in control first (7.7.1)

// Reasons treated as a qualifying termination for a double trigger: only
// "without cause" (CLAUDE.md 7.3.4, open question 28, settled Dec 10, 2026).
const QUALIFYING = new Set(['withoutCause']);

export function sortEvents(events) {
  return [...events].sort((a, b) =>
    a.date === b.date ? (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9) : a.date < b.date ? -1 : 1,
  );
}

function windowFor(reason, windows) {
  if (reason === 'forCause') return windows.forCause; // null: options end on the last day
  return windows.voluntaryOrWithoutCause; // voluntary, without cause or retirement (7.7.2)
}

function closeDate(lastDay, window) {
  if (!window) return lastDay;
  if (window.days != null) return addCalendarDays(lastDay, window.days);
  return addCalendarMonths(lastDay, window.months);
}

/**
 * Applies the events to the baseline schedule.
 * Returns the outcome for every option, the exercise window and the
 * Rule 144 lookback, plus notModeled reasons.
 */
export function applyEvents({ state, schedule, expiration, rulesFor }) {
  const { grant, settings } = state;
  const notModeled = [];
  const out = {
    events: [],
    lastDay: null,
    terminationReason: null,
    changeInControl: null,
    accelerated: 0,
    acceleratedOn: null,
    window: null,
    affiliateUntil: null,
  };

  for (const event of sortEvents(state.events)) {
    if (!BUILT.has(event.type)) {
      notModeled.push({ reason: 'eventNotBuilt', eventId: event.id, type: event.type });
      continue;
    }
    if (out.lastDay) {
      // Nothing is modeled after employment ends except the window itself.
      notModeled.push({ reason: 'eventAfterTermination', eventId: event.id });
      continue;
    }

    if (event.type === 'changeInControl') {
      if (event.treatment !== 'assumed') {
        notModeled.push({ reason: 'cicTreatment', eventId: event.id, treatment: event.treatment });
        continue;
      }
      const acc = settings.whatIf.acceleration;
      out.changeInControl = {
        eventId: event.id,
        closing: event.date,
        dealPrice: event.dealPrice ?? null,
        treatment: event.treatment,
        acceleration: acc.type,
        protectionEnds: acc.type === 'double' ? addCalendarMonths(event.date, acc.windowMonths) : null,
      };
      if (acc.type === 'single') {
        out.accelerated = grant.options - vestedOn(schedule, event.date);
        out.acceleratedOn = event.date;
      }
      out.events.push(event);
      continue;
    }

    // Termination: vests dated on or before the last day count (7.3.3).
    out.lastDay = event.date;
    out.terminationReason = event.reason;
    const cic = out.changeInControl;
    if (
      cic &&
      cic.acceleration === 'double' &&
      out.accelerated === 0 &&
      QUALIFYING.has(event.reason) &&
      event.date >= cic.closing &&
      event.date <= cic.protectionEnds // windows include their last day (7.2.4)
    ) {
      out.accelerated = grant.options - vestedOn(schedule, event.date);
      out.acceleratedOn = event.date;
    }

    if (settings.whatIf.extendWindow) notModeled.push({ reason: 'windowExtension', eventId: event.id });
    const window = windowFor(event.reason, settings.whatIf.windows);
    const uncapped = closeDate(event.date, window);
    out.window = {
      opens: event.date,
      closes: uncapped > expiration ? expiration : uncapped, // never past the original expiration (7.7.3)
      length: window,
      cappedAtExpiration: uncapped > expiration,
    };
    if (settings.filings.affiliate) {
      out.affiliateUntil = addCalendarMonths(event.date, rulesFor(event.date).rule144LookbackMonths); // 7.2.10
    }
    out.events.push(event);
  }

  // Vesting stops at acceleration (everything vests) or on the last day.
  const stopsOn = out.acceleratedOn ?? out.lastDay;
  const vestedOnSchedule = stopsOn ? vestedOn(schedule, stopsOn) : grant.options;
  const kept = vestedOnSchedule + out.accelerated;

  return {
    status: 'ok',
    ...out,
    vestedOnSchedule,
    kept,
    forfeited: grant.options - kept,
    notModeled,
  };
}

/**
 * Options the holder can exercise on a date once the events apply (CLAUDE.md
 * 7.11.7): vested on the schedule, everything after an acceleration, and
 * from the last day on, only what was kept. Stage 7 checks the exercise
 * against it.
 */
export function exercisableOn({ outcome, schedule, options, date }) {
  if (outcome.acceleratedOn && date >= outcome.acceleratedOn) return options;
  if (outcome.lastDay && date >= outcome.lastDay) return outcome.kept;
  return vestedOn(schedule, date);
}
