// Value formatting (CLAUDE.md 7.1.5 and section 5). Each placeholder name
// belongs to one format group in content._placeholders; formatValue looks the
// name up and formats the raw value the engine produced. Rounding here is for
// display only (CLAUDE.md 7.2.11): the engine compares unrounded values.

import { format, parseISO } from 'date-fns';
import content from '../content/content.json';
import { roundHalfUp } from './money.js';

const MINUS = '−';
const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const signed = (x, body) => (x < 0 ? `${MINUS}${body(-x)}` : body(x));

/** Whole dollars, comma grouped: $30,000. A negative reads −$20,000. */
export const money = (x) => signed(roundHalfUp(x, 0), (v) => `$${grouped.format(v)}`);

/** Dollars and cents: $10.00. */
export const money2 = (x) => signed(roundHalfUp(x, 2), (v) => `$${cents.format(v)}`);

/** Whole number, comma grouped: 2,000. */
export const shares = (x) => signed(x, (v) => grouped.format(v));

/** 'YYYY-MM-DD' → Mar 2, 2028. Parsed with parseISO, never via a Date's time zone. */
export const date = (iso) => format(parseISO(iso), 'MMM d, yyyy');

/** 'YYYY-MM-DD' → Apr 25, the year left off. */
export const dateShort = (iso) => format(parseISO(iso), 'MMM d');

/** 'YYYY-MM-DD' → Oct 2027. */
export const monthYear = (iso) => format(parseISO(iso), 'MMM yyyy');

/** 15 → 15th, 1 → 1st, 22 → 22nd, 11 → 11th. */
export function ordinal(n) {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`;
}

/** A rate stored as a fraction, as entered: 0.22 → 22%, 0.062 → 6.2%. */
export function percent(x) {
  const pct = roundHalfUp(x * 100, 2);
  return `${Number(pct.toFixed(2))}%`;
}

/** A plain number with the decimals the rule uses: 6.08, 90, 2026. */
export const number = (x) => String(x);

const FORMATS = { money, money2, shares, date, dateShort, monthYear, ordinal, percent, number, text: String };

// name → format group, built once from content._placeholders.
const GROUP_OF = new Map(
  Object.entries(content._placeholders).flatMap(([group, { names }]) => names.map((name) => [name, group])),
);

/** The format group a placeholder name is registered in, or undefined. */
export const formatGroupOf = (name) => GROUP_OF.get(name);

/** Formats one raw value by its placeholder name. Unregistered names throw. */
export function formatValue(name, value) {
  const group = GROUP_OF.get(name);
  if (!group) throw new Error(`Placeholder {${name}} isn't registered in content._placeholders`);
  if (value === null || value === undefined) throw new Error(`No value for placeholder {${name}}`);
  return FORMATS[group](value);
}

/** Formats every value of a map by its name: { strike: 10 } → { strike: '$10.00' }. */
export function formatValues(values = {}) {
  return Object.fromEntries(Object.entries(values).map(([name, v]) => [name, formatValue(name, v)]));
}
