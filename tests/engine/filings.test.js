import { describe, expect, it } from 'vitest';
import {
  blackoutOn,
  blackoutWindows,
  coolingOff,
  filingItems,
  grantTimingCheck,
  makeAffiliateOn,
  blackoutsEnd,
  makeBlackoutAppliesOn,
  makeInsiderOn,
  proxyRows,
} from '../../src/engine/filings.js';
import { addBusinessDays } from '../../src/lib/dates.js';
import { isFederalHoliday } from '../../src/rules/holidays.js';
import { rulesForYear, yearOf } from '../../src/engine/reference.js';

const rulesFor = (date) => rulesForYear(yearOf(date)).values;
const windows = blackoutWindows({ fiscalYearEnd: '12-31', closeDay: 15, closedThroughDay: 25, from: '2026-01-01', to: '2030-12-31' });

const defaultTx = {
  grant: { date: '2026-01-15' },
  exercise: { date: '2028-03-02', shares: 2000 },
  sale: { date: '2029-04-10', shares: 2000, value: 64000 },
  sameDaySale: false,
  conversion: null,
};
const officer = { insiderOn: makeInsiderOn({ section16: true }), affiliateOn: makeAffiliateOn({ affiliate: true }) };

describe('blackoutWindows (CLAUDE.md 7.2.8)', () => {
  it('closes Mar 15 – Apr 25 and reopens Apr 26', () => {
    expect(blackoutOn(windows, '2029-04-10')).toEqual({ start: '2029-03-15', end: '2029-04-25', reopens: '2029-04-26' });
    expect(blackoutOn(windows, '2029-04-26')).toBeNull();
    expect(blackoutOn(windows, '2029-03-14')).toBeNull();
    expect(blackoutOn(windows, '2029-03-15')).not.toBeNull();
    expect(blackoutOn(windows, '2028-03-02')).toBeNull(); // the exercise
  });

  it('spans the year end for the Q4 blackout', () => {
    expect(blackoutOn(windows, '2028-01-10')).toMatchObject({ start: '2027-12-15', end: '2028-01-25' });
  });
});

describe('Form 4 and Form 144 (CLAUDE.md 7.5, section 8)', () => {
  it('gives the default due dates and a Form 144', () => {
    const items = filingItems({ tx: defaultTx, ...officer, rulesFor });
    expect(items.map((i) => [i.id, i.codes?.join('') ?? '', i.due])).toEqual([
      ['form4Grant', 'A', '2026-01-20'],
      ['form4Exercise', 'M', '2028-03-06'],
      ['form4Sale', 'S', '2029-04-12'],
      ['form144', '', '2029-04-10'],
    ]);
  });

  it('moves the sale Form 4 to Apr 30 after the fix', () => {
    const tx = { ...defaultTx, sale: { ...defaultTx.sale, date: '2029-04-26' } };
    expect(filingItems({ tx, ...officer, rulesFor }).find((i) => i.id === 'form4Sale').due).toBe('2029-04-30');
  });

  it('reports a same-day sale as M and S on one Form 4, with no Form 144 at exactly $50,000', () => {
    const tx = { ...defaultTx, sameDaySale: true, sale: { date: '2028-03-02', shares: 2000, value: 50000 } };
    const items = filingItems({ tx, ...officer, rulesFor });
    expect(items.map((i) => i.id)).toEqual(['form4Grant', 'form4ExerciseAndSale']);
    expect(items[1]).toMatchObject({ status: 'ok', codes: ['M', 'S'], due: '2028-03-06' });
  });

  it('needs a Form 144 at $50,001 or 5,001 shares', () => {
    const at = (value, shares = 2000) => filingItems({ tx: { ...defaultTx, sale: { date: '2029-05-01', shares, value } }, ...officer, rulesFor });
    expect(at(50001).some((i) => i.id === 'form144')).toBe(true);
    expect(at(40000, 5001).some((i) => i.id === 'form144')).toBe(true);
    expect(at(40000, 5000).some((i) => i.id === 'form144')).toBe(false);
    expect(at(50000.4).some((i) => i.id === 'form144')).toBe(true); // unrounded (7.2.11)
  });

  it('files code D for options converted in a deal, due Jun 3, 2027', () => {
    const tx = { ...defaultTx, conversion: { date: '2027-06-01' } };
    expect(filingItems({ tx, ...officer, rulesFor }).find((i) => i.id === 'form4Conversion')).toMatchObject({ codes: ['D'], due: '2027-06-03' });
  });

  it('files nothing for someone who is neither an insider nor an affiliate', () => {
    const none = { insiderOn: makeInsiderOn({ section16: false }), affiliateOn: makeAffiliateOn({ affiliate: false }) };
    expect(filingItems({ tx: defaultTx, ...none, rulesFor })).toEqual([]);
  });

  it('stops Form 4s after leaving, but keeps Form 144 through the lookback', () => {
    const left = {
      insiderOn: makeInsiderOn({ section16: true, lastDay: '2027-10-01' }),
      affiliateOn: makeAffiliateOn({ affiliate: true, lastDay: '2027-10-01', affiliateUntil: '2028-01-01' }),
    };
    const tx = { ...defaultTx, exercise: { date: '2027-12-01' }, sale: { date: '2027-12-15', shares: 1666, value: 53312 } };
    expect(filingItems({ tx, ...left, rulesFor }).map((i) => i.id)).toEqual(['form4Grant', 'form144']);
    const later = { ...tx, sale: { ...tx.sale, date: '2029-04-10' } };
    expect(filingItems({ tx: later, ...left, rulesFor }).map((i) => i.id)).toEqual(['form4Grant']);
  });
});

