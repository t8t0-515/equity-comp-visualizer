// Filings (CLAUDE.md 7.5, 7.2.8–7.2.11). Pure.

import { addBusinessDays, addCalendarDays } from '../lib/dates.js';
import { isFederalHoliday } from '../rules/holidays.js';
import { coolingOffRule, filingRules, periodicReportDays } from '../rules/filingRules.js';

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
 * 10b5-1 cooling-off (7.2.9): the later of day 90 after adoption, or 2
 * business days after the 10-Q or 10-K for the fiscal quarter of adoption,
 * capped at day 120. Day 1 is the day after adoption. The first permitted
 * trade is the day after it ends. Report dates are provisional (open question 12).
 */
export function coolingOff({ adoptionDate, fiscalYearEnd, isHoliday = isFederalHoliday }) {
  const fyeMonth = Number(fiscalYearEnd.slice(0, 2));
  let y = Number(adoptionDate.slice(0, 4));
  let m = Number(adoptionDate.slice(5, 7));
  while ((m - fyeMonth + 12) % 3 !== 0) {
    m += 1;
    if (m > 12) [y, m] = [y + 1, 1];
  }
  const quarterEnd = clampDay(y, m, 31);
  const isFiscalYearEnd = m === fyeMonth;
  const reportFiled = addCalendarDays(quarterEnd, isFiscalYearEnd ? periodicReportDays.tenK : periodicReportDays.tenQ);
  const afterReport = addBusinessDays(reportFiled, coolingOffRule.businessDaysAfterReport, isHoliday);

  const day90 = addCalendarDays(adoptionDate, coolingOffRule.minDays);
  const day120 = addCalendarDays(adoptionDate, coolingOffRule.maxDays);
  const later = afterReport > day90 ? afterReport : day90;
  const through = later > day120 ? day120 : later;
  return {
    adoptionDate,
    report: { kind: isFiscalYearEnd ? '10-K' : '10-Q', periodEnd: quarterEnd, filed: reportFiled, provisional: true },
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
  const inProgress = lastDay ? blackoutOn(windows, lastDay) : null;
  const until = inProgress ? inProgress.end : lastDay;
  return (date) => section16 && (!until || date <= until);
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
