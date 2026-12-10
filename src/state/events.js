// Adding and removing what-if events (How It Works sheet 6, "Add event").
// Pure: state in, a change map out, so adding or removing an event is one
// Undo step like any other change (CLAUDE.md 7.11.5).

import { addCalendarMonths } from '../lib/dates.js';
import { expirationDate } from '../engine/vesting.js';

// The date a new event starts on: the wireframes' example (sheet 10 and the
// walkthrough: a termination on Oct 1, 2027; section 8: a closing on Jun 1,
// 2027), or a year after the grant when that falls outside the grant's life.
// The reader then sets their own.
const EXAMPLE_DATES = { termination: '2027-10-01', changeInControl: '2027-06-01' };

// The fields a new event starts with, beyond its id, type and date.
const EXAMPLE_FIELDS = {
  termination: { reason: 'withoutCause' },
  changeInControl: { treatment: 'assumed', dealPrice: 30 },
};

/** The next free id: e1, e2, … */
export function nextEventId(events) {
  const used = new Set(events.map((e) => e.id));
  let n = 1;
  while (used.has(`e${n}`)) n += 1;
  return `e${n}`;
}

/** A new event of a built type, for this scenario. */
export function newEvent(state, type) {
  const { grant } = state;
  const example = EXAMPLE_DATES[type];
  const inLife = example && example > grant.date && example < expirationDate(grant);
  const date = inLife ? example : addCalendarMonths(grant.date, 12);
  return { id: nextEventId(state.events), type, date, ...EXAMPLE_FIELDS[type] };
}

/** The change that adds an event of this type. */
export const addEvent = (state, type) => ({ events: [...state.events, newEvent(state, type)] });

/** The change that removes the event at index i. */
export const removeEvent = (state, i) => ({ events: state.events.filter((_, j) => j !== i) });