describe('blackouts after leaving (CLAUDE.md 7.5.3)', () => {
  it('apply through the end of a blackout already in progress, then stop', () => {
    const applies = makeBlackoutAppliesOn({ section16: true, lastDay: '2028-03-20', windows });
    expect(applies('2028-04-25')).toBe(true);
    expect(applies('2028-06-20')).toBe(false);
    const notInBlackout = makeBlackoutAppliesOn({ section16: true, lastDay: '2027-10-01', windows });
    expect(notInBlackout('2027-12-20')).toBe(false);
  });
  it('end on the last day, or at the end of the blackout under way on it', () => {
    expect(blackoutsEnd({ lastDay: '2028-03-20', windows })).toBe('2028-04-25');
    expect(blackoutsEnd({ lastDay: '2027-10-01', windows })).toBe('2027-10-25');
    expect(blackoutsEnd({ lastDay: '2027-11-01', windows })).toBe('2027-11-01');
    expect(blackoutsEnd({ lastDay: null, windows })).toBeNull();
  });
});

describe('coolingOff (CLAUDE.md 7.2.9, section 8)', () => {
  it('adopted Dec 8, 2028: through Mar 8, 2029', () => {
    expect(coolingOff({ adoptionDate: '2028-12-08', fiscalYearEnd: '12-31' })).toMatchObject({ through: '2029-03-08', firstSaleDate: '2029-03-09' });
  });

  it('adopted Mar 1, 2029: through May 30, first sale May 31', () => {
    expect(coolingOff({ adoptionDate: '2029-03-01', fiscalYearEnd: '12-31' })).toMatchObject({ through: '2029-05-30', firstSaleDate: '2029-05-31' });
  });

  it('runs to 2 business days after the report when that is later than day 90', () => {
    // Adopted Feb 10, 2029: day 90 = May 11; Q1 10-Q filed May 10 + 2 business days = May 14.
    expect(coolingOff({ adoptionDate: '2029-02-10', fiscalYearEnd: '12-31' }).through).toBe('2029-05-14');
  });

  it('is capped at day 120', () => {
    // Adopted Oct 1, 2028: 10-K for 2028 filed Mar 1, 2029; day 120 = Jan 29, 2029.
    expect(coolingOff({ adoptionDate: '2028-10-01', fiscalYearEnd: '12-31' }).through).toBe('2029-01-29');
  });
});

