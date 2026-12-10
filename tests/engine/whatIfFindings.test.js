// What-if conflicts, warnings and their fixes (open questions 18 and 19,
// settled Dec 10, 2026; CLAUDE.md 7.11.7).

import { describe, expect, it } from 'vitest';
import { bannerFindings, bannerMessage, fixedMessage } from '../../src/components/ConflictBanner/banner.js';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const termination = (date, reason = 'withoutCause') => ({ id: 'e1', type: 'termination', date, reason });
const cic = (date, treatment = 'assumed') => ({ id: 'e0', type: 'changeInControl', date, treatment, dealPrice: 30 });

const scenario = (changes = {}, events = []) => ({ ...applyChanges(defaults, changes), events });
const find = (r, id) => r.findings.find((f) => f.id === id);
const ids = (r, level) => r.findings.filter((f) => f.level === level).map((f) => f.id);

describe('exercise after the window (section 8: termination Oct 1, 2027)', () => {
  const state = scenario({}, [termination('2027-10-01')]);
  const r = compute(state);
  const f = find(r, 'exerciseAfterWindow');

  it('fixes it by exercising every kept option on the day the window closes', () => {
    expect(f.fix).toEqual({ label: 'moveExercise', change: { 'plan.exercise.date': '2027-12-30', 'plan.exercise.shares': 1666 } });
  });

  it('labels the fix with the shares and the close date', () => {
    const message = bannerMessage(f, state, 'participant');
    expect(message.buttons.map((b) => b.label)).toEqual(['Exercise 1,666 by Dec 30']);
  });

  it('clears the conflict once applied, with the same 2027 wages as the Dec 1 exercise', () => {
    const after = compute(applyChanges(state, f.fix.change));
    expect(ids(after, 'conflict')).not.toContain('exerciseAfterWindow');
    expect(ids(after, 'warning')).not.toContain('unexercisedWillLapse');
    expect(after.tax.exercise.spread).toBe(24990);
    expect(after.tax.exercise.withheld.total).toBe(7409);
    expect(after.tax.forms.income).toMatchObject({ taxYear: 2027, by: '2028-01-31' });
    expect(fixedMessage(f, { change: f.fix.change }, after, 'participant').text).toBe(
      'exercise moved to Dec 30, 2027 for the 1,666 vested options. The plan conflict is cleared, and tax and the sale now use 1,666 shares.',
    );
  });

  it('offers the administrator the notice (Next), the extension and a 12-month window, not the participant fix', () => {
    const message = bannerMessage(f, state, 'admin');
    expect(message.buttons.map((b) => [b.id, b.kind, b.label])).toEqual([
      ['addToNotice', 'next', 'Add to the notice'],
      ['extend', 'open', 'Extend the window'],
      ['tryLonger', 'change', 'Try a 12-month window'],
    ]);
  });

  it('a 12-month window closes Oct 1, 2028 and clears the conflict', () => {
    const button = bannerMessage(f, state, 'admin').buttons.find((b) => b.id === 'tryLonger');
    expect(button.change).toEqual({ 'settings.whatIf.windows.voluntaryOrWithoutCause': { months: 12 } });
    const after = compute(applyChanges(state, button.change));
    expect(after.outcome.window.closes).toBe('2028-10-01');
    expect(ids(after, 'conflict')).not.toContain('exerciseAfterWindow');
    expect(fixedMessage(f, button, after, 'admin').text).toBe('window set to 12 months, so it closes Oct 1, 2028. The plan conflict is cleared.');
  });

  it('offers no 12-month window when it wouldn\'t reach the exercise, or for cause', () => {
    const late = compute(scenario({ 'plan.exercise.date': '2028-10-02' }, [termination('2027-10-01')]));
    expect(find(late, 'exerciseAfterWindow').values.tryWindowMonths).toBeNull();
    const forCause = compute(scenario({}, [termination('2027-10-01', 'forCause')]));
    expect(find(forCause, 'exerciseAfterWindow').values.tryWindowMonths).toBeNull();
    const already = compute(scenario({ 'settings.whatIf.windows.voluntaryOrWithoutCause': { months: 12 }, 'plan.exercise.date': '2028-11-01' }, [termination('2027-10-01')]));
    expect(find(already, 'exerciseAfterWindow').values.tryWindowMonths).toBeNull();
  });
});

