// The What-if side panel's event cards (Settings editor groups sheet 8,
// walkthrough page 11): each event's fields from the registry's event
// templates, the window it opens "from the plan", and a one-line result.
// Pure: the scenario and its results in, words and entries out.

import { BUILT_EVENTS, EVENT_TYPES, eventEntry, eventFields, fieldAt } from '../../fields/registry.js';
import { forView, hasKey } from '../../lib/text.js';
import { monthsAndDays } from '../../lib/dates.js';
import { sortEvents } from '../../engine/whatIf.js';
import { displayValue } from './fieldText.js';

// The plan's window for a termination's reason (CLAUDE.md 7.7.2).
const windowPath = (reason) =>
  reason === 'forCause' ? 'settings.whatIf.windows.forCause' : 'settings.whatIf.windows.voluntaryOrWithoutCause';

// The Not modeled line for an event the engine set aside, or null.
function notModeledLine(event, results, view) {
  const { t } = forView(view);
  const finding = results?.findings?.find((f) => f.level === 'notModeled' && f.items.includes(event.id));
  if (!finding) return null;
  const key = `states.notModeledItems.${finding.id}`;
  return hasKey(key) ? t(`${key}.label`) : t('app.notModeled');
}

function terminationLines(event, state, results, view) {
  const { tf, t } = forView(view);
  const outcome = results?.status === 'ok' ? results.outcome : null;
  const applied = outcome && outcome.lastDay === event.date && outcome.events.some((e) => e.id === event.id);
  const entry = fieldAt(windowPath(event.reason));
  const length = state.settings.whatIf.windows[event.reason === 'forCause' ? 'forCause' : 'voluntaryOrWithoutCause'];
  let window = null;
  if (view === 'admin') {
    const duration = length === null ? t('fields.windowForCause.none') : displayValue(entry, length, view, state, results);
    window = tf('lensSettings.whatIf.windowLengthFromPlan', { duration });
  } else if (applied) {
    window = tf('lensSettings.whatIf.windowFromPlan', { windowClose: outcome.window.closes });
  }
  if (!applied) return { window, result: null };
  const cross = crossEventLine(event, outcome, view);
  if (cross) return { window, result: cross };
  let result = tf('lensSettings.whatIf.result.termination', { keptShares: outcome.kept, forfeited: outcome.forfeited, windowClose: outcome.window.closes });
  if (outcome.affiliateUntil) result += ` · ${tf('lensSettings.whatIf.result.affiliate', { lookbackEnds: outcome.affiliateUntil })}`;
  return { window, result };
}

// A termination after a change in control says what the deal changes
// (How It Works sheet 18H): inside the protection window it's the second
// trigger; past it, vesting just stops.
function crossEventLine(event, outcome, view) {
  const { tf } = forView(view);
  const cic = outcome.changeInControl;
  if (!cic || cic.acceleration !== 'double' || event.date < cic.closing) return null;
  const window = tf('fields.duration.months', { count: monthsAndDays(cic.closing, cic.protectionEnds).months });
  if (outcome.acceleratedOn === event.date) return tf('lensSettings.whatIf.crossEvent.insideWindow', { window, shares: outcome.accelerated });
  if (event.date > cic.protectionEnds) return tf('lensSettings.whatIf.crossEvent.outsideWindow', { months: monthsAndDays(cic.closing, event.date).months });
  return null;
}

function changeInControlResult(event, results, view) {
  const { tf } = forView(view);
  const cic = results?.status === 'ok' ? results.outcome.changeInControl : null;
  if (!cic || cic.eventId !== event.id) return null;
  const outcome = results.outcome;
  const dealPrice = cic.dealPrice ?? 0;
  if (outcome.accelerated > 0 && outcome.acceleratedOn === cic.closing) {
    return tf('lensSettings.whatIf.result.single', { dealPrice, accelerated: outcome.accelerated });
  }
  if (outcome.accelerated > 0) {
    return tf('lensSettings.whatIf.result.acceleratedLater', { dealPrice, accelerated: outcome.accelerated, date: outcome.acceleratedOn });
  }
  return tf('lensSettings.whatIf.result.changeInControl', { dealPrice });
}

/**
 * One card per event, in date order:
 * [{ index, id, type, title, entries, window, result, notModeled }].
 * entries are registry entries for this event's fields, so the side panel
 * and the Settings editor draw them the same way.
 */
export function eventCards(state, results, view = 'participant') {
  const { t } = forView(view);
  // Cards stack in date order (sheet 18H); index keeps each field's path.
  const order = sortEvents(state.events);
  return order.map((event) => {
    const index = state.events.indexOf(event);
    const templates = eventFields[event.type] ?? [];
    const card = {
      index,
      id: event.id,
      type: event.type,
      title: t(`events.types.${event.type}.name`),
      entries: templates.map((template) => eventEntry(template, index)),
      window: null,
      result: null,
      notModeled: notModeledLine(event, results, view),
    };
    if (results?.status !== 'ok') return card;
    if (event.type === 'termination') Object.assign(card, terminationLines(event, state, results, view));
    if (event.type === 'changeInControl') card.result = changeInControlResult(event, results, view);
    return card;
  });
}

/** The Add event menu: every type, with the ones not built yet dimmed (sheet 14). */
export function addEventOptions(view = 'participant') {
  const { t } = forView(view);
  return EVENT_TYPES.map((type) => ({ type, label: t(`events.types.${type}.name`), next: !BUILT_EVENTS.includes(type) }));
}
