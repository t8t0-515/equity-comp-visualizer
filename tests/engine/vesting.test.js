import { describe, expect, it } from 'vitest';
import { defaults } from '../../src/state/defaults.js';
import { expirationDate, vestedOn, vestingSchedule } from '../../src/engine/vesting.js';

const withVesting = (vesting, grant = {}) => ({
  ...defaults,
  grant: { ...defaults.grant, ...grant },
  vesting: { ...defaults.vesting, ...vesting },
});

describe('expirationDate', () => {
  it('adds the term to the grant date', () => {
    expect(expirationDate(defaults.grant)).toBe('2036-01-15');
    expect(expirationDate({ date: '2028-02-29', termYears: 7 })).toBe('2035-02-28');
  });
});

describe('vestingSchedule: default 4 years, 1-year cliff, monthly', () => {
  const schedule = vestingSchedule(defaults);

  it('vests 1,000 at the cliff on Jan 15, 2027', () => {
    expect(schedule.tranches[0]).toEqual({ date: '2027-01-15', month: 12, shares: 1000, cumulative: 1000 });
  });

  it('then vests 83 or 84 a month through Jan 15, 2030', () => {
    const monthly = schedule.tranches.slice(1);
    expect(monthly).toHaveLength(36);
    expect(new Set(monthly.map((t) => t.shares))).toEqual(new Set([83, 84]));
    expect(monthly[0].date).toBe('2027-02-15');
    expect(monthly.at(-1)).toMatchObject({ date: '2030-01-15', cumulative: 4000 });
  });

  it('sums to the grant', () => {
    expect(schedule.tranches.reduce((sum, t) => sum + t.shares, 0)).toBe(4000);
  });
});

describe('vestedOn (a vest is in hand from the start of its date)', () => {
  const schedule = vestingSchedule(defaults);

  it('matches section 8', () => {
    expect(vestedOn(schedule, '2028-03-02')).toBe(2083); // exercise date
    expect(vestedOn(schedule, '2027-10-01')).toBe(1666); // termination
    expect(vestedOn(schedule, '2027-09-01')).toBe(1583); // let go after the deal
    expect(vestedOn(schedule, '2028-08-01')).toBe(2500); // let go after the window
  });

  it('counts a vest on its own date, and nothing before the cliff', () => {
    expect(vestedOn(schedule, '2027-01-15')).toBe(1000);
    expect(vestedOn(schedule, '2027-01-14')).toBe(0);
    expect(vestedOn(schedule, '2027-03-15')).toBe(1166); // floor check date
  });
});

describe('vestingSchedule: other shapes', () => {
  it('clamps monthly vests to month end for a Jan 31 grant', () => {
    const { tranches } = vestingSchedule(withVesting({ cliffMonths: 0 }, { date: '2026-01-31' }));
    expect(tranches.slice(0, 3).map((t) => t.date)).toEqual(['2026-02-28', '2026-03-31', '2026-04-30']);
  });

  it('with a 0-month cliff vests every period from the first month', () => {
    const { tranches } = vestingSchedule(withVesting({ cliffMonths: 0 }));
    expect(tranches).toHaveLength(48);
    expect(tranches[0]).toMatchObject({ date: '2026-02-15', shares: 83 });
  });

  it('vests quarterly', () => {
    const { tranches } = vestingSchedule(withVesting({ frequency: 'quarter' }));
    expect(tranches.map((t) => t.month)).toEqual([12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42, 45, 48]);
    expect(tranches[1]).toMatchObject({ date: '2027-04-15', shares: 250 });
  });

  it('vests everything at the end of the length when all at once', () => {
    const { tranches } = vestingSchedule(withVesting({ schedule: 'allAtOnce' }));
    expect(tranches).toEqual([{ date: '2030-01-15', month: 48, shares: 4000, cumulative: 4000 }]);
  });

  it('moves vest dates, not the grant, when vesting starts earlier', () => {
    const { tranches } = vestingSchedule(withVesting({ start: '2025-10-01' }));
    expect(tranches[0]).toMatchObject({ date: '2026-10-01', shares: 1000 });
  });

  it('reports unsettled choices as not modeled instead of guessing', () => {
    expect(vestingSchedule(withVesting({ cliffPercent: 0.3 }))).toEqual({ status: 'notModeled', reason: 'cliffPercent' });
    expect(vestingSchedule(withVesting({ rounding: 'roundEachSettleLast' })).status).toBe('notModeled');
  });
});