describe('options that will lapse', () => {
  it('with no exercise planned, plans one for every kept option on the close date', () => {
    const state = scenario({ 'plan.exercise.enabled': false }, [termination('2027-10-01')]);
    const f = find(compute(state), 'unexercisedWillLapse');
    expect(f.fix.change).toEqual({ 'plan.exercise.enabled': true, 'plan.exercise.date': '2027-12-30', 'plan.exercise.shares': 1666 });
    expect(bannerMessage(f, state, 'participant').buttons[0].label).toBe('Exercise 1,666 by Dec 30');
    const after = compute(applyChanges(state, f.fix.change));
    expect(bannerFindings(after).map((x) => x.id)).not.toContain('unexercisedWillLapse');
    expect(fixedMessage(f, { change: f.fix.change }, after, 'participant').text).toBe(
      'exercise of 1,666 options planned for Dec 30, 2027, the day the window closes.',
    );
  });

  it('with an exercise in the window for fewer, exercises every kept option on its date', () => {
    const state = scenario({ 'plan.exercise.date': '2027-12-01', 'plan.exercise.shares': 1000 }, [termination('2027-10-01')]);
    const f = find(compute(state), 'unexercisedWillLapse');
    expect(f.values.count).toBe(666);
    expect(f.fix.change).toEqual({ 'plan.exercise.shares': 1666 });
  });

  it('offers no fix when the exercise came before the last day (section 8: let go Aug 1, 2028)', () => {
    const state = scenario({}, [cic('2027-06-01'), termination('2028-08-01')]);
    const r = compute(state);
    const f = find(r, 'unexercisedWillLapse');
    expect(f.values.count).toBe(500);
    expect(f.fix).toBeNull();
    expect(bannerMessage(f, state, 'participant').buttons).toEqual([]);
  });

  it('gives the administrator only the notice (Next)', () => {
    const state = scenario({ 'plan.exercise.enabled': false }, [termination('2027-10-01')]);
    const f = find(compute(state), 'unexercisedWillLapse');
    expect(bannerMessage(f, state, 'admin').buttons.map((b) => b.kind)).toEqual(['next']);
  });
});

describe('exercising more than the events leave (open question 18)', () => {
  it('flags 1,800 exercised in the window when 1,666 are kept, and fixes it to 1,666', () => {
    const state = scenario({ 'plan.exercise.date': '2027-12-01', 'plan.exercise.shares': 1800 }, [termination('2027-10-01')]);
    const r = compute(state);
    expect(ids(r, 'inputError')).toEqual([]);
    const f = find(r, 'exerciseMoreThanVested');
    expect(f).toMatchObject({ level: 'conflict', values: { shares: 1800, vested: 1666, count: 1666 } });
    expect(f.fix.change).toEqual({ 'plan.exercise.shares': 1666 });
    expect(ids(r, 'conflict')).not.toContain('exerciseAfterWindow');
    const message = bannerMessage(f, state, 'participant');
    expect(message.text).toBe('you plan to exercise 1,800 options on Dec 1, 2027, but only 1,666 are yours to exercise then.');
    expect(message.buttons.map((b) => b.label)).toEqual(['Exercise 1,666']);
    expect(bannerMessage(f, state, 'admin').buttons.map((b) => b.label)).toEqual(['Set it to 1,666']);
  });

  it('leaves an exercise after the window to the window conflict', () => {
    const r = compute(scenario({}, [termination('2027-10-01')]));
    expect(ids(r, 'conflict')).toEqual(expect.arrayContaining(['exerciseAfterWindow']));
    expect(ids(r, 'conflict')).not.toContain('exerciseMoreThanVested');
  });

  it('lets a single trigger accelerate: 4,000 exercised after closing is no error (7.11.7)', () => {
    const r = compute(scenario({ 'settings.whatIf.acceleration.type': 'single', 'plan.exercise.date': '2027-07-01', 'plan.exercise.shares': 4000 }, [cic('2027-06-01')]));
    expect(r.status).toBe('ok');
    expect(r.outcome.exercisable).toBe(4000);
    expect(ids(r, 'conflict')).not.toContain('exerciseMoreThanVested');
  });

  it('checks a double trigger against the schedule until the second trigger', () => {
    const r = compute(scenario({ 'plan.exercise.date': '2027-07-01', 'plan.exercise.shares': 4000 }, [cic('2027-06-01')]));
    expect(r.status).toBe('ok');
    expect(find(r, 'exerciseMoreThanVested').values).toMatchObject({ shares: 4000, vested: 1416 });
  });

  it('allows every option after the double trigger (section 8: let go Sep 1, 2027)', () => {
    const r = compute(scenario({ 'plan.exercise.date': '2027-10-01', 'plan.exercise.shares': 4000 }, [cic('2027-06-01'), termination('2027-09-01')]));
    expect(r.outcome).toMatchObject({ kept: 4000, exercisable: 4000 });
    expect(ids(r, 'conflict')).not.toContain('exerciseMoreThanVested');
  });

  it('still makes too many shares an input error with no change in control (stage 2)', () => {
    const r = compute(scenario({ 'plan.exercise.shares': 3000 }));
    expect(r.status).toBe('inputError');
    expect(ids(r, 'inputError')).toContain('tooManyExercised');
  });
});

describe('qualifying terminations (open question 28)', () => {
  it('accelerates only on a termination without cause', () => {
    for (const reason of ['voluntary', 'forCause', 'retirement']) {
      const r = compute(scenario({ 'plan.exercise.enabled': false }, [cic('2027-06-01'), termination('2027-09-01', reason)]));
      expect(r.outcome.accelerated).toBe(0);
    }
    const r = compute(scenario({ 'plan.exercise.enabled': false }, [cic('2027-06-01'), termination('2027-09-01')]));
    expect(r.outcome.accelerated).toBe(2417);
  });
});

describe('cash-out and cancel (open question 20)', () => {
  it('are not modeled, with no outcome change', () => {
    for (const treatment of ['cashOut', 'cancelled']) {
      const r = compute(scenario({}, [cic('2027-06-01', treatment)]));
      expect(r.findings.find((f) => f.id === 'cicTreatment')).toMatchObject({ level: 'notModeled', values: { treatment } });
      expect(r.outcome.changeInControl).toBeNull();
    }
  });
});
