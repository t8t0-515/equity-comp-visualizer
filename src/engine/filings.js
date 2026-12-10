// Filings (CLAUDE.md 7.5, 7.2.8–7.2.11). Pure.

import { addBusinessDays, addCalendarDays, addCalendarMonths } from '../lib/dates.js';
import { isFederalHoliday } from '../rules/holidays.js';
import { coolingOffRule, filingRules, grantTimingRule, periodicReportDays, proxyRule } from '../rules/filingRules.js';

const pad = (n) => String(n).padStart(2, '0');
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysInMonth = (y, m) => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
const clampDay = (y, m, d) => `${y}-${pad(m)}-${pad(Math.min(d, daysInMonth(y, m)))}`;

/**
 * Quarterly blackouts: closed from the close day of each fiscal quarter's last
 * month through the closed-through day of the next month, inclusive (7.2.8).
 * Returns windows overlapping [from, to].
 */
export function blackoutWindows({ fiscalYearEnd, closeDay, closedThroughDay, from, to }) {
  const fyeMonth = Number(fiscalYearEnd.slice(0, 2));
  const windows = [];
  for (let y = Number(from.slice(0, 4)) - 1; y <= Number(to.slice(0, 4)); y += 1) {
    for (let m = 1; m <= 12; m += 1) {
      if ((m - fyeMonth + 12) % 3 !== 0) continue;
      const nextY = m === 12 ? y + 1 : y;
      const nextM = m === 12 ? 1 : m + 1;
      const start = clampDay(y, m, closeDay);
      const end = clampDay(nextY, nextM, closedThroughDay);
      if (end >= from && start <= to) windows.push({ start, end, reopens: addCalendarDays(end, 1) });
    }
  }
  return windows;
}

export const blackoutOn = (windows, date) => windows.find((w) => w.start <= date && date <= w.end) ?? null;

/**
 * The 10-Q or 10-K for the fiscal quarter ending on quarterEnd, with the date
 * it's taken as filed (CLAUDE.md 7.5.5).
 */
function periodicReport(quarterEnd, fiscalYearEnd) {
  const isFiscalYearEnd = quarterEnd.slice(5, 7) === fiscalYearEnd.slice(0, 2);
  const kind = isFiscalYearEnd ? '10-K' : '10-Q';
  return { kind, periodEnd: quarterEnd, filed: addCalendarDays(quarterEnd, isFiscalYearEnd ? periodicReportDays.tenK : periodicReportDays.tenQ) };
}

// The last day of the fiscal quarter that holds a date.
function quarterEndOn(date, fiscalYearEnd) {
  const fyeMonth = Number(fiscalYearEnd.slice(0, 2));
  let y = Number(date.slice(0, 4));
  let m = Number(date.slice(5, 7));
  while ((m - fyeMonth + 12) % 3 !== 0) {
    m += 1;
    if (m > 12) [y, m] = [y + 1, 1];
  }
  return clampDay(y, m, 31);
}

/** The fiscal year end on or after a date. */
export function fiscalYearEndOn(date, fiscalYearEnd) {
  const [m, d] = fiscalYearEnd.split('-').map(Number);
  const y = Number(date.slice(0, 4));
  const end = clampDay(y, m, d);
  return end >= date ? end : clampDay(y + 1, m, d);
}

/**
 * Proxy rows (CLAUDE.md 7.5.6): one per proxy, from the one after the grant's
 * fiscal year through the one after the exercise's (or the last vest's, with
 * no exercise). The first names the Summary Compensation Table, the one after
 * the exercise year the Option Exercises table, and those between the
 * Outstanding Awards table.
 */
export function proxyRows({ grantDate, exerciseDate, lastVestDate, fiscalYearEnd }) {
  const last = fiscalYearEndOn(exerciseDate ?? lastVestDate, fiscalYearEnd);
  const exerciseYearEnd = exerciseDate ? last : null;
  const rows = [];
  for (let end = fiscalYearEndOn(grantDate, fiscalYearEnd), i = 0; end <= last; end = fiscalYearEndOn(addCalendarDays(end, 1), fiscalYearEnd), i += 1) {
    const date = addCalendarDays(end, proxyRule.daysAfterFiscalYearEnd);
    const table = i === 0 ? 'sct' : end === exerciseYearEnd ? 'exercises' : 'outstanding';
    rows.push({ id: `proxy${date.slice(0, 4)}`, date, year: Number(date.slice(0, 4)), fiscalYearEnd: end, table, cite: `${proxyRule.tables[table]}; ${proxyRule.cite}` });
  }
  return rows;
}

