// The What-if band (How It Works sheets 14 and 22D–E; walkthrough pages 11–16;
// Participant vs Admin screens 4 and 8): what each event does, in date
// order. The participant reads what they keep, lose and must do; the
// administrator reads what to process. Pure: the scenario and its results
// in, chips out. The view decides which chips and words; it never changes a
// number.
//
// Chips have the shape taxBand.js describes, plus kind 'conflict' for an
// exercise the events break. Spans are the exercise window (kind 'window')
// and a double trigger's protection window (kind 'protection'). With no
// events, prompt is { text, actions: [{ id, label, next }] }: the quick-add
// buttons (sheet 14). Events themselves sit on the spine as diamonds
// (Timeline/model.js).

import { date as formatDate } from '../../lib/format.js';
import { forView } from '../../lib/text.js';
import { notModeledNote } from './taxBand.js';

const CITES = {
  window: 'Plan terms: post-termination exercise window',
  termination: 'Plan terms: termination of service',
  deal: 'Plan terms: change in control',
  acceleration: 'Plan terms: change-in-control acceleration (ASC 718-20)',
  section280G: 'IRC §280G',
  notModeled: 'Scope of version 1 (CLAUDE.md section 2)',
};

// The plan-conflict findings an exercise can carry, and the chip each gets.
const EXERCISE_CONFLICTS = { exerciseAfterWindow: 'exerciseAfterWindow', exerciseMoreThanKept: 'exerciseMoreThanKept', nothingKept: 'nothingKept' };

const byDate = (x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0);

function chip(view, id, { date, key, values = {}, kind = 'event', topic = null, cite }) {
  const { tfUsing } = forView(view);
  return { id, date, dateText: formatDate(date), title: tfUsing(`${key}.title`, values), sub: tfUsing(`${key}.sub`, values), kind, topic, cite };
}

/** "12 months": a length in months, in words. */
export function monthsText(months, view) {
  return forView(view).tf('chips.whatIf.months', { months, count: months });
}

/** "90-day window · closes Dec 30, 2027", or what a window of none means. */
export function windowText(window, view) {
  const { tf } = forView(view);
  const days = window.length?.days;
  if (!window.length || days === 0 || window.length.months === 0) return tf('timeline.whatIfWindowNone', { windowClose: window.closes });
  if (window.cappedAtExpiration) return tf('timeline.whatIfWindowCapped', { windowClose: window.closes });
  if (days != null) return tf('timeline.whatIfWindow', { days, windowClose: window.closes });
  return tf('timeline.whatIfWindowMonths', { months: window.length.months, windowClose: window.closes });
}

/** The words for a termination by its reason: "Termination without cause". */
export const terminationTitle = (reason, view) => forView(view).t(`events.types.termination.chipTitle.${reason}`);

// The chips for the deal: assumed, then any acceleration, or why none came.
function dealChips(state, results, view) {
  const { outcome } = results;
  const cic = outcome.changeInControl;
  if (!cic) return { chips: [], spans: [] };
  const admin = view === 'admin';
  const side = admin ? 'admin' : 'participant';
  const chips = [];
  const spans = [];
  const values = { dealPrice: cic.dealPrice, accelerated: outcome.accelerated, window: monthsText(state.settings.whatIf.acceleration.windowMonths, view) };
  chips.push(chip(view, 'assumed', { date: cic.closing, key: `chips.whatIf.${side}.${admin ? 'assumedDeal' : 'assumed'}`, values, topic: 'unvestedAtEvents', cite: CITES.deal }));

  if (cic.acceleration === 'double') {
    spans.push({
      id: 'protection',
      kind: 'protection',
      from: cic.closing,
      to: cic.protectionEnds,
      text: forView(view).tf('timeline.protectionWindow', { months: state.settings.whatIf.acceleration.windowMonths, date: cic.protectionEnds }),
      topic: outcome.accelerated > 0 ? 'doubleTriggerMet' : 'unvestedAtEvents',
      cite: CITES.acceleration,
    });
  }
  if (outcome.accelerated > 0) {
    const single = cic.acceleration === 'single';
    if (admin) {
      const c = chip(view, 'accelerate', { date: outcome.acceleratedOn, key: 'chips.whatIf.admin.accelerate', values, topic: 'accelerationInDeal', cite: CITES.acceleration });
      c.sub = forView(view).tfUsing(`chips.whatIf.admin.accelerate.${single ? 'subSingle' : 'subWindow'}`, values);
      chips.push(c, chip(view, 'section280G', { date: outcome.acceleratedOn, key: 'chips.whatIf.admin.section280G', kind: 'notModeled', cite: CITES.section280G }));
    } else {
      const key = single ? 'chips.whatIf.participant.singleTrigger' : 'chips.whatIf.participant.doubleTriggerMet';
      chips.push(chip(view, 'accelerate', { date: outcome.acceleratedOn, key, values, topic: single ? 'unvestedAtEvents' : 'doubleTriggerMet', cite: CITES.acceleration }));
    }
  } else if (cic.acceleration === 'double' && outcome.lastDay && outcome.lastDay > cic.protectionEnds) {
    // A termination after the protection window: no second trigger (walkthrough page 16).
    chips.push(chip(view, 'outsideWindow', { date: outcome.lastDay, key: 'chips.whatIf.participant.outsideWindow', values, kind: 'info', topic: 'outsideProtectionWindow', cite: CITES.acceleration }));
  }
  return { chips, spans };
}