describe('years before the earliest rule file (CLAUDE.md 7.2.13)', () => {
  it('shows the Form 4 as not modeled, with no due date', () => {
    const rulesForOrNull = (date) => {
      const r = rulesForYear(yearOf(date));
      return r.status === 'ok' ? r.values : null;
    };
    const tx = { ...defaultTx, grant: { date: '2025-06-02' } };
    expect(filingItems({ tx, ...officer, rulesFor: rulesForOrNull })[0]).toMatchObject({ id: 'form4Grant', status: 'notModeled', due: null });
  });
});

describe('proxy rows (CLAUDE.md 7.5.6)', () => {
  it('dates each proxy 120 days after the fiscal year end, from the grant through the exercise', () => {
    expect(proxyRows({ grantDate: '2026-01-15', exerciseDate: '2028-03-02', lastVestDate: '2030-01-15', fiscalYearEnd: '12-31' }).map((r) => [r.date, r.table])).toEqual([
      ['2027-04-30', 'sct'],
      ['2028-04-29', 'outstanding'],
      ['2029-04-30', 'exercises'],
    ]);
  });

  it('follows the fiscal year end', () => {
    // Jun 30 year end: the grant falls in fiscal 2026, the exercise in fiscal 2028.
    expect(proxyRows({ grantDate: '2026-01-15', exerciseDate: '2028-03-02', lastVestDate: '2030-01-15', fiscalYearEnd: '06-30' }).map((r) => [r.date, r.table])).toEqual([
      ['2026-10-28', 'sct'],
      ['2027-10-28', 'outstanding'],
      ['2028-10-28', 'exercises'],
    ]);
  });

  it('names the Summary Compensation Table when the grant and exercise share a year, and runs to the last vest with no exercise', () => {
    expect(proxyRows({ grantDate: '2026-01-15', exerciseDate: '2026-11-02', lastVestDate: '2030-01-15', fiscalYearEnd: '12-31' }).map((r) => r.table)).toEqual(['sct']);
    expect(proxyRows({ grantDate: '2026-01-15', exerciseDate: null, lastVestDate: '2030-01-15', fiscalYearEnd: '12-31' }).map((r) => r.year)).toEqual([2027, 2028, 2029, 2030, 2031]);
  });
});

describe('Item 402(x) grant timing (CLAUDE.md 7.5.5)', () => {
  // The 10-K for 2025 is taken as filed Sunday, Mar 1, 2026 (60 days).
  it('flags a grant from 4 business days before to 1 after a 10-K', () => {
    expect(grantTimingCheck({ grantDate: '2026-02-24', fiscalYearEnd: '12-31' }).flagged).toBe(true); // Tue, 4 business days before
    expect(grantTimingCheck({ grantDate: '2026-02-23', fiscalYearEnd: '12-31' }).flagged).toBe(false);
    expect(grantTimingCheck({ grantDate: '2026-03-02', fiscalYearEnd: '12-31' })).toMatchObject({ flagged: true, report: { kind: '10-K', periodEnd: '2025-12-31', filed: '2026-03-01' } });
    expect(grantTimingCheck({ grantDate: '2026-03-03', fiscalYearEnd: '12-31' }).flagged).toBe(false);
  });

  it('checks 10-Qs too, and clears the default grant', () => {
    // Q1 2026 10-Q: Mar 31 + 40 days = May 10, 2026.
    expect(grantTimingCheck({ grantDate: '2026-05-11', fiscalYearEnd: '12-31' }).report).toMatchObject({ kind: '10-Q', filed: '2026-05-10' });
    expect(grantTimingCheck({ grantDate: '2026-01-15', fiscalYearEnd: '12-31' })).toEqual({ flagged: false, report: null, cite: 'Regulation S-K Item 402(x)(1)' });
  });
});

describe('business days back (lib/dates.js)', () => {
  it('counts back over weekends and holidays', () => {
    expect(addBusinessDays('2026-01-20', -1, isFederalHoliday)).toBe('2026-01-16'); // over MLK Day
    expect(addBusinessDays('2026-03-01', -4, isFederalHoliday)).toBe('2026-02-24');
  });
});
