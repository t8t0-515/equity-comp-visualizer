// The What-if band (How It Works sheets 10, 14 and 22; walkthrough pages 11
// and 13): each event as work or as personal impact, and the exercise window
// it opens. Pure: the scenario and its results in, chips out. The view
// decides which chips and words; it never changes a number.
//
// Chips have the shape taxBand.js describes. The window is a span: a bracket
// from the last day to the close date. With no events the band offers
// quick-add buttons (sheet 10, "With no events").

import { monthsAndDays } from '../../lib/dates.js';
import { date as formatDate } from '../../lib/format.js';
import { forView, hasKey } from '../../lib/text.js';
import { notModeledNote } from './taxBand.js';

const CITES = {
  termination: 'Plan terms: termination of service; ASC 718-10-35-3',
  window: 'Plan terms: post-termination exercise window',
  assumed: 'Plan terms: corporate transactions; ASC 718-20-35-3',
  acceleration: 'Plan terms: acceleration on a change in control',
  convert: 'Plan terms: corporate transactions; Rule 16b-3(d)',
  section280G: 'IRC §280G',
};

// The quick-add row: the two built events, a split as Next, then the menu.
export const QUICK_ADD = [
  { type: 'termination', next: false },
  { type: 'changeInControl', next: false },
  { type: 'stockSplit', next: true },
  { type: 'more', next: false },
];

function chip(view, id, { date, key, values = {}, kind = 'event', topic = null, cite, sub = null }) {
  const { tf } = forView(view);
  return { id, date, dateText: formatDate(date), title: tf(`${key}.title`, values), sub: sub ?? tf(`${key}.sub`, values), kind, topic, cite };
}

// "90-day", "12-month": a window's length as a modifier.
export function windowLength(length, view = 'participant') {
  const { tf } = forView(view);
  if (!length) return null;
  return 'months' in length ? tf('timeline.windowLength.months', { count: length.months }) : tf('timeline.windowLength.days', { count: length.days });
}

function terminationChips(state, results, view) {
  const { outcome } = results;
  const { t } = forView(view);
  const event = outcome.events.find((e) => e.type === 'termination');
  const values = { event: t(`events.types.termination.chipTitle.${event.reason}`), forfeited: outcome.forfeited };
  if (view === 'admin') {
    const sub = outcome.forfeited > 0 ? forView(view).tf('chips.whatIf.admin.termination.subCount', values) : null;
    return [chip(view, 'termination', { date: event.date, key: 'chips.whatIf.admin.termination', values, sub, topic: results.accounting?.reversal ? 'forfeiture' : null, cite: CITES.termination })];
  }
  const topic = outcome.window?.length ? 'postTerminationWindow' : 'noWindow';
  return [chip(view, 'termination', { date: event.date, key: 'chips.whatIf.participant.termination', values, topic, cite: CITES.termination })];
}

function windowSpan(outcome, view) {
  const { tf } = forView(view);
  const w = outcome.window;
  const text =
    view === 'admin'
      ? tf('timeline.whatIfWindowSpan.admin', { windowClose: w.closes })
      : w.length
        ? tf('timeline.whatIfWindowSpan.participant', { length: windowLength(w.length, view), windowClose: w.closes })
        : tf('timeline.whatIfWindowSpan.none', { windowClose: w.closes });
  const topic = view === 'admin' ? 'extendWindow' : w.length ? 'postTerminationWindow' : 'noWindow';
  // Its words sit beside the bar, not under it (walkthrough page 11).
  return { id: 'window', from: w.opens, to: w.closes, text, label: 'beside', topic, cite: CITES.window };
}

