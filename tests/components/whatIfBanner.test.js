// What-if conflicts and warnings in the banner (CLAUDE.md 7.7.5–7.7.6):
// the exercise after the window, more shares than kept, nothing kept, and
// kept options that would lapse. Walkthrough pages 11–16, Participant vs
// Admin screen 8.

import { describe, expect, it } from 'vitest';
import { bannerFindings, bannerMessage, conflictCount, fixedMessage } from '../../src/components/ConflictBanner/banner.js';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const termination = (date = '2027-10-01', reason = 'withoutCause') => ({ id: 'e1', type: 'termination', date, reason });
const deal = (date = '2027-06-01') => ({ id: 'e2', type: 'changeInControl', date, treatment: 'assumed', dealPrice: 30 });

const setup = (changes = {}, events = [termination()]) => {
  const state = { ...applyChanges(defaults, changes), events };
  return { state, results: compute(state) };
};
const finding = (results, id) => results.findings.find((f) => f.id === id);
const fixAndRun = (state, change) => compute(applyChanges(state, change));

describe('an exercise after the window (CLAUDE.md 7.7.5, 7.7.6)', () => {
  it('offers "Exercise 1,666 by Dec 30", which writes the window’s last day and the kept count', () => {
    const { state, results } = setup();
    const f = finding(results, 'exerciseAfterWindow');
    expect(f.fix).toEqual({ label: 'moveExercise', change: { 'plan.exercise.date': '2027-12-30', 'plan.exercise.shares': 1666 } });
    const m = bannerMessage(f, state, 'participant');
    expect(m.text).toBe('your exercise on Mar 2, 2028 comes after the window closes on Dec 30, 2027. Move it into the window, or the 1,666 vested options are cancelled.');
    expect(m.buttons.map((b) => [b.kind, b.label])).toEqual([['change', 'Exercise 1,666 by Dec 30']]);
  });

  it('clears the conflict and the lapse warning once applied, and says what moved', () => {
    const { state, results } = setup();
    const f = finding(results, 'exerciseAfterWindow');
    const button = bannerMessage(f, state, 'participant').buttons[0];
    const after = fixAndRun(state, button.change);
    expect(after.status).toBe('ok');
    expect(after.findings.map((x) => x.id)).not.toContain('exerciseAfterWindow');
    expect(after.findings.map((x) => x.id)).not.toContain('unexercisedWillLapse');
    // Section 8's withholding for 1,666 at $25 holds on the new date too.
    expect(after.tax.exercise.withheld.total).toBe(7409);
    expect(fixedMessage(f, button, after, 'participant').text).toBe(
      'exercise moved to Dec 30, 2027 for the 1,666 vested options. The plan conflict is cleared, and tax and the sale now use 1,666 shares.',
    );
  });

  it('lowers the reader’s own count of shares sold with it', () => {
    const { results } = setup({ 'plan.sale.allExercised': false, 'plan.sale.shares': 2000 });
    expect(finding(results, 'exerciseAfterWindow').fix.change).toEqual({
      'plan.exercise.date': '2027-12-30',
      'plan.exercise.shares': 1666,
      'plan.sale.shares': 1666,
    });
  });

  it('gives the administrator Add to the notice and Extend the window, both Next', () => {
    const { state, results } = setup();
    const m = bannerMessage(finding(results, 'exerciseAfterWindow'), state, 'admin');
    expect(m.text).toBe("the officer's planned exercise on Mar 2, 2028 comes after the window closes on Dec 30, 2027. Remind them in the window notice, or extend the window.");
    expect(m.buttons.map((b) => [b.kind, b.label])).toEqual([
      ['next', 'Add to the notice'],
      ['next', 'Extend the window'],
    ]);
  });

  it('counts on the What-if lens button, open or closed (7.5.4)', () => {
    const { results } = setup({ 'plan.sale.date': '2029-04-26' });
    expect(conflictCount(results, 'whatIf')).toBe(1);
    expect(conflictCount(results, 'filings')).toBe(0);
  });

  it('offers no fix for options a double trigger accelerated (open question 56)', () => {
    const { results } = setup({}, [deal(), termination('2027-09-01')]);
    const f = finding(results, 'exerciseAfterWindow');
    expect(f.values).toMatchObject({ windowClose: '2027-11-30', count: 4000 });
    expect(f.fix).toBeNull();
  });
});

