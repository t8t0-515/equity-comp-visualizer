import { describe, expect, it } from 'vitest';
import { defaults } from '../../src/state/defaults.js';
import { applyChanges } from '../../src/state/changes.js';
import { compute } from '../../src/engine/compute.js';

const run = (changes, events = []) => compute({ ...applyChanges(defaults, changes), events });
const ids = (r, level) => r.findings.filter((f) => f.level === level).map((f) => f.id);

const deepFreeze = (o) => {
  Object.values(o).forEach((v) => v && typeof v === 'object' && deepFreeze(v));
  return Object.freeze(o);
};

describe('purity (CLAUDE.md section 4)', () => {
  it('gives the same results for the same state and never mutates it', () => {
    const frozen = deepFreeze(structuredClone(defaults));
    expect(compute(frozen)).toEqual(compute(structuredClone(defaults)));
  });

  it('returns plain data', () => {
    expect(JSON.parse(JSON.stringify(compute(defaults)))).toEqual(compute(defaults));
  });
});

describe('default findings', () => {
  it('has one conflict and a withholding-gap notice, but no warning banner (CLAUDE.md 7.9)', () => {
    const r = compute(defaults);
    expect(ids(r, 'conflict')).toEqual(['saleInBlackout']);
    expect(ids(r, 'warning')).toEqual([]);
    expect(ids(r, 'notice')).toEqual(['withholdingGap']);
  });

  it('labels later years as projected from 2026', () => {
    expect(compute(defaults).reference.projected.map((p) => [p.item, p.projectedFrom])).toEqual([
      ['exercise', 2026],
      ['sale', 2026],
    ]);
    expect(compute(defaults).tax.projectedFrom).toBe(2026);
  });
});

describe('stage 2: input errors stop the pipeline and show no numbers', () => {
  const only = (r) => {
    expect(r.status).toBe('inputError');
    expect(r.tax).toBeUndefined();
    return ids(r, 'inputError');
  };

  it('flags too many shares exercised, with a fix', () => {
    const r = run({ 'plan.exercise.shares': 2100 });
    expect(only(r)).toEqual(['tooManyExercised']);
    expect(r.findings[0]).toMatchObject({ values: { vested: 2083 }, fix: { change: { 'plan.exercise.shares': 2083 } } });
  });

  it('flags an exercise before anything vests', () => {
    expect(only(run({ 'plan.exercise.date': '2026-06-01' }))).toEqual(['nothingVested']);
  });

  it('flags dates outside the grant life', () => {
    expect(only(run({ 'plan.exercise.date': '2036-02-01' }))).toContain('outsideGrantLife');
    expect(only(run({}, [{ id: 'e1', type: 'termination', date: '2025-12-01', reason: 'withoutCause' }]))).toEqual(['outsideGrantLife']);
  });

  it('flags a sale before the exercise and selling more than held', () => {
    expect(only(run({ 'plan.sale.date': '2028-01-01' }))).toEqual(['saleBeforeExercise']);
    expect(only(run({ 'plan.sale.allExercised': false, 'plan.sale.shares': 2001 }))).toEqual(['tooManySold']);
  });

  it('flags a date that isn\'t a full calendar date, in any date field', () => {
    for (const [path, value] of [
      ['grant.date', ''],
      ['vesting.start', '2026-02-30'],
      ['plan.exercise.date', 'Mar 2'],
      ['plan.sale.date', '2029-4-10'],
    ]) {
      const r = run({ [path]: value });
      expect(only(r)).toEqual(['notADate']);
      expect(r.findings[0].items).toEqual([path]);
    }
    expect(only(run({}, [{ id: 'e1', type: 'termination', date: '', reason: 'withoutCause' }]))).toEqual(['notADate']);
  });

  it('skips the date checks for an exercise or sale that is off', () => {
    expect(run({ 'plan.sale.enabled': false, 'plan.sale.date': '' }).status).toBe('ok');
    expect(run({ 'vesting.start': null }).status).toBe('ok');
  });

  it('treats the sale as off while no exercise is planned, keeping its settings', () => {
    // The Scenario tab hides the sale then, so nothing may be reported on it.
    expect(run({ 'plan.exercise.enabled': false }).status).toBe('ok');
    expect(run({ 'plan.exercise.enabled': false, 'plan.sale.shares': 'abc', 'plan.sale.date': '' }).status).toBe('ok');
    const r = run({ 'plan.exercise.enabled': false });
    expect(r.tx.sale).toBeNull();
  });

  it('checks the section 6 limits', () => {
    expect(only(run({ 'grant.options': 0 }))).toContain('outOfRange');
    expect(only(run({ 'grant.options': 4000.5 }))).toContain('wholeNumber');
    expect(only(run({ 'settings.accounting.volatility': 2 }))).toEqual(['outOfRange']);
    expect(only(run({ 'grant.strike': 0 }))).toEqual(['mustBePositive']);
  });

  it('takes a state rate from 0% to 15%, or none (open question 49)', () => {
    expect(run({ 'settings.tax.participant.stateRate': null }).status).toBe('ok');
    expect(run({ 'settings.tax.participant.stateRate': 0.15 }).status).toBe('ok');
    expect(only(run({ 'settings.tax.participant.stateRate': 0.151 }))).toEqual(['outOfRange']);
    expect(only(run({ 'settings.tax.participant.stateRate': '5x' }))).toEqual(['outOfRange']);
  });
});

