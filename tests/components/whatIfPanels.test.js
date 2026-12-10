// The What-if bottom panels, Details topics and grant strip pill
// (walkthrough pages 11, 13, 15 and 17; How It Works sheet 11).

import { describe, expect, it } from 'vitest';
import { detailsFor as linkedDetailsFor } from '../../src/components/DetailsPanel/details.js';
import { stripParts, whatIfPill } from '../../src/components/GrantStrip/phrases.js';
import { adminWhatIfPanel } from '../../src/components/panels/admin/whatIf.js';
import { participantWhatIfPanel } from '../../src/components/panels/participant/whatIf.js';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';
import { readable } from './readable.js';

// Wording checks read the text without its glossary link markup.
const detailsFor = (...args) => readable(linkedDetailsFor(...args));

const termination = (date = '2027-10-01', reason = 'withoutCause') => ({ id: 'e1', type: 'termination', date, reason });
const cic = { id: 'e2', type: 'changeInControl', date: '2027-06-01', treatment: 'assumed', dealPrice: 30 };
const scenario = (events, changes = {}) => {
  const state = { ...applyChanges(defaults, changes), events };
  return [state, compute(state)];
};
const inWindow = { 'plan.exercise.date': '2027-12-01', 'plan.exercise.shares': 1666 };
const rows = (panel) => panel.rows.map((r) => [r.label, ...r.values]);
const lines = (panel) => panel.calendar.map((l) => `${l.dateText} · ${l.text}`);

describe('Baseline vs. with the event (participant)', () => {
  it('compares four numbers after a termination (page 11)', () => {
    const panel = participantWhatIfPanel(...scenario([termination()]));
    expect(panel.title).toBe('Baseline vs. with termination');
    expect(panel.columns).toEqual(['Figure', 'Baseline', 'With termination']);
    expect(panel.cornerHidden).toBe(true);
    expect(rows(panel)).toEqual([
      ['Options that vest', '4,000', '1,666'],
      ['Forfeited', '0', '2,334'],
      ['Last day to exercise', 'Jan 15, 2036', 'Dec 30, 2027'],
      ['Cash to exercise all vested', '$40,000', '$16,660'],
    ]);
    expect(panel.notes).toEqual(['At $25.00, exercising all 1,666 would mean $24,990 of income in 2027.']);
  });

  it('splits the vest when a deal accelerates it (page 15)', () => {
    const panel = participantWhatIfPanel(...scenario([cic, termination('2027-09-01')]));
    expect(panel.title).toBe('Baseline vs. with these events');
    expect(panel.columns[2]).toBe('Deal, then let go');
    expect(rows(panel)).toEqual([
      ['Vested on schedule', '4,000 by 2030', '1,583'],
      ['Accelerated', '0', '2,417'],
      ['Forfeited', '0', '0'],
      ['Last day to exercise', 'Jan 15, 2036', 'Nov 30, 2027'],
    ]);
    expect(panel.notes).toEqual(['At the $30.00 deal price, the 4,000 options carry $80,000 of spread, taxed as wages when exercised.']);
  });

  it('shows no numbers for an event it does not model', () => {
    const panel = participantWhatIfPanel(...scenario([{ ...cic, treatment: 'cashOut' }]));
    expect(panel.rows).toEqual([]);
    expect(panel.notModeled).toEqual([expect.objectContaining({ text: 'Not modeled: a cash-out or cancellation' })]);
  });

  it('asks for an event when there is none', () => {
    const panel = participantWhatIfPanel(...scenario([]));
    expect(panel.title).toBe('Baseline vs. a what-if');
    expect(panel.notes).toEqual(['No events yet. Add one to compare it with the baseline.']);
  });
});

describe('Administrator tasks', () => {
  it('lists the termination work in date order (sheet 11)', () => {
    expect(lines(adminWhatIfPanel(...scenario([termination()])))).toEqual([
      'Oct 1, 2027 · Record the termination and cancel 2,334 unvested options',
      'Oct 1, 2027 · Reverse $193 of expense on the cancelled options',
      'Oct 2027 · Send the exercise-window notice: 1,666 options, closes Dec 30, 2027',
      'Dec 30, 2027 · Cancel anything still unexercised',
      'To Jan 1, 2028 · Keep treating the officer as an affiliate for Rule 144 sales',
    ]);
  });

  it('adds the exercise inside the window, and nothing is left to cancel (page 13; section 8)', () => {
    expect(lines(adminWhatIfPanel(...scenario([termination()], inWindow)))).toEqual([
      'Oct 1, 2027 · Record the termination and cancel 2,334 unvested options',
      'Oct 1, 2027 · Reverse $193 of expense on the cancelled options',
      'Oct 2027 · Send the exercise-window notice: 1,666 options, closes Dec 30, 2027',
      'Dec 1, 2027 · Process the exercise: withhold $7,409 and deposit $1,911 of employer FICA',
      'Dec 1, 2027 · Book the $3,656 excess tax benefit',
      'To Jan 1, 2028 · Keep treating the officer as an affiliate for Rule 144 sales',
    ]);
  });

  it('runs from closing to the window notice in a deal (page 17)', () => {
    const panel = adminWhatIfPanel(...scenario([cic, termination('2027-09-01')]));
    expect(lines(panel).slice(0, 6)).toEqual([
      'Jun 1, 2027 · Convert the options into acquirer options at the deal ratio',
      "Jun 3, 2027 · File the officer's Form 4 for the converted options",
      'Sep 1, 2027 · Record the termination; 2,417 options accelerate under the double trigger',
      "Sep 1, 2027 · Recognize the rest of the cost at once, at the acquirer's value",
      'Sep 2027 · Send the notice: 4,000 options, window closes Nov 30, 2027',
      'Sep 2027 · Run the Section 280G calculation outside the tool',
    ]);
    expect(panel.notModeled.map((n) => n.label)).toEqual(['Not modeled: replacement-award accounting in the deal, and the Section 280G calculation.']);
  });

  it('reads "No what-if tasks" with no events (sheet 11)', () => {
    expect(adminWhatIfPanel(...scenario([])).notes).toEqual(['No what-if tasks']);
  });
});

