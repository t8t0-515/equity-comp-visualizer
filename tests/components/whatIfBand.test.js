// The What-if band and what a what-if does to the spine and the vesting row
// (How It Works sheets 10 and 14; walkthrough pages 11 and 13).

import { describe, expect, it } from 'vitest';
import { timelineModel } from '../../src/components/Timeline/model.js';
import { whatIfChipFor } from '../../src/components/Timeline/Timeline.jsx';
import { windowLength, whatIfBand } from '../../src/components/Timeline/whatIfBand.js';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const termination = (date = '2027-10-01', reason = 'withoutCause') => ({ id: 'e1', type: 'termination', date, reason });
const cic = { id: 'e2', type: 'changeInControl', date: '2027-06-01', treatment: 'assumed', dealPrice: 30 };
const scenario = (events, changes = {}) => {
  const state = { ...applyChanges(defaults, changes), events };
  return { state, results: compute(state) };
};
const band = (events, view = 'participant', changes = {}) => {
  const { state, results } = scenario(events, changes);
  return whatIfBand(state, results, view);
};
const chip = (b, id) => b.chips.find((c) => c.id === id);

describe('with no events (sheet 10)', () => {
  it('offers the quick-add buttons, a split as Next', () => {
    const b = band([]);
    expect(b.status).toBe('empty');
    expect(b.text).toBe('No events yet. Pick one to see what changes');
    expect(b.quickAdd.map((q) => [q.type, q.label, q.next])).toEqual([
      ['termination', '+ Termination', false],
      ['changeInControl', '+ Change in control', false],
      ['stockSplit', '+ Stock split', true],
      ['more', '+ More events', false],
    ]);
  });
});

describe('termination without cause, Oct 1, 2027 (walkthrough page 11)', () => {
  it('gives the participant the event, the window and the plan conflict', () => {
    const b = band([termination()]);
    expect(chip(b, 'termination')).toMatchObject({ title: 'Termination without cause', sub: 'Vesting stops on the last day', date: '2027-10-01', topic: 'postTerminationWindow' });
    expect(chip(b, 'exerciseAfterWindow')).toMatchObject({ title: 'Exercise · after the window', sub: 'Plan conflict', kind: 'conflict', date: '2028-03-02' });
    expect(b.spans).toEqual([expect.objectContaining({ from: '2027-10-01', to: '2027-12-30', text: '90-day exercise window · closes Dec 30, 2027' })]);
  });

  it('gives the administrator the work and the notice (page 13)', () => {
    const b = band([termination()], 'admin', { 'plan.exercise.date': '2027-12-01', 'plan.exercise.shares': 1666 });
    expect(chip(b, 'termination')).toMatchObject({ title: 'Termination without cause', sub: 'Cancel 2,334 unvested, open the window' });
    expect(chip(b, 'exerciseAfterWindow')).toBeUndefined();
    expect(b.spans[0].text).toBe('Window closes Dec 30, 2027 · notice due now');
  });

  it('names the window by its length, in days or months', () => {
    expect(windowLength({ days: 90 })).toBe('90-day');
    expect(windowLength({ months: 12 })).toBe('12-month');
    const b = band([termination()], 'participant', { 'settings.whatIf.windows.voluntaryOrWithoutCause': { months: 12 } });
    expect(b.spans[0].text).toBe('12-month exercise window · closes Oct 1, 2028');
  });

  it('marks what it cancels on the spine, dashed and struck through', () => {
    const { state, results } = scenario([termination()]);
    const model = timelineModel(state, results, 'participant', ['whatIf']);
    const cancelled = model.events.filter((m) => m.cancelled).map((m) => m.id);
    expect(cancelled).toEqual(['exercise', 'sale', 'fullyVested']);
    expect(model.whatIf).toEqual([{ id: 'e1', type: 'termination', date: '2027-10-01', name: 'Termination · Oct 1, 2027' }]);
  });

  it('hides the cancelled baseline when Show the baseline is off', () => {
    const { state, results } = scenario([termination()], { 'settings.whatIf.showBaseline': false });
    const model = timelineModel(state, results, 'participant', ['whatIf']);
    expect(model.events.map((m) => m.id)).toEqual(['grant', 'cliff']);
    expect(model.vesting.stop.showBaseline).toBe(false);
  });

  it('cuts vesting short on the last day, in each view\'s words', () => {
    const { state, results } = scenario([termination()]);
    expect(timelineModel(state, results, 'participant').vesting.stop).toMatchObject({
      date: '2027-10-01',
      baselineEnd: '2030-01-15',
      kept: '1,666 vested',
      forfeited: '2,334 forfeited on the last day',
      accelerated: null,
    });
    expect(timelineModel(state, results, 'admin').vesting.stop.forfeited).toBe('2,334 cancelled on the last day');
  });

  it('keeps an exercise inside the window on the spine', () => {
    const { state, results } = scenario([termination()], { 'plan.exercise.date': '2027-12-01', 'plan.exercise.shares': 1666 });
    const model = timelineModel(state, results, 'participant', ['whatIf']);
    expect(model.events.filter((m) => m.cancelled).map((m) => m.id)).toEqual(['fullyVested']);
  });
});

