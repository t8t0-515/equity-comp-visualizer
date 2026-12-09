import { describe, expect, it } from 'vitest';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';
import { canReset, changedSinceLink, createStore, reduce, resetState, UNDO_LIMIT } from '../../src/state/useAppState.js';

const run = (store, ...actions) => actions.reduce(reduce, store);
const change = (changes) => ({ type: 'change', changes });

describe('Undo', () => {
  it('restores the state before a change exactly', () => {
    const store = run(createStore(defaults), change({ 'grant.options': 5000 }));
    expect(store.state.grant.options).toBe(5000);
    const undone = run(store, { type: 'undo' });
    expect(undone.state).toEqual(defaults);
    expect(undone.past).toEqual([]);
  });

  it('makes a change map one step, however many fields it sets', () => {
    const store = run(createStore(defaults), change({ 'plan.sale.date': '2029-04-26', 'plan.sale.price': 30 }));
    expect(store.past).toHaveLength(1);
    expect(run(store, { type: 'undo' }).state).toEqual(defaults);
  });

  it('gives the same state as the same changes one at a time', () => {
    const together = run(createStore(defaults), change({ 'grant.options': 5000, 'grant.strike': 12 }));
    const apart = run(createStore(defaults), change({ 'grant.options': 5000 }), change({ 'grant.strike': 12 }));
    expect(together.state).toEqual(apart.state);
  });

  it('adds no step when nothing changes', () => {
    const store = run(createStore(defaults), change({ 'grant.options': 4000 }));
    expect(store.past).toHaveLength(0);
    expect(run(store, { type: 'undo' })).toBe(store);
  });

  it('doesn\'t count the view, lenses, focus or selection as steps, and keeps them', () => {
    const store = run(
      createStore(defaults),
      change({ 'grant.options': 5000 }),
      { type: 'setView', view: 'admin' },
      { type: 'toggleLens', lens: 'filings' },
      { type: 'select', selection: 'sale' },
    );
    expect(store.past).toHaveLength(1);
    const undone = run(store, { type: 'undo' });
    expect(undone.state.grant.options).toBe(4000);
    expect(undone.state.ui).toEqual({ ...defaults.ui, view: 'admin', lenses: ['tax', 'filings'], focus: 'filings', selection: 'sale' });
  });

  it('makes one step of one visit to a field, however many keystrokes', () => {
    const typed = (n) => ({ type: 'change', changes: { 'grant.options': n }, coalesce: 'grant.options#1' });
    const store = run(createStore(defaults), typed(5), typed(50), typed(500), typed(5000));
    expect(store.past).toHaveLength(1);
    expect(store.state.grant.options).toBe(5000);
    expect(run(store, { type: 'undo' }).state).toEqual(defaults);
  });

  it('starts a new step for a new visit, or after another change', () => {
    const typed = (n, visit) => ({ type: 'change', changes: { 'grant.options': n }, coalesce: `grant.options#${visit}` });
    expect(run(createStore(defaults), typed(5000, 1), typed(6000, 2)).past).toHaveLength(2);
    expect(run(createStore(defaults), typed(5000, 1), change({ 'grant.strike': 12 }), typed(6000, 1)).past).toHaveLength(3);
  });

  it('drops the step when typing returns to where it began', () => {
    const typed = (n) => ({ type: 'change', changes: { 'grant.options': n }, coalesce: 'grant.options#1' });
    const store = run(createStore(defaults), typed(400), typed(4000));
    expect(store.past).toHaveLength(0);
    expect(store.state).toEqual(defaults);
  });

  it('keeps at most the last steps', () => {
    let store = createStore(defaults);
    for (let n = 1; n <= UNDO_LIMIT + 5; n += 1) store = reduce(store, change({ 'grant.options': 4000 + n }));
    expect(store.past).toHaveLength(UNDO_LIMIT);
  });
});

describe('Reset (CLAUDE.md 7.11.3)', () => {
  const edited = applyChanges(defaults, {
    'grant.options': 5000,
    'ui.view': 'admin',
    'ui.lenses': ['filings', 'accounting'],
    'ui.focus': 'accounting',
    'ui.dismissed': ['discountedOption:{}'],
  });

  it('returns to the default example and keeps the view', () => {
    expect(resetState(edited)).toEqual({ ...defaults, ui: { ...defaults.ui, view: 'admin' } });
  });

  it('is one Undo step that brings back the lenses it closed', () => {
    const store = run(createStore(edited), { type: 'reset' });
    expect(store.past).toHaveLength(1);
    expect(run(store, { type: 'undo' }).state).toEqual(edited);
  });

  it('shows only when it would change something besides the view and selection', () => {
    expect(canReset(defaults)).toBe(false);
    expect(canReset(applyChanges(defaults, { 'ui.view': 'admin', 'ui.selection': 'sale' }))).toBe(false);
    expect(canReset(applyChanges(defaults, { 'ui.lenses': [], 'ui.focus': null }))).toBe(true);
    expect(canReset(edited)).toBe(true);
  });
});

describe('changed since the shared link (sheet 17E)', () => {
  const linked = applyChanges(defaults, { 'plan.sale.date': '2029-04-26' });

  it('is false without a link, and until the scenario changes', () => {
    expect(changedSinceLink(linked, null)).toBe(false);
    expect(changedSinceLink(linked, linked)).toBe(false);
  });

  it('ignores the view, lenses, focus and selection', () => {
    const looked = applyChanges(linked, { 'ui.view': 'admin', 'ui.lenses': ['filings'], 'ui.focus': 'filings', 'ui.selection': 'sale' });
    expect(changedSinceLink(looked, linked)).toBe(false);
  });

  it('counts any change Undo tracks, Reset and dismissals included', () => {
    expect(changedSinceLink(applyChanges(linked, { 'plan.sale.date': '2029-05-01' }), linked)).toBe(true);
    expect(changedSinceLink(resetState(linked), linked)).toBe(true);
    expect(changedSinceLink(applyChanges(linked, { 'ui.dismissed': ['discountedOption:{}'] }), linked)).toBe(true);
  });
});

describe('loading a link', () => {
  it('replaces the state and starts a fresh history', () => {
    const store = run(createStore(defaults), change({ 'grant.options': 5000 }));
    const linked = applyChanges(defaults, { 'grant.strike': 12 });
    const loaded = run(store, { type: 'load', state: linked });
    expect(loaded).toEqual({ state: linked, past: [] });
  });

  it('refuses an unknown action', () => {
    expect(() => reduce(createStore(defaults), { type: 'teleport' })).toThrow(/Unknown action/);
  });
});
