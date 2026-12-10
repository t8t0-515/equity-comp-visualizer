// The fields of each what-if event (Settings editor groups sheet 8, walkthrough
// page 11). An event is a card with its own fields, so its entries are made
// per event, with paths into state.events ('events.0.date'). They have the
// registry's shape, so the same Field draws them, and every editing surface
// reads them from here (CLAUDE.md section 4, "One definition per setting").
//
// Version 1 builds termination and change in control; the rest of the event
// types show dimmed with "Next" (CLAUDE.md section 2).

import { eventDefaults } from '../state/defaults.js';
import { isEqual } from '../state/changes.js';

/** Every event type, in the order the Add event menu lists them. */
export const EVENT_TYPES = ['termination', 'changeInControl', 'death', 'disability', 'leave', 'stockSplit', 'repricing', 'divorce', 'gift'];

/** The types version 1 builds. */
export const BUILT_EVENTS = ['termination', 'changeInControl'];

// How It Works sheet 11: "Events" touch every band.
export const EVENT_LENSES = ['timeline', 'tax', 'filings', 'accounting', 'whatIf'];

// Each type's fields, in card order.
const FIELDS = {
  termination: [
    { name: 'date', control: 'date', key: 'fields.terminationDate' },
    { name: 'reason', control: 'select', options: ['withoutCause', 'voluntary', 'forCause', 'retirement'], key: 'fields.terminationReason' },
  ],
  changeInControl: [
    { name: 'date', control: 'date', key: 'fields.closingDate' },
    { name: 'dealPrice', control: 'money', key: 'fields.dealPrice' },
    // Cash-out and Cancel can be picked, and are Not modeled (CLAUDE.md 7.7.7).
    { name: 'treatment', control: 'segment', options: ['assumed', 'cashOut', 'cancelled'], key: 'fields.dealTreatment' },
  ],
};

/** The field names of an event type. */
export const eventFieldNames = (type) => (FIELDS[type] ?? []).map((f) => f.name);

/** The entries for the event at index i, in the registry's shape. */
export function eventEntries(event, i) {
  return (FIELDS[event.type] ?? []).map((f) => ({
    path: `events.${i}.${f.name}`,
    group: 'wi',
    control: f.control,
    options: f.options ?? null,
    limits: null,
    default: eventDefaults[event.type][f.name],
    owner: 'both',
    lenses: EVENT_LENSES,
    lock: null,
    more: false,
    when: null,
    later: null,
    nullable: null,
    panel: 'both',
    optionFormat: null,
    links: null,
    next: false,
    key: f.key,
  }));
}

/** A new event of a type, with the next free id ('e1', 'e2', …) and the type's defaults. */
export function newEvent(type, events) {
  const used = new Set(events.map((e) => e.id));
  let n = 1;
  while (used.has(`e${n}`)) n += 1;
  return { id: `e${n}`, type, ...structuredClone(eventDefaults[type]) };
}

const isPlainObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/**
 * Whether a list of events is one this app could have written: built types,
 * unique ids, exactly the type's fields, and choices from their options.
 * Typed fields may hold a half-typed value: stage 2 reports it.
 */
export function acceptsEvents(events) {
  if (!Array.isArray(events)) return false;
  const ids = new Set();
  return events.every((event, i) => {
    if (!isPlainObject(event) || typeof event.id !== 'string' || ids.has(event.id) || !BUILT_EVENTS.includes(event.type)) return false;
    ids.add(event.id);
    const names = ['id', 'type', ...eventFieldNames(event.type)];
    if (!isEqual(Object.keys(event).sort(), [...names].sort())) return false;
    return eventEntries(event, i).every((entry) => {
      const value = event[entry.path.split('.').at(-1)];
      if (entry.options) return entry.options.includes(value);
      return value === null || ['string', 'number'].includes(typeof value);
    });
  });
}
