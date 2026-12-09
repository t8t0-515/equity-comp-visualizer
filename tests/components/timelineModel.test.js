import { describe, expect, it } from 'vitest';
import { makeScale, stackLabels, timelineModel, toUtc } from '../../src/components/Timeline/model.js';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const model = (changes = {}) => {
  const state = applyChanges(defaults, changes);
  return timelineModel(state, compute(state));
};

describe('timeline model (How It Works sheet 22)', () => {
  it('runs one axis from Jan 2026 to Jun 2030 for the default example', () => {
    const m = model();
    expect(m.domain).toEqual(['2026-01-01', '2030-07-01']);
    expect(m.range).toBe('Jan 2026 – Jun 2030');
    expect(m.years.map((y) => y.year)).toEqual([2026, 2027, 2028, 2029, 2030]);
  });

  it('puts four events and two milestones on the spine (22A)', () => {
    const m = model();
    expect(m.events.map((e) => [e.name, e.dateText, e.kind])).toEqual([
      ['Grant', 'Jan 15, 2026', 'event'],
      ['Cliff vest · 1,000', 'Jan 15, 2027', 'milestone'],
      ['Exercise · 2,000', 'Mar 2, 2028', 'event'],
      ['Sale · 2,000', 'Apr 10, 2029', 'event'],
      ['Fully vested', 'Jan 15, 2030', 'milestone'],
    ]);
    expect(m.expiry).toEqual({ date: '2036-01-15', name: 'Expires', dateText: 'Jan 15, 2036', past: true });
  });

  it('labels the sale with the shares it follows from the exercise', () => {
    const saleName = (changes) => model(changes).events.find((e) => e.id === 'sale').name;
    expect(saleName({ 'plan.exercise.shares': 1500 })).toBe('Sale · 1,500');
    expect(saleName({ 'plan.sale.allExercised': false, 'plan.sale.shares': 1200 })).toBe('Sale · 1,200');
  });

  it('collapses a same-day sale into one event (22B)', () => {
    const m = model({ 'plan.exercise.method': 'sameDaySale', 'plan.sale.date': '2028-03-02', 'plan.sale.price': 25 });
    expect(m.events.map((e) => e.name)).toEqual(['Grant', 'Cliff vest · 1,000', 'Exercise and sell · 2,000', 'Fully vested']);
  });

  it('keeps only grant and vesting marks with no exercise planned (22G)', () => {
    expect(model({ 'plan.exercise.enabled': false }).events.map((e) => e.id)).toEqual(['grant', 'cliff', 'fullyVested']);
  });

  it('draws the cliff, then one tick per vest, in words for screen readers', () => {
    const { vesting } = model();
    expect(vesting.status).toBe('ok');
    expect(vesting.vests).toHaveLength(37);
    expect(vesting.vests[0]).toEqual({ date: '2027-01-15', cliff: true });
    expect(vesting.vests.filter((v) => v.cliff)).toHaveLength(1);
    expect([vesting.start, vesting.firstVest, vesting.lastVest]).toEqual(['2026-01-15', '2027-01-15', '2030-01-15']);
    expect(vesting.summary).toBe('25% at the cliff, then 1/48 a month');
    expect(model({ 'vesting.frequency': 'quarter' }).vesting.summary).toBe('25% at the cliff, then 1/16 a quarter');
  });

  it('has no cliff mark for periodic vesting', () => {
    const m = model({ 'vesting.schedule': 'periodic' });
    expect(m.events.map((e) => e.id)).not.toContain('cliff');
    expect(m.vesting.vests[0].cliff).toBe(false);
    expect(m.vesting.summary).toBe('1/48 a month, with no cliff');
    expect(model({ 'vesting.cliffMonths': 0, 'vesting.frequency': 'quarter' }).vesting.summary).toBe('1/16 a quarter, with no cliff');
  });

  it('describes vesting all at once by its date (open question 45)', () => {
    const m = model({ 'vesting.schedule': 'allAtOnce', 'plan.exercise.enabled': false });
    expect(m.vesting.summary).toBe('All at once on Jan 15, 2030');
  });

  it('brings the expiration onto the axis when it comes before the tail ends', () => {
    // Expires Jan 15, 2031, inside six months of a Dec 1, 2030 sale: the axis ends the month after.
    const m = model({ 'grant.termYears': 5, 'plan.sale.date': '2030-12-01' });
    expect(m.expiry).toMatchObject({ date: '2031-01-15', past: false });
    expect(m.domain).toEqual(['2026-01-01', '2031-02-01']);
  });

  it('marks vesting Not modeled when the schedule isn\'t, and still shows the plan', () => {
    const m = model({ 'vesting.cliffPercent': 0.3 });
    expect(m.vesting).toMatchObject({ status: 'notModeled', start: '2026-01-15', end: '2030-01-15', label: 'Not modeled yet: a typed cliff percent' });
    expect(m.vesting.text).toMatch(/Clear the percent/);
    // Each choice that isn't modeled says what's left out (open question 46).
    expect(model({ 'vesting.rounding': 'roundEachSettleLast' }).vesting.label).toBe('Not modeled yet: rounding each vest');
    expect(m.events.map((e) => e.id)).toEqual(['grant', 'exercise', 'sale']);
    expect(m.expiry).toBeNull();
  });

  it('starts the axis at an earlier vesting start', () => {
    expect(model({ 'vesting.start': '2025-10-01' }).domain[0]).toBe('2025-10-01');
  });

  it('turns dates into pixels with no time zone shift', () => {
    const x = makeScale(['2026-01-01', '2030-07-01'], 1000);
    expect(x(toUtc('2026-01-01'))).toBe(0);
    expect(x(toUtc('2030-07-01'))).toBe(1000);
    expect(toUtc('2028-03-02').toISOString()).toBe('2028-03-02T00:00:00.000Z');
  });
});

describe('label stacking', () => {
  it('keeps labels on one line when they fit', () => {
    expect(stackLabels([{ x: 50, width: 80 }, { x: 200, width: 80 }, { x: 350, width: 80 }])).toEqual([0, 0, 0]);
  });

  it('lifts a label that would run into the one before onto a second line', () => {
    expect(stackLabels([{ x: 50, width: 80 }, { x: 100, width: 80 }, { x: 250, width: 80 }])).toEqual([0, 1, 0]);
  });
});
