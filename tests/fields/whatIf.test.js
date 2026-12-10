// The What-if settings and event cards (How It Works sheets 6, 10 and 11;
// Settings editor groups sheet 8; walkthrough page 11).

import { describe, expect, it } from 'vitest';
import matrix from '../fixtures/dependency-matrix.json';
import { lensSettingsFields } from '../../src/components/SettingsPanel/LensSettings.jsx';
import { addEventOptions, eventCards } from '../../src/components/SettingsPanel/eventCards.js';
import { displayValue, fieldErrors, fieldHint } from '../../src/components/SettingsPanel/fieldText.js';
import { compute } from '../../src/engine/compute.js';
import { controls } from '../../src/fields/controls.js';
import { acceptsValue, eventEntry, eventFields, fieldAt } from '../../src/fields/registry.js';
import { hasKey } from '../../src/lib/text.js';
import { applyChanges, getPath, setPath } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';
import { addEvent, newEvent, nextEventId, removeEvent } from '../../src/state/events.js';
import { decodeHash, hashFor } from '../../src/state/urlSync.js';

const VOL = 'settings.whatIf.windows.voluntaryOrWithoutCause';
const termination = { id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' };
const withEvents = (events, changes = {}) => ({ ...applyChanges(defaults, changes), events });

describe('event fields', () => {
  it('have content keys, options with labels, and the Events row\'s tags (sheet 11)', () => {
    const events = matrix.rows.find((r) => r.setting === 'Events').lenses;
    for (const [type, templates] of Object.entries(eventFields)) {
      templates.forEach((template) => {
        const entry = eventEntry(template, 0);
        expect(hasKey(`${entry.key}.label`), `${type} ${template.name}`).toBe(true);
        for (const option of entry.options ?? []) expect(hasKey(`${entry.key}.options.${option}`), option).toBe(true);
        expect([...entry.lenses].sort()).toEqual([...events].sort());
        expect(entry.path).toBe(`events.0.${template.name}`);
      });
    }
  });

  it('write into the right event, keeping the list an array', () => {
    const state = withEvents([termination, { ...termination, id: 'e2', date: '2028-01-03' }]);
    const next = applyChanges(state, { 'events.1.reason': 'forCause' });
    expect(Array.isArray(next.events)).toBe(true);
    expect(next.events.map((e) => e.reason)).toEqual(['withoutCause', 'forCause']);
    expect(Array.isArray(setPath([1, 2], '1', 5))).toBe(true);
  });
});

describe('adding and removing events', () => {
  it('starts a new event on the wireframes\' example dates, with the next free id', () => {
    expect(newEvent(defaults, 'termination')).toEqual(termination);
    expect(newEvent(defaults, 'changeInControl')).toEqual({ id: 'e1', type: 'changeInControl', date: '2027-06-01', treatment: 'assumed', dealPrice: 30 });
    expect(nextEventId([{ id: 'e1' }, { id: 'e3' }])).toBe('e2');
  });

  it('starts a year after the grant when the example falls outside its life', () => {
    const late = applyChanges(defaults, { 'grant.date': '2028-02-01' });
    expect(newEvent(late, 'termination').date).toBe('2029-02-01');
  });

  it('adds and removes as one change each, and the outcome follows', () => {
    const added = applyChanges(defaults, addEvent(defaults, 'termination'));
    expect(compute(added).outcome).toMatchObject({ kept: 1666, forfeited: 2334 });
    expect(applyChanges(added, removeEvent(added, 0)).events).toEqual([]);
  });

  it('lists all nine types, with the seven not built yet as Next (sheet 14)', () => {
    const options = addEventOptions('participant');
    expect(options).toHaveLength(9);
    expect(options.filter((o) => !o.next).map((o) => o.label)).toEqual(['Termination', 'Change in control']);
  });
});

describe('event cards (Settings editor groups sheet 8, walkthrough page 11)', () => {
  const state = withEvents([termination]);
  const results = compute(state);

  it('gives the participant the window from the plan and the result', () => {
    const [card] = eventCards(state, results, 'participant');
    expect(card).toMatchObject({ title: 'Termination', window: 'From the plan · Dec 30, 2027' });
    expect(card.result).toBe('Keeps 1,666 vested · forfeits 2,334 · window closes Dec 30, 2027 · affiliate until Jan 1, 2028');
    expect(card.entries.map((e) => e.path)).toEqual(['events.0.date', 'events.0.reason']);
  });

  it('gives the administrator the window length from the plan', () => {
    expect(eventCards(state, results, 'admin')[0].window).toBe('90 days · from the plan');
    const forCause = withEvents([{ ...termination, reason: 'forCause' }]);
    expect(eventCards(forCause, compute(forCause), 'admin')[0].window).toBe('None · from the plan');
  });

  it('says what a change in control does, and names a cash-out as Not modeled', () => {
    const deal = { id: 'e2', type: 'changeInControl', date: '2027-06-01', treatment: 'assumed', dealPrice: 30 };
    const both = withEvents([deal, { ...termination, date: '2027-09-01' }]);
    expect(eventCards(both, compute(both), 'participant')[0].result).toBe('Assumed · $30.00 deal · 2,417 unvested options accelerate on Sep 1, 2027');
    const single = withEvents([deal], { 'settings.whatIf.acceleration.type': 'single' });
    expect(eventCards(single, compute(single), 'participant')[0].result).toBe('Assumed · $30.00 deal · all 2,667 unvested options vest at closing');
    const cash = withEvents([{ ...deal, treatment: 'cashOut' }]);
    const [card] = eventCards(cash, compute(cash), 'participant');
    expect(card).toMatchObject({ result: null, notModeled: 'Not modeled: a cash-out or cancellation' });
  });
});

describe('plan terms (sheet 6, editor group 8)', () => {
  it('shows the administrator every plan term, and the participant the baseline switch and acceleration', () => {
    const admin = lensSettingsFields('whatIf', defaults, compute(defaults), 'admin').map((e) => e.path);
    expect(admin).toEqual([
      'settings.whatIf.showBaseline',
      VOL,
      'settings.whatIf.windows.deathOrDisability',
      'settings.whatIf.windows.forCause',
      'settings.whatIf.extendWindow',
      'settings.whatIf.acceleration.type',
      'settings.whatIf.acceleration.windowMonths',
      'fixed.rule144Lookback',
    ]);
    const participant = lensSettingsFields('whatIf', defaults, compute(defaults), 'participant').map((e) => e.path);
    expect(participant).toEqual(['settings.whatIf.showBaseline', 'settings.whatIf.acceleration.type', 'settings.whatIf.acceleration.windowMonths', 'fixed.rule144Lookback']);
  });

  it('hides the acceleration window unless the trigger is double', () => {
    const single = applyChanges(defaults, { 'settings.whatIf.acceleration.type': 'single' });
    expect(lensSettingsFields('whatIf', single, compute(single), 'admin').map((e) => e.path)).not.toContain('settings.whatIf.acceleration.windowMonths');
  });

  it('shows windows with their units, and none for cause', () => {
    expect(displayValue(fieldAt(VOL), { days: 90 }, 'admin')).toBe('90 days');
    expect(displayValue(fieldAt('settings.whatIf.windows.deathOrDisability'), { months: 12 }, 'admin')).toBe('12 months');
    expect(displayValue(fieldAt('settings.whatIf.windows.forCause'), null, 'admin')).toBe('None');
    expect(fieldHint(fieldAt('settings.whatIf.acceleration.windowMonths'), defaults, compute(defaults), 'admin')).toBe('After a change in control, 3 to 24 months');
  });

  it('reads a typed window in the unit the plan states it', () => {
    const d = controls.duration;
    expect(d.display({ months: 12 })).toBe('12');
    expect(d.toValue(60, { days: 90 })).toEqual({ days: 60 });
    expect(d.toValue(6, { months: 12 })).toEqual({ months: 6 });
    expect(d.toValue(30, null)).toEqual({ days: 30 });
  });

  it('makes a window that isn\'t a whole number of 1 or more an input error', () => {
    for (const bad of ['abc', { days: 0 }, { days: 2.5 }]) {
      const state = applyChanges(defaults, { [VOL]: bad });
      const r = compute(state);
      expect(r.status).toBe('inputError');
      expect(fieldErrors(fieldAt(VOL), r, 'admin')[0].message).toBe('Enter a whole number of days or months, 1 or more.');
    }
    expect(compute(applyChanges(defaults, { 'settings.whatIf.windows.forCause': { days: 30 } })).status).toBe('ok');
  });

  it('accepts a unit change and an unset switch in a link', () => {
    expect(acceptsValue(fieldAt(VOL), { months: 12 })).toBe(true);
    expect(acceptsValue(fieldAt('settings.whatIf.extendWindow'), null)).toBe(true);
    const state = withEvents([termination], { [VOL]: { months: 12 }, 'settings.whatIf.extendWindow': true });
    const { state: back, notice } = decodeHash(hashFor(state));
    expect(notice).toBeNull();
    expect(back.events).toEqual([termination]);
    expect(getPath(back, VOL)).toEqual({ months: 12 });
  });

  it('makes a deal price that isn\'t above $0 an input error', () => {
    const r = compute(withEvents([{ id: 'e1', type: 'changeInControl', date: '2027-06-01', treatment: 'assumed', dealPrice: 0 }]));
    expect(r.findings.find((f) => f.level === 'inputError')).toMatchObject({ id: 'mustBePositive', items: ['events.0.dealPrice'] });
  });
});
