import { describe, expect, it } from 'vitest';
import { federalHolidays, holidayRules, isFederalHoliday } from '../../src/rules/holidays.js';

function weekdayOf(iso) {
  // UTC is safe here: only the weekday of a calendar date is read.
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

describe('federalHolidays', () => {
  it('lists the 2026 observed holidays', () => {
    expect(federalHolidays(2026)).toEqual([
      '2026-01-01',
      '2026-01-19', // MLK Day (CLAUDE.md 7.2.6)
      '2026-02-16',
      '2026-05-25',
      '2026-06-19',
      '2026-07-03', // Jul 4 is a Saturday
      '2026-09-07',
      '2026-10-12',
      '2026-11-11',
      '2026-11-26',
      '2026-12-25',
    ]);
  });

  it('moves a Saturday holiday to Friday and a Sunday holiday to Monday', () => {
    const y2027 = federalHolidays(2027);
    expect(y2027).toContain('2027-06-18'); // Juneteenth, Saturday
    expect(y2027).toContain('2027-07-05'); // Independence Day, Sunday
    expect(y2027).toContain('2027-12-24'); // Christmas, Saturday
  });

  it('puts a Saturday New Year in the year before', () => {
    expect(federalHolidays(2027)).toContain('2027-12-31'); // Jan 1, 2028 is a Saturday
    expect(federalHolidays(2028)).not.toContain('2028-01-01');
    expect(federalHolidays(2028)).not.toContain('2027-12-31');
  });

  it('never lands an observed holiday on a weekend', () => {
    for (let year = 2020; year <= 2060; year += 1) {
      for (const iso of federalHolidays(year)) {
        expect([0, 6]).not.toContain(weekdayOf(iso));
      }
    }
  });

  it('has eleven holidays a year, each rule with a source', () => {
    expect(holidayRules).toHaveLength(11);
    for (const rule of holidayRules) expect(rule.source).toBeTruthy();
    // 2027 has 11 of its own plus the Dec 31 observance of 2028's New Year.
    expect(federalHolidays(2027)).toHaveLength(12);
    expect(federalHolidays(2028)).toHaveLength(10);
  });

  it('answers isFederalHoliday', () => {
    expect(isFederalHoliday('2026-01-19')).toBe(true);
    expect(isFederalHoliday('2026-01-20')).toBe(false);
  });
});
