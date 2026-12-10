// What-if event fields (src/fields/events.js, Settings editor groups sheet 8).

import { describe, expect, it } from 'vitest';
import matrix from '../fixtures/dependency-matrix.json';
import { compute } from '../../src/engine/compute.js';
import { acceptsEvents, BUILT_EVENTS, eventEntries, EVENT_TYPES, newEvent } from '../../src/fields/events.js';
import { acceptsValue, CONTROLS } from '../../src/fields/registry.js';
import { hasKey, lookup } from '../../src/lib/text.js';
import { applyChanges, getPath } from '../../src/state/changes.js';
import { defaults, eventDefaults } from '../../src/state/defaults.js';
import { decodeHash, hashFor } from '../../src/state/urlSync.js';

const withEvents = (events) => ({ ...defaults, events });

describe('event fields', () => {
  it('builds termination and change in control, and lists every type with a name', () => {
    expect(BUILT_EVENTS).toEqual(['termination', 'changeInControl']);
    for (const type of EVENT_TYPES) expect(typeof lookup(`events.types.${type}.name`), type).toBe('string');
  });

  it('gives each field a label, a known control, options with labels, and the Events row’s lens tags', () => {
    const tags = matrix.rows.find((r) => r.setting === 'Events').lenses;
    for (const type of BUILT_EVENTS) {
      for (const entry of eventEntries(newEvent(type, []), 0)) {
        expect(typeof lookup(`${entry.key}.label`), entry.key).toBe('string');
        expect(CONTROLS).toContain(entry.control);
        for (const option of entry.options ?? []) expect(hasKey(`${entry.key}.options.${option}`), `${entry.key} ${option}`).toBe(true);
        expect([...entry.lenses].sort()).toEqual([...tags].sort());
        expect(acceptsValue(entry, entry.default), entry.path).toBe(true);
      }
    }
  });

  it('points each entry at its event in state', () => {
    const state = withEvents([newEvent('changeInControl', []), newEvent('termination', [{ id: 'e1' }])]);
    const entries = state.events.flatMap((e, i) => eventEntries(e, i));
    expect(entries.map((e) => e.path)).toEqual(['events.0.date', 'events.0.dealPrice', 'events.0.treatment', 'events.1.date', 'events.1.reason']);
    expect(entries.map((e) => getPath(state, e.path))).toEqual(['2027-06-01', 30, 'assumed', '2027-10-01', 'withoutCause']);
  });

  it('starts a new event from the walkthrough’s example, with the next free id', () => {
    expect(newEvent('termination', [])).toEqual({ id: 'e1', type: 'termination', ...eventDefaults.termination });
    expect(newEvent('changeInControl', [{ id: 'e1' }, { id: 'e3' }]).id).toBe('e2');
  });
});

describe('events in a link', () => {
  it('round-trips both event types', () => {
    const state = withEvents([newEvent('changeInControl', []), { ...newEvent('termination', [{ id: 'e1' }]), date: '2027-09-01' }]);
    const { state: back, notice } = decodeHash(hashFor(state));
    expect(notice).toBeNull();
    expect(back.events).toEqual(state.events);
  });

  it('keeps a half-typed date or price, for stage 2 to report', () => {
    const state = withEvents([{ ...newEvent('changeInControl', []), dealPrice: '3x' }]);
    expect(decodeHash(hashFor(state)).notice).toBeNull();
    expect(compute(state).findings[0]).toMatchObject({ id: 'mustBePositive', items: ['events.0.dealPrice'] });
  });

  it.each([
    ['an unbuilt type', [{ id: 'e1', type: 'stockSplit', date: '2027-01-01', ratio: 2 }]],
    ['a missing field', [{ id: 'e1', type: 'termination', date: '2027-10-01' }]],
    ['an extra field', [{ id: 'e1', type: 'termination', date: '2027-10-01', reason: 'voluntary', note: 'x' }]],
    ['an unknown reason', [{ id: 'e1', type: 'termination', date: '2027-10-01', reason: 'goodReason' }]],
    ['two events with one id', [newEvent('termination', []), newEvent('changeInControl', [])]],
  ])('turns down %s', (_, events) => {
    expect(acceptsEvents(events)).toBe(false);
    expect(decodeHash(hashFor(withEvents(events))).notice).toBe('unreadable');
  });
});

describe('plan terms', () => {
  it('limits the windows to whole days or months, and accepts zero', () => {
    const run = (changes) => compute({ ...applyChanges(defaults, changes), events: [newEvent('termination', [])] });
    expect(run({ 'settings.whatIf.windows.voluntaryOrWithoutCause.days': 0 }).outcome.window.closes).toBe('2027-10-01');
    expect(run({ 'settings.whatIf.windows.voluntaryOrWithoutCause.days': 30.5 }).findings[0]).toMatchObject({ id: 'wholeNumber' });
    expect(run({ 'settings.whatIf.windows.deathOrDisability.months': 121 }).findings[0]).toMatchObject({ id: 'outOfRange' });
  });
});
