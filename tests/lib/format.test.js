import { describe, expect, it } from 'vitest';
import {
  date,
  dateShort,
  formatGroupOf,
  formatValue,
  formatValues,
  money,
  money2,
  monthYear,
  ordinal,
  percent,
  shares,
} from '../../src/lib/format.js';

describe('format', () => {
  it('shows money as whole dollars with comma grouping (CLAUDE.md 7.1.5)', () => {
    expect(money(30000)).toBe('$30,000');
    expect(money(8895)).toBe('$8,895');
    expect(money(0)).toBe('$0');
    expect(money(-20000)).toBe('−$20,000');
  });

  it('rounds only for display, half up: $50,000.40 shows as $50,000 (CLAUDE.md 7.2.11)', () => {
    expect(money(50000.4)).toBe('$50,000');
    expect(money(50000.5)).toBe('$50,001');
  });

  it('shows per-share prices to the cent', () => {
    expect(money2(10)).toBe('$10.00');
    expect(money2(4.55)).toBe('$4.55');
    expect(money2(47.62)).toBe('$47.62');
  });

  it('groups share counts', () => {
    expect(shares(2000)).toBe('2,000');
    expect(shares(10000000)).toBe('10,000,000');
    expect(shares(83)).toBe('83');
  });

  it('formats calendar dates without a time zone shift (CLAUDE.md 7.2.1)', () => {
    expect(date('2028-03-02')).toBe('Mar 2, 2028');
    expect(date('2026-01-01')).toBe('Jan 1, 2026');
    expect(date('2027-12-31')).toBe('Dec 31, 2027');
    expect(dateShort('2029-04-25')).toBe('Apr 25');
    expect(monthYear('2027-10-01')).toBe('Oct 2027');
  });

  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 15, 21, 22, 25, 31].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '15th', '21st', '22nd', '25th', '31st',
    ]);
  });

  it('shows a rate as entered, with no trailing zeros', () => {
    expect(percent(0.22)).toBe('22%');
    expect(percent(0.062)).toBe('6.2%');
    expect(percent(0.0145)).toBe('1.45%');
    expect(percent(0.25)).toBe('25%');
  });

  it('formats by placeholder name, from content._placeholders', () => {
    expect(formatGroupOf('strike')).toBe('money2');
    expect(formatValue('strike', 10)).toBe('$10.00');
    expect(formatValue('spread', 30000)).toBe('$30,000');
    expect(formatValue('grantDate', '2026-01-15')).toBe('Jan 15, 2026');
    expect(formatValue('closeDay', 15)).toBe('15th');
    expect(formatValues({ options: 4000, strike: 10 })).toEqual({ options: '4,000', strike: '$10.00' });
  });

  it('refuses a name that isn\'t registered, and a missing value', () => {
    expect(() => formatValue('notAPlaceholder', 1)).toThrow(/isn't registered/);
    expect(() => formatValue('strike', undefined)).toThrow(/No value/);
  });
});