describe('Details topics', () => {
  const lenses = ['whatIf'];

  it('explains the window, offers the 12-month window and links the related topics (page 11)', () => {
    const [state, results] = scenario([termination()]);
    const d = detailsFor('whatIf:termination', state, results, 'participant', lenses);
    expect(d.heading).toBe('Post-termination exercise window');
    expect(d.eyebrow).toBe('Selected · What-if · Oct 1, 2027');
    expect(d.body[0]).toContain('You keep the 1,666 vested options, but they must be exercised within 90 days, by Dec 30, 2027');
    expect(d.actions).toEqual([{ label: 'Try a 12-month window', change: { 'settings.whatIf.windows.voluntaryOrWithoutCause': { months: 12 } } }]);
    expect(d.related.map((r) => [r.selection, r.label])).toEqual([
      ['whatIf:topic:isoComparison', 'For comparison: the ISO 3-month limit'],
      ['whatIf:topic:unvestedAtEvents', 'What happens to unvested options'],
    ]);
    const iso = detailsFor(d.related[0].selection, state, results, 'participant', lenses);
    expect(iso.heading).toBe('For comparison: the ISO 3-month limit');
    expect(iso.rule).toBe('IRC §422(a)(2)');
  });

  it('offers no window fix once the exercise is inside the window', () => {
    const [state, results] = scenario([termination()], inWindow);
    expect(detailsFor('whatIf:termination', state, results, 'participant', lenses).actions).toEqual([]);
  });

  it('says there is no window after a termination for cause', () => {
    const [state, results] = scenario([termination('2027-10-01', 'forCause')]);
    const d = detailsFor('whatIf:termination', state, results, 'participant', lenses);
    expect(d.heading).toBe('No exercise window');
    expect(d.body[0]).toContain('ends the window on the last day, Oct 1, 2027');
  });

  it('explains the double trigger and offers a single trigger (page 15)', () => {
    const [state, results] = scenario([cic, termination('2027-09-01')]);
    const d = detailsFor('whatIf:doubleTriggerMet', state, results, 'participant', lenses);
    expect(d.body[0]).toBe(
      "The deal alone didn't speed anything up: the acquirer assumed the options and they kept vesting. Losing your job without cause within 12 months of closing is the second trigger, so all 2,417 unvested options vest on Sep 1, 2027. Your 90-day window starts the same day.",
    );
    expect(d.actions).toEqual([{ label: 'Try a single trigger', change: { 'settings.whatIf.acceleration.type': 'single' } }]);
  });

  it('explains a termination past the protection window (sheet 14)', () => {
    const [state, results] = scenario([cic, termination('2028-08-01')]);
    const d = detailsFor('whatIf:outsideWindow', state, results, 'participant', lenses);
    expect(d.body[0]).toContain('within 12 months of closing. Aug 1, 2028 is past it');
  });

  it('gives the administrator the forfeiture accounting and the acceleration (pages 13 and 17)', () => {
    const [state, results] = scenario([termination()]);
    const d = detailsFor('whatIf:termination', state, results, 'admin', lenses);
    expect(d.heading).toBe('Forfeiture accounting');
    expect(d.body[0]).toContain('Straight-line had booked $7,773; the 1,666 vested options carry $7,580 of grant-date fair value, so $193 is reversed.');
    const window = detailsFor('whatIf:window', state, results, 'admin', lenses);
    expect(window.heading).toBe("Extending the window: why it's a modification");
    expect(window.related.map((r) => r.label)).toEqual(['Affiliate status after leaving']);

    const [dealState, dealResults] = scenario([cic, termination('2027-09-01')]);
    const deal = detailsFor('whatIf:accelerate', dealState, dealResults, 'admin', lenses);
    expect(deal.body[0]).toBe(
      "Before closing, the company had booked $6,254 of the $18,200. After closing, the acquirer measures the assumed options at their fair value on Jun 1, 2027, not at $4.55. Because the double trigger is in the original grant terms, accelerating isn't a modification: whatever cost is left is recognized on Sep 1, 2027, the day the options vest.",
    );
  });
});

describe('the grant strip', () => {
  it('names the event in a purple pill, or counts them (pages 11 and 15)', () => {
    expect(whatIfPill(defaults)).toBeNull();
    expect(whatIfPill({ ...defaults, events: [termination()] })).toBe('What-if: termination Oct 1, 2027');
    expect(whatIfPill({ ...defaults, events: [termination('2027-09-01'), cic] })).toBe('What-if: 2 events');
  });

  it('dims the plan the event cancels', () => {
    const parts = stripParts(...scenario([termination()]));
    expect(parts.filter((p) => p.cancelled).map((p) => p.id)).toEqual(['exercise', 'sale']);
    expect(stripParts(...scenario([termination()], inWindow)).some((p) => p.cancelled)).toBe(false);
  });
});