/**
 * Item 402(x) (CLAUDE.md 7.5.5): whether the grant falls from 4 business days
 * before to 1 business day after a 10-Q or 10-K. Returns { flagged, report, cite }.
 */
export function grantTimingCheck({ grantDate, fiscalYearEnd, isHoliday = isFederalHoliday }) {
  // Reports filed near the grant cover the quarters ending in the year before it.
  const reports = [];
  for (let end = quarterEndOn(addCalendarMonths(grantDate, -12), fiscalYearEnd); end <= quarterEndOn(grantDate, fiscalYearEnd); end = quarterEndOn(addCalendarDays(end, 1), fiscalYearEnd)) {
    reports.push(periodicReport(end, fiscalYearEnd));
  }
  const near = reports.find(
    (r) =>
      addBusinessDays(r.filed, -grantTimingRule.businessDaysBefore, isHoliday) <= grantDate &&
      grantDate <= addBusinessDays(r.filed, grantTimingRule.businessDaysAfter, isHoliday),
  );
  return { flagged: Boolean(near), report: near ?? null, cite: grantTimingRule.cite };
}

/**
 * 10b5-1 cooling-off (7.2.9): the later of day 90 after adoption, or 2
 * business days after the 10-Q or 10-K for the fiscal quarter of adoption,
 * capped at day 120. Day 1 is the day after adoption. The first permitted
 * trade is the day after it ends. Report dates per CLAUDE.md 7.5.5.
 */
export function coolingOff({ adoptionDate, fiscalYearEnd, isHoliday = isFederalHoliday }) {
  const report = periodicReport(quarterEndOn(adoptionDate, fiscalYearEnd), fiscalYearEnd);
  const afterReport = addBusinessDays(report.filed, coolingOffRule.businessDaysAfterReport, isHoliday);

  const day90 = addCalendarDays(adoptionDate, coolingOffRule.minDays);
  const day120 = addCalendarDays(adoptionDate, coolingOffRule.maxDays);
  const later = afterReport > day90 ? afterReport : day90;
  const through = later > day120 ? day120 : later;
  return {
    adoptionDate,
    report,
    through,
    firstSaleDate: addCalendarDays(through, 1),
    cite: coolingOffRule.cite,
  };
}

/** Insider (Section 16) while employed (7.5.3). */
export function makeInsiderOn({ section16, lastDay }) {
  return (date) => section16 && (!lastDay || date <= lastDay);
}

/** Affiliate while employed and through the Rule 144 lookback (7.2.10). */
export function makeAffiliateOn({ affiliate, lastDay, affiliateUntil }) {
  return (date) => affiliate && (!lastDay || date <= affiliateUntil);
}

/**
 * Blackouts and pre-clearance apply while the holder is an insider, and
 * through the end of any blackout already in progress when employment ends (7.5.3).
 */
export function makeBlackoutAppliesOn({ section16, lastDay, windows }) {
  const until = blackoutsEnd({ lastDay, windows });
  return (date) => section16 && (!until || date <= until);
}

/**
 * The last day blackouts apply after leaving (7.5.3): the last day itself, or
 * the end of a blackout already in progress on it. Null with no last day.
 */
export function blackoutsEnd({ lastDay, windows }) {
  if (!lastDay) return null;
  const inProgress = blackoutOn(windows, lastDay);
  return inProgress ? inProgress.end : lastDay;
}

/** Runs filingRules over the transactions. */
export function filingItems({ tx, insiderOn, affiliateOn, rulesFor }) {
  const ctx = {
    tx,
    insiderOn,
    affiliateOn,
    rulesFor,
    addBusinessDays: (date, n) => addBusinessDays(date, n, isFederalHoliday),
  };
  return filingRules.filter((rule) => rule.applies(ctx)).map((rule) => rule.make(ctx));
}