describe('the sale follows the exercise (CLAUDE.md 7.11.1)', () => {
  it('sells every share exercised by default, and never stores the number', () => {
    const state = applyChanges(defaults, { 'plan.exercise.shares': 1500 });
    const r = compute(state);
    expect(r.status).toBe('ok');
    expect(r.tx.sale).toMatchObject({ shares: 1500, value: 48000 });
    expect(state.plan.sale.shares).toBe(2000);
  });

  it("uses the reader's own number once it's off, and checks it only then", () => {
    expect(run({ 'plan.sale.allExercised': false, 'plan.sale.shares': 1200 }).tx.sale.shares).toBe(1200);
    expect(run({ 'plan.sale.shares': 2001 }).status).toBe('ok');
    expect(run({ 'plan.sale.shares': 'abc' }).status).toBe('ok');
    expect(ids(run({ 'plan.sale.allExercised': false, 'plan.sale.shares': 'abc' }), 'inputError')).toEqual(['wholeNumber']);
  });

  it('is forced on by a same-day sale, leaving the setting as it was', () => {
    const state = applyChanges(defaults, {
      'plan.exercise.method': 'sameDaySale',
      'plan.sale.date': '2028-03-02',
      'plan.sale.price': 25,
      'plan.sale.allExercised': false,
      'plan.sale.shares': 5000,
    });
    const r = compute(state);
    expect(r.status).toBe('ok');
    expect(r.tx.sale).toMatchObject({ shares: 2000, value: 50000 });
    expect(state.plan.sale.allExercised).toBe(false);
  });

  it('sells a same-day sale on the exercise date at the FMV at exercise, whatever the sale fields hold', () => {
    const state = applyChanges(defaults, { 'plan.exercise.method': 'sameDaySale' });
    const r = compute(state);
    expect(r.status).toBe('ok');
    expect(r.tx.sale).toMatchObject({ date: '2028-03-02', price: 25, shares: 2000, value: 50000 });
    expect(ids(r, 'notModeled')).toEqual([]);
    // The sale's own date and price are kept, and not checked while unused.
    expect(state.plan.sale).toMatchObject({ date: '2029-04-10', price: 32 });
    expect(run({ 'plan.exercise.method': 'sameDaySale', 'plan.sale.date': '', 'plan.sale.price': 0 }).status).toBe('ok');
  });
});

