// Calendar-date helpers. Dates are 'YYYY-MM-DD' strings with no time zone
// (CLAUDE.md 7.2.1): parse with parseISO, format with date-fns, never toISOString.
// Holidays are passed in as a predicate so lib/ doesn't depend on rules/.

import { addDays, addMonths, addYears, differenceInCalendarDays, format, isWeekend, parseISO } from 'date-fns';

export function toIsoDate(date) {
  return format(date, 'yyyy-MM-dd');
}

/** True for a real calendar date written 'YYYY-MM-DD': '2028-02-29' yes, '2027-02-29' no. */
export function isIsoDate(x) {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const date = parseISO(x);
  return !Number.isNaN(date.getTime()) && toIsoDate(date) === x;
}

export function addCalendarDays(isoDate, n) {
  return toIsoDate(addDays(parseISO(isoDate), n));
}

/** Keeps the day of the month and clamps at month end (CLAUDE.md 7.2.3). */
export function addCalendarMonths(isoDate, n) {
  return toIsoDate(addMonths(parseISO(isoDate), n));
}

/** The anniversary of Feb 29 is Feb 28 (CLAUDE.md 7.2.12). */
export function addCalendarYears(isoDate, n) {
  return toIsoDate(addYears(parseISO(isoDate), n));
}

/** Calendar days from one date to another: Mar 2 to Mar 3 is 1. */
export function daysBetween(from, to) {
  return differenceInCalendarDays(parseISO(to), parseISO(from));
}

/**
 * Whole calendar months from one date to a later one, counted with
 * addCalendarMonths, and the days left over: Mar 2, 2028 to Apr 10, 2029 is
 * 13 months and 8 days.
 */
export function monthsAndDays(from, to) {
  let months = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + (Number(to.slice(5, 7)) - Number(from.slice(5, 7)));
  if (addCalendarMonths(from, months) > to) months -= 1;
  return { months, days: daysBetween(addCalendarMonths(from, months), to) };
}

export function isBusinessDay(isoDate, isHoliday) {
  return !isWeekend(parseISO(isoDate)) && !isHoliday(isoDate);
}

/** The date n business days after isoDate (CLAUDE.md 7.2.6), or before it when n is negative. */
export function addBusinessDays(isoDate, n, isHoliday) {
  const step = n < 0 ? -1 : 1;
  let date = isoDate;
  let left = Math.abs(n);
  while (left > 0) {
    date = addCalendarDays(date, step);
    if (isBusinessDay(date, isHoliday)) left -= 1;
  }
  return date;
}

/** isoDate itself if it is a business day, otherwise the next one (CLAUDE.md 7.2.7). */
export function onOrNextBusinessDay(isoDate, isHoliday) {
  let date = isoDate;
  while (!isBusinessDay(date, isHoliday)) date = addCalendarDays(date, 1);
  return date;
}
