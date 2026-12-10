import { describe, expect, it } from 'vitest';
import { defaults } from '../../src/state/defaults.js';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { vestedOn, vestingSchedule } from '../../src/engine/vesting.js';
import {
  baselineCurve,
  daysBetween,
  exerciseAccounting,
  expenseByQuarter,
  expiryWriteOff,
  fiscalQuarters,
  forfeitureReversal,
} from '../../src/engine/accounting.js';
import { addCalendarDays } from '../../src/lib/dates.js';
import { dollars } from '../../src/lib/money.js';

const schedule = vestingSchedule(defaults);
const base = { grantDate: '2026-01-15', schedule, perOption: 4.55 };
const straight = baselineCurve({ ...base, attribution: 'straight' });
const graded = baselineCurve({ ...base, attribution: 'graded' });
const quarters = fiscalQuarters('12-31', '2026-01-15', '2030-01-14');

describe('fiscalQuarters', () => {
  it('covers 17 calendar quarters for a Jan 15 grant with 4-year vesting', () => {
    expect(quarters).toHaveLength(17);
    expect(quarters[0]).toEqual({ id: '2026Q1', fiscalYear: 2026, quarter: 1, start: '2026-01-01', end: '2026-03-31' });
    expect(quarters.at(-1).id).toBe('2030Q1');
  });

  it('labels quarters by the fiscal year they end in', () => {
    const june = fiscalQuarters('06-30', '2026-01-15', '2026-12-31');
    expect(june.map((q) => q.id)).toEqual(['2026Q3', '2026Q4', '2027Q1', '2027Q2']);
    expect(june[0]).toMatchObject({ start: '2026-01-01', end: '2026-03-31' });
    const sept = fiscalQuarters('09-30', '2026-01-15', '2026-06-30');
    expect(sept.map((q) => q.id)).toEqual(['2026Q2', '2026Q3']);
  });
});

describe('straight-line expense (CLAUDE.md 7.6.3, section 8)', () => {
  const rows = expenseByQuarter({ curve: straight, quarters, corporateRate: 0.21 });
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));

  it('uses a 1,461-day service period', () => {
    expect(daysBetween('2026-01-15', '2030-01-15')).toBe(1461);
  });

  it('matches the quarterly figures', () => {
    expect(byId['2026Q1'].expense).toBe(947);
    expect(byId['2027Q2'].expense).toBe(1133);
    expect(byId['2027Q4'].expense).toBe(1146);
    expect(byId['2030Q1'].expense).toBe(174);
  });

  it('sums to exactly options × fair value', () => {
    expect(rows.reduce((s, r) => s + r.expense, 0)).toBe(18200);
    expect(rows.at(-1).balance).toBe(18200);
  });

  it('books $241 of deferred tax in Q4 2027', () => {
    expect(byId['2027Q4'].deferredTax).toBe(241);
  });

  it('gives $4,372 of 2026 expense (editor screen 6)', () => {
    const y2026 = rows.filter((r) => r.fiscalYear === 2026).reduce((s, r) => s + r.expense, 0);
    expect(y2026).toBe(4372);
  });
});

describe('straight-line floor (CLAUDE.md 7.6.4)', () => {
  it('recognizes the vested value on Mar 15, 2027', () => {
    expect(18200 * (424 / 1461)).toBeCloseTo(5281.86, 2);
    expect(straight('2027-03-15')).toBeCloseTo(5305.3, 6);
  });

  it('applies on 44 days, by up to $23, never on a quarter-end', () => {
    let days = 0;
    let max = 0;
    const quarterStarts = new Set(quarters.map((q) => addCalendarDays(q.end, 1)));
    for (let d = '2026-01-16'; d <= '2030-01-15'; d = addCalendarDays(d, 1)) {
      const sl = 18200 * Math.min(1, daysBetween('2026-01-15', d) / 1461);
      const gap = straight(d) - sl;
      if (gap > 1e-9) {
        days += 1;
        max = Math.max(max, gap);
        expect(quarterStarts.has(d)).toBe(false);
      }
    }
    expect(days).toBe(44);
    expect(dollars(max)).toBeLessThanOrEqual(23);
  });
});