describe('stage 3: locks', () => {
  it('forces graded and an estimate under IFRS 2 without changing state', () => {
    const state = applyChanges(defaults, { 'settings.accounting.standard': 'ifrs2' });
    const r = compute(state);
    expect(ids(r, 'locked')).toEqual(['ifrs2Graded', 'ifrs2Estimate']);
    expect(state.settings.accounting.attribution).toBe('straight');
    expect(r.accounting).toMatchObject({ status: 'ok', attribution: 'graded', forfeitures: 'estimate', forfeitureRate: 0.05 });
    expect(r.accounting.compare).toHaveLength(17);
    expect(ids(r, 'notModeled')).toEqual([]);
  });

  it("brings back the reader's own choices when IFRS 2 is switched off", () => {
    const r = compute(defaults);
    expect(r.accounting).toMatchObject({ attribution: 'straight', forfeitures: 'asOccur' });
  });

  it('models straight-line with an estimate under US GAAP (CLAUDE.md 7.6.13)', () => {
    const r = run({ 'settings.accounting.forfeitures': 'estimate' });
    expect(r.accounting).toMatchObject({ status: 'ok', attribution: 'straight', forfeitures: 'estimate', forfeitureRate: 0.05 });
    expect(r.accounting.quarters.reduce((s, q) => s + q.expense, 0)).toBe(18200);
    expect(ids(r, 'notModeled')).toEqual([]);
  });

  it('reverses nothing on a termination when the floor already holds the vested value', () => {
    const r = run({ 'settings.accounting.forfeitures': 'estimate' }, [{ id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' }]);
    expect(r.accounting.reversal).toMatchObject({ booked: 7580, vestedValue: 7580, reversal: 0 });
  });

  it('says under IFRS 2 that every tranche uses one fair value (CLAUDE.md 7.6.14)', () => {
    const r = run({ 'settings.accounting.standard': 'ifrs2' });
    const notice = r.findings.find((f) => f.id === 'ifrs2OneFairValue');
    expect(notice).toMatchObject({ level: 'notice', items: ['accounting'], values: { fairValue: 4.55, expectedTerm: 6.08, count: 37 } });
    expect(notice.cite).toBe('IFRS 2.B6 and IG11');
    expect(ids(run({}), 'notice')).not.toContain('ifrs2OneFairValue');
  });
});

describe('not modeled', () => {
  it('shows no tax numbers for sell-to-cover', () => {
    const r = run({ 'plan.exercise.method': 'sellToCover' });
    expect(r.tax).toEqual({ status: 'notModeled', reasons: ['sellToCover'] });
  });

  it('flags a grant in a year before the earliest rule file', () => {
    const r = run({ 'grant.date': '2025-01-15' });
    expect(ids(r, 'notModeled')).toContain('yearNotLoaded');
    expect(r.filings.items.find((i) => i.id === 'form4Grant')).toMatchObject({ status: 'notModeled', due: null });
  });

  it('marks a flat state rate as not modeled', () => {
    const r = run({ 'settings.tax.participant.stateRate': 0.05 });
    expect(r.tax.state).toEqual({ onSpread: 1500, onGain: 700, total: 2200, notModeled: true });
    expect(ids(r, 'notModeled')).toContain('stateRules');
  });
});

describe('what-if findings', () => {
  const term = [{ id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' }];

  it('flags the default exercise after the window as a conflict', () => {
    const r = run({}, term);
    expect(ids(r, 'conflict')).toContain('exerciseAfterWindow');
    expect(r.findings.find((f) => f.id === 'exerciseAfterWindow').values).toMatchObject({ windowClose: '2027-12-30', count: 1666 });
  });

  it('warns when kept options will lapse, and is quiet once all are exercised', () => {
    const none = run({ 'plan.exercise.enabled': false, 'plan.sale.enabled': false }, term);
    expect(none.findings.find((f) => f.id === 'unexercisedWillLapse').values.count).toBe(1666);
    const all = run({ 'plan.exercise.date': '2027-12-01', 'plan.exercise.shares': 1666, 'plan.sale.shares': 1666 }, term);
    expect(ids(all, 'warning')).not.toContain('unexercisedWillLapse');
  });

  it('closes the deferred tax account to exactly zero (CLAUDE.md 7.9)', () => {
    const r = run({ 'plan.exercise.enabled': false, 'plan.sale.enabled': false }, term);
    expect(r.accounting.deferredTax.steps.map((s) => s.balance)).toEqual([1632, 1592, 0]);
  });

  it('closes it to zero after exercising every kept option too', () => {
    const r = run({ 'plan.exercise.date': '2027-12-01', 'plan.exercise.shares': 1666, 'plan.sale.shares': 1666 }, term);
    expect(r.accounting.deferredTax.endBalance).toBe(0);
    expect(r.accounting.expiry).toBeNull();
  });
});

describe('a deal that is not modeled (CLAUDE.md 7.7.7)', () => {
  const deal = (treatment) => [{ id: 'e1', type: 'changeInControl', date: '2027-06-01', treatment, dealPrice: 30 }];

  it.each(['cashOut', 'cancelled'])('shows no numbers for a %s, with the reason first', (treatment) => {
    const r = run({}, deal(treatment));
    expect(r.status).toBe('notModeled');
    expect(r.findings[0]).toMatchObject({ id: 'cicTreatment', level: 'notModeled', items: ['e1'], values: { treatment } });
    expect(r).not.toHaveProperty('tax');
    expect(r).not.toHaveProperty('filings');
    expect(r).not.toHaveProperty('accounting');
    // The spine and the vesting row still draw.
    expect(r.schedule.tranches.at(-1).date).toBe('2030-01-15');
    expect(r.expiration).toBe('2036-01-15');
  });

  it('models an assumed deal', () => {
    expect(run({}, deal('assumed')).status).toBe('ok');
  });
});

describe('10b5-1', () => {
  it('flags a sale during cooling-off and moves it to the first permitted day', () => {
    const r = run({ 'settings.filings.tenb51.enabled': true, 'settings.filings.tenb51.adoptionDate': '2029-03-01', 'plan.sale.date': '2029-05-15' });
    const f = r.findings.find((x) => x.id === 'coolingOff');
    expect(f.fix.change).toEqual({ 'plan.sale.date': '2029-05-31' });
  });
});

describe('edge cases from CLAUDE.md section 8', () => {
  const term = [{ id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' }];

  it('allows an exercise on the window close date, and not the day after (7.2.4)', () => {
    const on = run({ 'plan.exercise.date': '2027-12-30', 'plan.exercise.shares': 1666, 'plan.sale.shares': 1666 }, term);
    expect(ids(on, 'conflict')).not.toContain('exerciseAfterWindow');
    const after = run({ 'plan.exercise.date': '2027-12-31', 'plan.exercise.shares': 1666, 'plan.sale.shares': 1666 }, term);
    expect(ids(after, 'conflict')).toContain('exerciseAfterWindow');
  });

  it('has no tax on a short-term loss', () => {
    // Exercise 2,000 at $25 on Mar 2, 2028; sell Nov 1, 2028 at $20: a $10,000 short-term loss.
    const r = run({ 'plan.sale.date': '2028-11-01', 'plan.sale.price': 20 });
    expect(r.tax.sale).toMatchObject({ longTerm: false, gain: -10000, capitalLoss: 10000, gainTax: { total: 0 } });
    expect(r.tax.cash.net).toBe(40000 - 20000 - 8895 - 3000);
  });
});

describe('the long-term alternative (CLAUDE.md section 8)', () => {
  it('says what waiting until the first long-term day would save on a short-term gain', () => {
    const state = applyChanges(defaults, { 'plan.sale.date': '2028-11-01' });
    const sale = compute(state).tax.sale;
    expect(sale.longTermAlternative).toEqual({ saleDate: '2029-03-03', gainTax: 2632, saving: 2380 });
    // The same as moving the sale and rerunning the pipeline.
    const waited = compute(applyChanges(state, { 'plan.sale.date': sale.longTermFrom })).tax.sale;
    expect(sale.gainTax.total - waited.gainTax.total).toBe(sale.longTermAlternative.saving);
  });

  it('is absent for a long-term sale or a short-term loss', () => {
    expect(compute(defaults).tax.sale.longTermAlternative).toBeUndefined();
    const loss = applyChanges(defaults, { 'plan.sale.date': '2028-11-01', 'plan.sale.price': 18 });
    expect(compute(loss).tax.sale.longTermAlternative).toBeUndefined();
  });
});
