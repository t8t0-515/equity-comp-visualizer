import { describe, expect, it } from 'vitest';
import { addBusinessDays, addCalendarDays, daysBetween, isIsoDate, monthsAndDays, onOrNextBusinessDay } from '../../src/lib/dates.js';
import { isFederalHoliday } from '../../src/rules/holidays.js';

describe('isIsoDate (CLAUDE.md 7.2.1)', () => {
  it('accepts real calendar dates written YYYY-MM-DD', () => {
    expect(isIsoDate('2026-01-15')).toBe(true);
    expect(isIsoDate('2028-02-29')).toBe(true);
  });

  it('refuses anything else', () => {
    for (const x of ['2027-02-29', '2026-13-01', '2026-1-15', 'Mar 2, 2028', '', null, undefined, 20260115]) {
      expect(isIsoDate(x)).toBe(false);
    }
  });
});

describe('addCalendarDays (CLAUDE.md 7.2.2)', () => {
  it('adds calendar days', () => {
    expect(addCalendarDays('2027-10-01', 90)).toBe('2027-12-30');
    expect(addCalendarDays('2027-09-01', 90)).toBe('2027-11-30');
    expect(addCalendarDays('2028-08-01', 90)).toBe('2028-10-30');
  });
});

describe('addBusinessDays: Form 4 due dates (CLAUDE.md 7.2.6, section 8)', () => {
  const due = (d) => addBusinessDays(d, 2, isFederalHoliday);

  it('skips MLK Day for the grant', () => {
    expect(due('2026-01-15')).toBe('2026-01-20');
  });

  it('matches the section 8 due dates', () => {
    expect(due('2028-03-02')).toBe('2028-03-06');
    expect(due('2029-04-10')).toBe('2029-04-12');
    expect(due('2029-04-26')).toBe('2029-04-30'); // after the blackout fix
    expect(due('2027-06-01')).toBe('2027-06-03'); // change in control, code D
  });

  it('counts the next business day as day 1 for a weekend or holiday transaction', () => {
    expect(due('2026-01-31')).toBe('2026-02-03'); // Saturday → Tuesday
    expect(due('2026-01-19')).toBe('2026-01-21'); // MLK Day → Wednesday
  });

  it('crosses a weekend holiday observed on Monday', () => {
    // Jul 4, 2027 is a Sunday, observed Monday Jul 5.
    expect(due('2027-07-01')).toBe('2027-07-06');
  });
});

describe('onOrNextBusinessDay: holder tax forms (CLAUDE.md 7.2.7)', () => {
  const next = (d) => onOrNextBusinessDay(d, isFederalHoliday);

  it('keeps a business day as is', () => {
    expect(next('2029-01-31')).toBe('2029-01-31'); // W-2, section 8
    expect(next('2030-02-15')).toBe('2030-02-15'); // 1099-B, section 8
    expect(next('2028-01-31')).toBe('2028-01-31'); // W-2 for 2027
  });

  it('moves a weekend or holiday to the next business day', () => {
    expect(next('2027-01-31')).toBe('2027-02-01'); // Sunday
    expect(next('2027-02-15')).toBe('2027-02-16'); // Washington's Birthday
  });
});

describe('monthsAndDays', () => {
  it('counts whole calendar months, then the days left', () => {
    expect(monthsAndDays('2028-03-02', '2029-04-10')).toEqual({ months: 13, days: 8 });
    expect(monthsAndDays('2028-03-02', '2028-11-01')).toEqual({ months: 7, days: 30 });
    expect(monthsAndDays('2027-01-31', '2027-02-28')).toEqual({ months: 1, days: 0 });
    expect(monthsAndDays('2027-01-31', '2027-03-01')).toEqual({ months: 1, days: 1 });
    expect(daysBetween('2028-03-02', '2028-03-03')).toBe(1);
  });
});
