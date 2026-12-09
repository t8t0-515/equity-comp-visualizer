// What the two Filings panels share: a dated line, and whether the sale
// is in a blackout (the line the red tag marks, screen 2).

import { date as formatDate, monthYear } from '../../lib/format.js';

const DATE_FORMATS = { date: formatDate, monthYear };

/**
 * One line of a filing calendar: { id, date, dateText, text, tag, alert }.
 * format is 'date', or 'monthYear' for a task without a fixed day.
 */
export const calendarLine = (id, date, text, tag = null, alert = false, format = 'date') => ({
  id,
  date,
  dateText: DATE_FORMATS[format](date),
  text,
  tag,
  alert,
});

/** Whether the sale lands in a blackout: the conflict, not just a window. */
export const saleInBlackout = (results) => results.findings.some((f) => f.id === 'saleInBlackout');