describe('an exercise for more options than the termination keeps', () => {
  // Stage 2 already stops 2,000 on Dec 1, 2027: the baseline has only 1,833 vested.
  it('is a conflict whose fix sets the exercise to the 1,666 kept', () => {
    const { state, results } = setup({ 'plan.exercise.date': '2027-12-01', 'plan.exercise.shares': 1800 });
    const f = finding(results, 'exerciseMoreThanKept');
    expect(f.level).toBe('conflict');
    expect(f.fix).toEqual({ label: 'useKept', change: { 'plan.exercise.shares': 1666 } });
    const m = bannerMessage(f, state, 'participant');
    expect(m.text).toBe('your exercise on Dec 1, 2027 is for 1,800 options, but you keep only 1,666 after your last day. Exercise 1,666 instead.');
    expect(m.buttons[0].label).toBe('Exercise 1,666');
    const after = fixAndRun(state, f.fix.change);
    // Blackouts stop once the holder leaves (7.5.3), so the 2029 sale is clear too.
    expect(after.findings.filter((x) => x.level === 'conflict')).toEqual([]);
    // Section 8: termination, exercise Dec 1, 2027.
    expect(after.tax.exercise.spread).toBe(24990);
    expect(fixedMessage(f, m.buttons[0], after).text).toBe('exercise set to the 1,666 options kept after the last day. The plan conflict is cleared.');
  });

  it('leaves an exercise before the last day to stage 2', () => {
    const { results } = setup({}, [termination('2028-08-01')]);
    expect(results.findings.map((f) => f.id)).not.toContain('exerciseMoreThanKept');
  });
});

describe('a termination that keeps nothing', () => {
  it('is a conflict whose fix removes the exercise', () => {
    const { state, results } = setup({}, [termination('2026-12-01')]);
    const f = finding(results, 'nothingKept');
    expect(f.values).toEqual({ exerciseDate: '2028-03-02', lastDay: '2026-12-01', forfeited: 4000 });
    expect(results.findings.map((x) => x.id)).not.toContain('exerciseAfterWindow');
    const m = bannerMessage(f, state, 'participant');
    expect(m.text).toBe('every option is forfeited on your last day, Dec 1, 2026, so there is nothing left to exercise on Mar 2, 2028.');
    expect(m.buttons.map((b) => b.label)).toEqual(['Remove the exercise']);
    const after = fixAndRun(state, f.fix.change);
    expect(after.findings.filter((x) => x.level === 'conflict')).toEqual([]);
    expect(fixedMessage(f, m.buttons[0], after).text).toBe('exercise removed. Every option was forfeited on the last day, so nothing is left to exercise.');
  });
});

describe('kept options that would lapse (walkthrough page 16)', () => {
  it('plans the exercise when none is planned, and offers Let them lapse', () => {
    const { state, results } = setup({ 'plan.exercise.enabled': false });
    const f = finding(results, 'unexercisedWillLapse');
    expect(f.fix).toEqual({
      label: 'exercise',
      change: { 'plan.exercise.enabled': true, 'plan.exercise.date': '2027-12-30', 'plan.exercise.shares': 1666 },
    });
    const m = bannerMessage(f, state, 'participant');
    expect(m.buttons.map((b) => [b.kind, b.label])).toEqual([
      ['change', 'Exercise 1,666 by Dec 30'],
      ['dismiss', 'Let them lapse'],
    ]);
    const after = fixAndRun(state, f.fix.change);
    expect(after.findings.map((x) => x.id)).not.toContain('unexercisedWillLapse');
    expect(fixedMessage(f, m.buttons[0], after).text).toBe("exercise of 1,666 planned for Dec 30, 2027, the window's last day. The warning is cleared.");
  });

  it('shows Add an exercise as Next when an exercise is already planned: let go Aug 1, 2028', () => {
    const { state, results } = setup({}, [deal(), termination('2028-08-01')]);
    const f = finding(results, 'unexercisedWillLapse');
    expect(f.values).toMatchObject({ count: 500, windowClose: '2028-10-30' });
    expect(f.fix).toBeNull();
    const m = bannerMessage(f, state, 'participant');
    expect(m.text).toBe("500 vested options are still unexercised. Exercise them by Oct 30, 2028, or they're cancelled.");
    expect(m.buttons.map((b) => [b.kind, b.label])).toEqual([
      ['next', 'Add an exercise'],
      ['dismiss', 'Let them lapse'],
    ]);
    expect(bannerFindings(results, [m.buttons[1].key])).toEqual(bannerFindings(results).filter((x) => x.id !== 'unexercisedWillLapse'));
  });

  it('offers no fix when the sale that comes back is dated before the close', () => {
    const { results } = setup({ 'plan.exercise.enabled': false, 'plan.sale.date': '2027-11-01' });
    expect(finding(results, 'unexercisedWillLapse').fix).toBeNull();
  });

  it('gives the administrator Add to the notice only', () => {
    const { state, results } = setup({ 'plan.exercise.enabled': false });
    const m = bannerMessage(finding(results, 'unexercisedWillLapse'), state, 'admin');
    expect(m.buttons.map((b) => [b.kind, b.label])).toEqual([['next', 'Add to the notice']]);
  });
});