describe('change in control (sheets 14 and 18H)', () => {
  it('shows the deal to the participant, and the double trigger when it\'s met (section 8: let go Sep 1, 2027)', () => {
    const b = band([cic, termination('2027-09-01')]);
    expect(chip(b, 'assumed')).toMatchObject({ title: 'Assumed by the acquirer', sub: 'Options keep vesting · $30.00 deal' });
    expect(chip(b, 'doubleTriggerMet')).toMatchObject({ date: '2027-09-01', sub: 'All 2,417 unvested options vest' });
    const { state, results } = scenario([cic, termination('2027-09-01')]);
    const model = timelineModel(state, results, 'participant');
    expect(model.vesting.stop).toMatchObject({ date: '2027-09-01', accelerated: '2,417 accelerate on Sep 1, 2027 · double trigger met', forfeited: null });
  });

  it('says vesting just stops after the protection window (section 8: let go Aug 1, 2028)', () => {
    const b = band([cic, termination('2028-08-01')]);
    expect(chip(b, 'outsideWindow')).toMatchObject({ title: 'Outside the 12-month window', sub: 'No acceleration · vesting just stops', kind: 'info' });
    expect(chip(b, 'doubleTriggerMet')).toBeUndefined();
  });

  it('gives the administrator the deal work, the 280G flag and the acceleration', () => {
    const b = band([cic, termination('2027-09-01')], 'admin');
    expect(b.chips.map((c) => c.id)).toEqual(['assumedDeal', 'convert', 'section280G', 'accelerate', 'termination']);
    expect(chip(b, 'accelerate')).toMatchObject({ title: 'Accelerate 2,417', sub: 'Within 12 months of closing' });
    expect(chip(b, 'section280G').kind).toBe('notModeled');
  });

  it('accelerates at closing under a single trigger', () => {
    const b = band([cic], 'participant', { 'settings.whatIf.acceleration.type': 'single' });
    expect(chip(b, 'singleTrigger')).toMatchObject({ date: '2027-06-01', sub: 'All 2,667 unvested options vest' });
  });

  it('hatches a cash-out as Not modeled', () => {
    const b = band([{ ...cic, treatment: 'cashOut' }]);
    expect(b.chips).toEqual([expect.objectContaining({ id: 'notModeled:e2', kind: 'notModeled', sub: 'Not modeled: a cash-out or cancellation' })]);
  });
});

describe('the spine diamonds open their event in Details', () => {
  it('pick the event\'s own chip in each view', () => {
    expect(whatIfChipFor('termination', 'participant')).toBe('termination');
    expect(whatIfChipFor('changeInControl', 'participant')).toBe('assumed');
    expect(whatIfChipFor('changeInControl', 'admin')).toBe('assumedDeal');
    const b = band([cic, termination('2027-09-01')], 'admin');
    expect(chip(b, whatIfChipFor('changeInControl', 'admin'))).toBeDefined();
  });
});
