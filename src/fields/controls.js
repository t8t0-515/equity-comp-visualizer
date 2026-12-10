// How typed controls show a state value and read what the reader types.
// display(value) gives the text for a value in state: a number or date is
// formatted ("4,000", "$10.00", "25%", "Mar 2, 2028"); a value the reader typed
// that isn't one yet is shown as typed, so the bad value stays in the field
// (CLAUDE.md 7.8.8); null shows as empty.
// parse(text) gives { ok: true, value } for text that reads as a value, or
// { ok: false, raw } with what to store when the reader leaves the field:
// null for empty text, otherwise the trimmed text. Stage 2 then reports it.

import { format, isValid, parse as parseWith } from 'date-fns';
import { date as formatDate, money2, percent, shares } from '../lib/format.js';
import { isIsoDate } from '../lib/dates.js';

const plainNumber = (text) => {
  const cleaned = text.replace(/[\s,$%]/g, '');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
};

const reading = (text, read) => {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: false, raw: null };
  const value = read(trimmed);
  return value === null ? { ok: false, raw: trimmed } : { ok: true, value };
};

// Fixed reference date: every accepted format has a day, month and year.
const REFERENCE = new Date(2000, 0, 1);
const DATE_FORMATS = ['MMM d, yyyy', 'MMM d yyyy', 'MMMM d, yyyy', 'MMMM d yyyy', 'M/d/yyyy', 'yyyy-MM-dd'];

function readDate(text) {
  if (!/\d{4}/.test(text)) return null; // a year still being typed
  for (const pattern of DATE_FORMATS) {
    const parsed = parseWith(text, pattern, REFERENCE);
    if (isValid(parsed)) {
      const iso = format(parsed, 'yyyy-MM-dd');
      if (isIsoDate(iso)) return iso;
    }
  }
  return null;
}

const shown = (value, formatter) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  return formatter(value);
};

export const controls = {
  number: {
    display: (value) => shown(value, shares),
    parse: (text) => reading(text, plainNumber),
    inputMode: 'numeric',
  },
  money: {
    display: (value) => shown(value, money2),
    parse: (text) => reading(text, plainNumber),
    inputMode: 'decimal',
  },
  percent: {
    display: (value) => shown(value, percent),
    // 30 and 30% both mean 30%; the result is a fraction, as stored.
    parse: (text) =>
      reading(text, (t) => {
        const n = plainNumber(t);
        return n === null ? null : Number((n / 100).toPrecision(12));
      }),
    inputMode: 'decimal',
  },
  // An exercise window, kept with its unit: { days: 90 } or { months: 12 }.
  // The field shows and reads the number; the unit stays as the plan states
  // it, and a window typed into an empty field is in days.
  duration: {
    display: (value) => (value && typeof value === 'object' ? shares(value.days ?? value.months) : shown(value, String)),
    parse: (text) => reading(text, plainNumber),
    inputMode: 'numeric',
    unitOf: (value) => (value && typeof value === 'object' && 'months' in value ? 'months' : 'days'),
    toValue: (n, current) => ({ [controls.duration.unitOf(current)]: n }),
  },
  date: {
    display: (value) => (typeof value === 'string' && isIsoDate(value) ? formatDate(value) : shown(value, String)),
    parse: (text) => reading(text, readDate),
    inputMode: 'text',
  },
};

/** The formatter for a typed control's limits in messages: 10,000,000, $0.00, 5%. */
export const limitFormat = (control) => (value) => (controls[control] ? controls[control].display(value) : String(value));
