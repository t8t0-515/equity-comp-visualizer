// Pipeline stage 1: reference values for an event's year (CLAUDE.md 7.2.13).
// A year after the latest file uses that file, labeled "projected from {year}".
// A year before the earliest file is not modeled.

import { isIsoDate } from '../lib/dates.js';
import us2026 from '../rules/years/us-2026.js';

const YEAR_FILES = { 2026: us2026 };

const loadedYears = Object.keys(YEAR_FILES).map(Number).sort((a, b) => a - b);

/** Plain values for a year: { status, year, projectedFrom, values, sources }. */
export function rulesForYear(year) {
  const earliest = loadedYears[0];
  const latest = loadedYears.at(-1);
  if (year < earliest) return { status: 'notModeled', reason: 'yearNotLoaded', year };

  const fileYear = YEAR_FILES[year] ? year : latest;
  const file = YEAR_FILES[fileYear];
  const values = {};
  const sources = {};
  for (const [key, entry] of Object.entries(file)) {
    if (key === 'year') continue;
    values[key] = entry.value;
    sources[key] = entry.source;
  }
  return { status: 'ok', year, projectedFrom: fileYear === year ? null : fileYear, values, sources };
}

export const yearOf = (isoDate) => Number(isoDate.slice(0, 4));

/** The latest year file's values: the rates a setting offers as choices. */
export const latestRules = () => rulesForYear(Infinity).values;

/**
 * The values for the exercise's year, which set the withholding rates a
 * setting's words name ("Flat 22% supplemental"). With no exercise planned,
 * or one in a year before the earliest file, the latest file's.
 */
export function rulesForExercise(state) {
  const { enabled, date } = state.plan.exercise;
  const r = enabled && isIsoDate(date) ? rulesForYear(yearOf(date)) : null;
  return r?.status === 'ok' ? r.values : latestRules();
}