// The termination, its window, and an exercise the window breaks.
function terminationChips(state, results, view) {
  const { outcome } = results;
  if (!outcome.lastDay) return { chips: [], spans: [] };
  const admin = view === 'admin';
  const event = terminationTitle(outcome.terminationReason, view);
  const chips = [];
  // When the termination is the second trigger, the acceleration chip says so instead (sheet 22E).
  const secondTrigger = outcome.accelerated > 0 && outcome.acceleratedOn === outcome.lastDay && outcome.changeInControl?.acceleration === 'double';
  if (!secondTrigger) {
    const reversal = results.accounting?.status === 'ok' && results.accounting.reversal;
    const topic = admin ? (reversal ? 'forfeiture' : 'unvestedAtEvents') : 'postTerminationWindow';
    const c = chip(view, 'termination', { date: outcome.lastDay, key: `chips.whatIf.${admin ? 'admin' : 'participant'}.termination`, values: { event, forfeited: outcome.forfeited }, topic, cite: CITES.termination });
    if (admin && outcome.forfeited > 0) c.sub = forView(view).tf('chips.whatIf.admin.termination.subCount', { forfeited: outcome.forfeited });
    chips.push(c);
  }
  const w = outcome.window;
  const spans = [
    { id: 'window', kind: 'window', from: w.opens, to: w.closes, text: windowText(w, view), topic: admin ? 'extendWindow' : 'postTerminationWindow', cite: CITES.window },
  ];

  // An exercise the events break: red, on the exercise's date (walkthrough page 11).
  const conflict = results.findings.find((f) => f.level === 'conflict' && EXERCISE_CONFLICTS[f.id]);
  if (conflict) {
    const key = `chips.whatIf.conflicts.${EXERCISE_CONFLICTS[conflict.id]}`;
    chips.push(chip(view, 'exerciseConflict', { date: results.tx.exercise.date, key, kind: 'conflict', topic: 'postTerminationWindow', cite: conflict.cite }));
  }
  return { chips, spans };
}

// Events the engine leaves out, hatched on their dates with the reason.
function notModeledChips(state, results, view) {
  const { tf, t } = forView(view);
  return results.findings
    .filter((f) => f.level === 'notModeled' && ['cicTreatment', 'eventAfterTermination', 'eventNotBuilt'].includes(f.id))
    .map((f) => {
      const event = state.events.find((e) => e.id === f.values.eventId);
      return {
        id: `notModeled-${event.id}`,
        date: event.date,
        dateText: formatDate(event.date),
        title: t(`events.types.${event.type}.name`),
        sub: tf(`chips.whatIf.notModeled.${f.id}`, {}),
        kind: 'notModeled',
        topic: null,
        cite: f.cite ?? CITES.notModeled,
      };
    });
}

// The quick-add buttons of an empty band (sheet 14).
function emptyPrompt(view) {
  const { t } = forView(view);
  const quick = (id, next = false) => ({ id, label: t(`chips.whatIf.empty.quickAdd.${id}`), next });
  return { text: t('chips.whatIf.empty.text'), actions: [quick('termination'), quick('changeInControl'), quick('stockSplit', true), quick('more', true)] };
}

/**
 * The What-if band for a scenario with results. Returns
 * { status, chips, spans, notes, projected, prompt, error }:
 * - status 'ok', 'empty' (no events), 'notModeled' or 'modelError'.
 * - notes: what the band leaves out, such as a deal that isn't assumed.
 */
export function whatIfBand(state, results, view = 'participant') {
  const { t } = forView(view);
  const base = { chips: [], spans: [], notes: [], projected: null, prompt: null, error: null };

  const modelError = results.findings.find((f) => f.level === 'modelError' && f.items.includes('whatIf'));
  if (modelError) return { ...base, status: 'modelError', error: t('states.severity.modelError.text', { lens: t('lenses.whatIf.name') }) };
  if (state.events.length === 0) return { ...base, status: 'empty', prompt: emptyPrompt(view) };

  if (results.status !== 'ok') {
    // A deal that isn't modeled, or a schedule that couldn't be built: the
    // hatched events and the reason, and no numbers (CLAUDE.md 7.7.7).
    const finding = results.findings.find((f) => f.level === 'notModeled');
    return { ...base, status: 'notModeled', chips: notModeledChips(state, results, view), notes: finding ? [notModeledNote(finding, view)] : [] };
  }

  const deal = dealChips(state, results, view);
  const leaving = terminationChips(state, results, view);
  const skipped = notModeledChips(state, results, view);
  const notes = results.findings.filter((f) => f.id === 'eventAfterTermination').slice(0, 1).map((f) => notModeledNote(f, view));
  return {
    ...base,
    status: 'ok',
    chips: [...deal.chips, ...leaving.chips, ...skipped].sort(byDate),
    spans: [...deal.spans, ...leaving.spans],
    notes,
  };
}