describe('graded attribution (CLAUDE.md 7.6.5)', () => {
  it('books $1,258 in Q2 2027 and $18,200 in total', () => {
    const rows = expenseByQuarter({ curve: graded, quarters, corporateRate: 0.21 });
    expect(rows.find((r) => r.id === '2027Q2').expense).toBe(1258);
    expect(rows.reduce((s, r) => s + r.expense, 0)).toBe(18200);
  });
});

describe('termination Oct 1, 2027, forfeitures as they occur (CLAUDE.md 7.6.7)', () => {
  const r = forfeitureReversal({ curve: straight, terminationDate: '2027-10-01', keptOptions: 1666, perOption: 4.55, corporateRate: 0.21 });

  it('reverses $193 and $40 of deferred tax', () => {
    expect(r).toMatchObject({ booked: 7773, vestedValue: 7580, reversal: 193, dtaBefore: 1632, dtaAfter: 1592, deferredTaxReversal: 40 });
  });

  it('writes off $1,592 if the vested options expire, with no expense reversal', () => {
    expect(expiryWriteOff({ date: '2027-12-30', dtaBalance: r.dtaAfter })).toMatchObject({ dtaWriteOff: 1592, expenseReversal: 0 });
  });
});

describe('the rule a reversal cites, by forfeiture policy (CLAUDE.md 7.6.12 and 7.6.13)', () => {
  const terminated = (changes) =>
    compute(applyChanges(defaults, { events: [{ id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' }], ...changes })).accounting.reversal;

  it('cites forfeitures as they occur by default', () => {
    expect(terminated({}).cite).toBe('ASC 718-10 (forfeitures as they occur)');
  });

  it("cites the true-up under an estimate, US GAAP's or IFRS 2's", () => {
    expect(terminated({ 'settings.accounting.forfeitures': 'estimate' }).cite).toBe('ASC 718-10-35-3 (estimated forfeitures, trued up to actual)');
    expect(terminated({ 'settings.accounting.standard': 'ifrs2' }).cite).toBe('IFRS 2.20 (estimated forfeitures, trued up to actual)');
  });
});

describe('change in control Jun 1, 2027 (CLAUDE.md 7.6.11)', () => {
  it('has booked $6,254 before closing', () => {
    expect(dollars(straight('2027-06-01'))).toBe(6254);
  });
});

describe('exerciseAccounting (CLAUDE.md 7.6.9)', () => {
  it('matches the default exercise entries', () => {
    const r = exerciseAccounting({ shares: 2000, perOption: 4.55, exerciseCost: 20000, deduction: 30000, corporateRate: 0.21, standard: 'usgaap' });
    expect(r.bookExpense).toBe(9100);
    expect(r.excessTaxBenefit).toBe(4389);
    expect(r.entries).toEqual({
      equity: { debit: { cash: 20000, apicStockOptions: 9100 }, credit: { commonStockAndApic: 29100 } },
      tax: { debit: { incomeTaxesPayable: 6300 }, credit: { deferredTaxAsset: 1911, incomeTaxExpense: 4389 } },
    });
  });

  it('gives a $3,656 excess for 1,666 options exercised Dec 1, 2027', () => {
    const r = exerciseAccounting({ shares: 1666, perOption: 4.55, exerciseCost: 16660, deduction: 24990, corporateRate: 0.21, standard: 'usgaap' });
    expect(r.excessTaxBenefit).toBe(3656);
  });

  it('sends the excess to equity under IFRS 2, and flags a shortfall', () => {
    expect(exerciseAccounting({ shares: 2000, perOption: 4.55, exerciseCost: 20000, deduction: 30000, corporateRate: 0.21, standard: 'ifrs2' }).excessTo).toBe('equity');
    expect(exerciseAccounting({ shares: 2000, perOption: 4.55, exerciseCost: 20000, deduction: 2000, corporateRate: 0.21, standard: 'usgaap' }).kind).toBe('shortfall');
  });
});

describe('forfeitures estimated, IFRS 2 at 5% (CLAUDE.md 7.6.12)', () => {
  const estimated = baselineCurve({ ...base, attribution: 'graded', forfeitureRate: 0.05 });
  const rows = expenseByQuarter({ curve: estimated, quarters, corporateRate: 0.21 });
  const year = (y) => rows.filter((r) => r.fiscalYear === y).reduce((s, r) => s + r.expense, 0);

  it('books $9,460 in 2026, against $10,310 graded with no estimate', () => {
    expect(year(2026)).toBe(9460);
    const plain = expenseByQuarter({ curve: graded, quarters, corporateRate: 0.21 });
    expect(plain.filter((r) => r.fiscalYear === 2026).reduce((s, r) => s + r.expense, 0)).toBe(10310);
  });

  it('scales the cliff tranche by 0.95^(365/365) until it vests', () => {
    // At the start of Jan 14, 2027 the cliff tranche is 364/365 through its period.
    const cliffOnly = { ...schedule, tranches: [schedule.tranches[0]] };
    const c = baselineCurve({ ...base, schedule: cliffOnly, attribution: 'graded', forfeitureRate: 0.05 });
    expect(c('2027-01-14')).toBeCloseTo(4550 * 0.95 * (364 / 365), 9);
  });

  it('trues the cliff tranche up to its full cost on the vest date', () => {
    const cliffOnly = { ...schedule, tranches: [schedule.tranches[0]] };
    const c = baselineCurve({ ...base, schedule: cliffOnly, attribution: 'graded', forfeitureRate: 0.05 });
    expect(c('2027-01-15')).toBe(4550);
  });

  it('ends at exactly options × fair value when nothing is forfeited', () => {
    expect(rows.reduce((s, r) => s + r.expense, 0)).toBe(18200);
    expect(estimated('2030-01-15')).toBeCloseTo(18200, 6);
  });

  it('never falls below the vested value', () => {
    for (let d = '2026-01-16'; d <= '2030-01-15'; d = addCalendarDays(d, 1)) {
      expect(estimated(d) + 1e-9).toBeGreaterThanOrEqual(vestedOn(schedule, d) * 4.55);
    }
  });

});

describe('straight-line with a 5% estimate, US GAAP (CLAUDE.md 7.6.13)', () => {
  const estimated = baselineCurve({ ...base, attribution: 'straight', forfeitureRate: 0.05 });
  const rows = expenseByQuarter({ curve: estimated, quarters, corporateRate: 0.21 });
  const year = (y) => rows.filter((r) => r.fiscalYear === y).reduce((s, r) => s + r.expense, 0);
  // The award's expected cost before any tranche vests: each tranche × 0.95^(days ÷ 365).
  const expected = schedule.tranches.reduce((s, t) => s + t.shares * 4.55 * 0.95 ** (daysBetween('2026-01-15', t.date) / 365), 0);

  it("recognizes the award's expected cost straight-line before the first vest", () => {
    expect(estimated('2026-04-01')).toBeCloseTo((expected * 76) / 1461, 9);
    expect(year(2026)).toBe(3920);
  });

  it('applies the floor: on the cliff date the vested value wins', () => {
    expect(estimated('2027-01-14')).toBeCloseTo((expected * 364) / 1461, 9);
    expect(estimated('2027-01-15')).toBe(4550);
    expect(estimated('2027-03-15')).toBeCloseTo(5305.3, 9);
  });

  it('never falls below the vested value, and ends at exactly options × fair value', () => {
    for (let d = '2026-01-16'; d <= '2030-01-15'; d = addCalendarDays(d, 1)) {
      expect(estimated(d) + 1e-9).toBeGreaterThanOrEqual(vestedOn(schedule, d) * 4.55);
    }
    expect(rows.reduce((s, r) => s + r.expense, 0)).toBe(18200);
    expect(rows.at(-1).dtaBalance).toBe(3822);
  });

  it('is below straight-line without an estimate, and equals it once everything vests', () => {
    for (const d of ['2026-06-30', '2028-06-30', '2029-12-31']) expect(estimated(d)).toBeLessThanOrEqual(straight(d) + 1e-9);
    expect(estimated('2030-01-15')).toBeCloseTo(straight('2030-01-15'), 9);
  });
});