// The deal and what it does, from either side (sheets 14 and 18H).
function changeInControlChips(outcome, view) {
  const { tf } = forView(view);
  const cic = outcome.changeInControl;
  const date = cic.closing;
  const dealPrice = cic.dealPrice ?? 0;
  const protection = cic.protectionEnds ? tf('fields.duration.months', { count: monthsAndDays(cic.closing, cic.protectionEnds).months }) : null;
  const chips = [];
  const accelerated = outcome.accelerated > 0 ? { date: outcome.acceleratedOn, accelerated: outcome.accelerated } : null;

  if (view === 'admin') {
    chips.push(chip(view, 'assumedDeal', { date, key: 'chips.whatIf.admin.assumedDeal', values: { dealPrice }, topic: 'unvestedAtEvents', cite: CITES.assumed }));
    chips.push(chip(view, 'convert', { date, key: 'chips.whatIf.admin.convert', topic: 'unvestedAtEvents', cite: CITES.convert }));
    chips.push(chip(view, 'section280G', { date, key: 'chips.whatIf.admin.section280G', kind: 'notModeled', cite: CITES.section280G }));
    if (accelerated) {
      const single = cic.acceleration === 'single';
      const sub = single ? tf('chips.whatIf.admin.accelerate.subSingle') : tf('chips.whatIf.admin.accelerate.subWindow', { window: protection });
      chips.push(chip(view, 'accelerate', { date: accelerated.date, key: 'chips.whatIf.admin.accelerate', values: accelerated, sub, topic: 'accelerationInDeal', cite: CITES.acceleration }));
    }
    return chips;
  }

  chips.push(chip(view, 'assumed', { date, key: 'chips.whatIf.participant.assumed', values: { dealPrice }, topic: 'unvestedAtEvents', cite: CITES.assumed }));
  if (accelerated && cic.acceleration === 'single') {
    chips.push(chip(view, 'singleTrigger', { date, key: 'chips.whatIf.participant.singleTrigger', values: accelerated, topic: 'unvestedAtEvents', cite: CITES.acceleration }));
  } else if (accelerated) {
    chips.push(chip(view, 'doubleTriggerMet', { date: accelerated.date, key: 'chips.whatIf.participant.doubleTriggerMet', values: accelerated, topic: 'doubleTriggerMet', cite: CITES.acceleration }));
  } else if (cic.acceleration === 'double' && outcome.lastDay && outcome.terminationReason === 'withoutCause' && outcome.lastDay > cic.protectionEnds) {
    const window = tf('chips.whatIf.windowName', { months: monthsAndDays(cic.closing, cic.protectionEnds).months });
    chips.push(chip(view, 'outsideWindow', { date: outcome.lastDay, key: 'chips.whatIf.participant.outsideWindow', values: { window }, kind: 'info', topic: 'outsideProtectionWindow', cite: CITES.acceleration }));
  }
  return chips;
}

// An event the engine set aside: hatched, named by its finding (CLAUDE.md 7.8.4).
function notModeledChips(state, results, view) {
  const { t } = forView(view);
  return state.events.flatMap((event) => {
    const finding = results.findings.find((f) => f.level === 'notModeled' && f.items.includes(event.id));
    if (!finding) return [];
    const key = `states.notModeledItems.${finding.id}`;
    const title = t(`events.types.${event.type}.name`);
    return [{ id: `notModeled:${event.id}`, date: event.date, dateText: formatDate(event.date), title, sub: hasKey(key) ? t(`${key}.label`) : t('app.notModeled'), kind: 'notModeled', topic: null, cite: finding.cite }];
  });
}

const byDate = (x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0);

/**
 * The What-if band for a scenario with results. Returns the shape taxBand
 * returns ({ status, chips, spans, notes, projected, prompt, error }) plus
 * quickAdd, the buttons shown with no events. status is 'ok', 'empty',
 * 'notModeled' or 'modelError'.
 */
export function whatIfBand(state, results, view = 'participant') {
  const { t } = forView(view);
  const base = { chips: [], spans: [], notes: [], projected: null, prompt: null, error: null, quickAdd: null };

  const modelError = results.findings.find((f) => f.level === 'modelError' && f.items.includes('whatIf'));
  if (modelError) return { ...base, status: 'modelError', error: t('states.severity.modelError.text', { lens: t('lenses.whatIf.name') }) };
  if (state.events.length === 0) {
    const quickAdd = QUICK_ADD.map((q) => ({ ...q, label: t(`chips.whatIf.empty.quickAdd.${q.type}`) }));
    return { ...base, status: 'empty', text: t('chips.whatIf.empty.text'), quickAdd };
  }
  if (results.status !== 'ok') {
    const finding = results.findings.find((f) => f.level === 'notModeled');
    return { ...base, status: 'notModeled', notes: finding ? [notModeledNote(finding, view)] : [] };
  }

  const { outcome } = results;
  const chips = [];
  if (outcome.changeInControl) chips.push(...changeInControlChips(outcome, view));
  if (outcome.lastDay) chips.push(...terminationChips(state, results, view));
  const late = results.findings.find((f) => f.id === 'exerciseAfterWindow');
  if (late && view !== 'admin') {
    chips.push(chip(view, 'exerciseAfterWindow', { date: late.values.exerciseDate, key: 'chips.whatIf.participant.exerciseAfterWindow', kind: 'conflict', topic: 'postTerminationWindow', cite: late.cite }));
  }
  chips.push(...notModeledChips(state, results, view));

  const notes = results.findings
    .filter((f) => f.level === 'notModeled' && ['windowExtension', 'eventAfterTermination'].includes(f.id))
    .map((f) => notModeledNote(f, view))
    .filter((n, i, all) => all.findIndex((m) => m.id === n.id) === i);

  return { ...base, status: 'ok', chips: chips.sort(byDate), spans: outcome.window ? [windowSpan(outcome, view)] : [], notes };
}
