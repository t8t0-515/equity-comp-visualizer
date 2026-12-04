import { describe, expect, it } from 'vitest';
import { defaults } from '../../src/state/defaults.js';
import { expirationDate, vestingSchedule } from '../../src/engine/vesting.js';
import { applyEvents, sortEvents } from '../../src/engine/whatIf.js';
import { rulesForYear, yearOf } from '../../src/engine/reference.js';

const schedule = vestingSchedule(defaults);
const expiration = expirationDate(defaults.grant);
const rulesFor = (date) => rulesForYear(yearOf(date)).values;

const run = (events, settings = defaults.settings) =>
  applyEvents({ state: { ...defaults, settings, events }, schedule, expiration, rulesFor });

const termination = (date, reason = 'withoutCause', id = 'e2') => ({ id, type: 'termination', date, reason });
const cic = { id: 'e1', type: 'changeInControl', date: '2027-06-01', treatment: 'assumed', dealPrice: 30 };

describe('no events', () => {
  it('keeps every option', () => {
    expect(run([])).toMatchObject({ kept: 4000, forfeited: 0, accelerated: 0, window: null });
  });
});

describe('termination without cause, Oct 1, 2027 (section 8)', () => {
  const r = run([termination('2027-10-01')]);

  it('keeps 1,666 and forfeits 2,334', () => {
    expect(r).toMatchObject({ kept: 1666, forfeited: 2334, accelerated: 0, lastDay: '2027-10-01' });
  });

  it('closes the window Dec 30, 2027 and keeps affiliate status until Jan 1, 2028', () => {
    expect(r.window.closes).toBe('2027-12-30');
    expect(r.affiliateUntil).toBe('2028-01-01');
  });
});

describe('termination details', () => {
  it('counts a vest dated on the last day', () => {
    expect(run([termination('2027-09-15')]).kept).toBe(1666);
    expect(run([termination('2027-09-14')]).kept).toBe(1583);
  });

  it('gives no window for cause by default', () => {
    expect(run([termination('2027-10-01', 'forCause')]).window.closes).toBe('2027-10-01');
  });

  it('never runs the window past expiration', () => {
    const r = run([termination('2035-12-01')]);
    expect(r.window).toMatchObject({ closes: '2036-01-15', cappedAtExpiration: true });
  });

  it('has no affiliate lookback when the holder is not an affiliate', () => {
    const settings = { ...defaults.settings, filings: { ...defaults.settings.filings, affiliate: false } };
    expect(run([termination('2027-10-01')], settings).affiliateUntil).toBeNull();
  });
});

describe('change in control, assumed, double trigger 12 months (section 8)', () => {
  it('alone accelerates nothing', () => {
    expect(run([cic])).toMatchObject({ kept: 4000, accelerated: 0, changeInControl: { protectionEnds: '2028-06-01' } });
  });

  it('let go Sep 1, 2027: 1,583 vested, 2,417 accelerated, window closes Nov 30', () => {
    const r = run([termination('2027-09-01'), cic]);
    expect(r).toMatchObject({ vestedOnSchedule: 1583, accelerated: 2417, forfeited: 0, kept: 4000 });
    expect(r.window.closes).toBe('2027-11-30');
  });

  it('let go Aug 1, 2028: 2,500 vested, 1,500 forfeited, window closes Oct 30', () => {
    const r = run([cic, termination('2028-08-01')]);
    expect(r).toMatchObject({ vestedOnSchedule: 2500, accelerated: 0, forfeited: 1500, kept: 2500 });
    expect(r.window.closes).toBe('2028-10-30');
  });

  it('includes the last day of the protection window', () => {
    expect(run([cic, termination('2028-06-01')]).accelerated).toBeGreaterThan(0);
    expect(run([cic, termination('2028-06-02')]).accelerated).toBe(0);
  });

  it('applies the deal before a termination on the same day', () => {
    const sameDay = termination('2027-06-01');
    expect(sortEvents([sameDay, cic]).map((e) => e.type)).toEqual(['changeInControl', 'termination']);
    expect(run([sameDay, cic]).accelerated).toBe(4000 - 1333);
  });

  it('does not accelerate on a voluntary departure', () => {
    expect(run([cic, termination('2027-09-01', 'voluntary')]).accelerated).toBe(0);
  });

  it('accelerates at closing under a single trigger', () => {
    const settings = { ...defaults.settings, whatIf: { ...defaults.settings.whatIf, acceleration: { type: 'single', windowMonths: 12 } } };
    expect(run([cic], settings)).toMatchObject({ accelerated: 4000 - 1333, acceleratedOn: '2027-06-01', kept: 4000 });
  });
});

describe('not modeled yet', () => {
  it('flags events that are not built and other deal treatments', () => {
    const r = run([{ id: 'e9', type: 'stockSplit', date: '2027-01-01' }, { ...cic, treatment: 'cashOut' }]);
    expect(r.notModeled.map((n) => n.reason)).toEqual(['eventNotBuilt', 'cicTreatment']);
  });
});
