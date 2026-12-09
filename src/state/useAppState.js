// The one state object and its Undo history (CLAUDE.md section 4).
//
// A store is { state, past }. Each entry of past is one Undo step: the state
// before and after a change the reader made to the scenario (a field edit, a
// fix, Reset, a dismissal, an applied draft). Switching the view, turning
// lenses on or off, moving focus and selecting aren't steps, and Undo leaves
// them as they are unless the step itself changed them (Reset changes the
// lenses). Otherwise Undo restores the state before the step exactly.
//
// The transitions are pure and tested; useAppState wraps them in a reducer.

import { useMemo, useReducer } from 'react';
import { applyChanges, isEqual } from './changes.js';
import { defaults } from './defaults.js';
import { focusLens, select, setView, toggleLens } from './ui.js';

export const UNDO_LIMIT = 100;

// Parts of ui that change without an Undo step.
const PRESENTATION = ['view', 'lenses', 'focus', 'selection'];

export const createStore = (state) => ({ state, past: [] });

/**
 * One Undo step, unless nothing changed. Changes that carry the same coalesce
 * key as the last step join it: every keystroke of one visit to a field is one
 * step. A change that returns to where that step began removes it.
 */
function step(store, next, coalesce = null) {
  const last = store.past.at(-1);
  if (coalesce && last?.coalesce === coalesce && last.after === store.state) {
    const rest = store.past.slice(0, -1);
    if (isEqual(next, last.before)) return { state: last.before, past: rest };
    return { state: next, past: [...rest, { ...last, after: next }] };
  }
  if (isEqual(next, store.state)) return store;
  return { state: next, past: [...store.past, { before: store.state, after: next, coalesce }].slice(-UNDO_LIMIT) };
}

/** A change to the view, lenses, focus or selection: no Undo step. */
function present(store, next) {
  return next === store.state ? store : { ...store, state: next };
}

/** Back to the default example, keeping the view (CLAUDE.md 7.11.3). */
export function resetState(state) {
  return { ...defaults, ui: { ...defaults.ui, view: state.ui.view } };
}

/** Whether Reset would change anything: the view and selection don't count. */
export function canReset(state) {
  const ignore = (s) => ({ ...s, ui: { ...s.ui, view: null, selection: null } });
  return !isEqual(ignore(state), ignore(defaults));
}

/**
 * Whether the scenario differs from the shared link the page was opened from
 * (sheet 17E). Only what Undo tracks counts: switching the view, opening
 * lenses or moving focus isn't a change to the scenario.
 */
export function changedSinceLink(state, linked) {
  if (!linked) return false;
  const scenario = (s) => ({ ...s, ui: { dismissed: s.ui.dismissed } });
  return !isEqual(scenario(state), scenario(linked));
}

export function undo(store) {
  const last = store.past.at(-1);
  if (!last) return store;
  const ui = { ...last.before.ui };
  for (const key of PRESENTATION) {
    if (isEqual(last.before.ui[key], last.after.ui[key])) ui[key] = store.state.ui[key];
  }
  return { state: { ...last.before, ui }, past: store.past.slice(0, -1) };
}

export function reduce(store, action) {
  switch (action.type) {
    case 'change':
      return step(store, applyChanges(store.state, action.changes), action.coalesce ?? null);
    case 'reset':
      return step(store, resetState(store.state));
    case 'undo':
      return undo(store);
    case 'setView':
      return present(store, setView(store.state, action.view));
    case 'toggleLens':
      return present(store, toggleLens(store.state, action.lens));
    case 'focusLens':
      return present(store, focusLens(store.state, action.lens));
    case 'select':
      return present(store, select(store.state, action.selection));
    case 'load':
      // A link opened in this tab starts fresh, with no Undo history.
      return createStore(action.state);
    default:
      throw new Error(`Unknown action: ${action.type}`);
  }
}

/** The app's state, whether Undo has a step, and the actions that change it. */
export function useAppState(initialState) {
  const [store, dispatch] = useReducer(reduce, initialState, createStore);
  const actions = useMemo(
    () => ({
      change: (changes, coalesce = null) => dispatch({ type: 'change', changes, coalesce }),
      reset: () => dispatch({ type: 'reset' }),
      undo: () => dispatch({ type: 'undo' }),
      setView: (view) => dispatch({ type: 'setView', view }),
      toggleLens: (lens) => dispatch({ type: 'toggleLens', lens }),
      focusLens: (lens) => dispatch({ type: 'focusLens', lens }),
      select: (selection) => dispatch({ type: 'select', selection }),
      load: (state) => dispatch({ type: 'load', state }),
    }),
    [],
  );
  return { state: store.state, canUndo: store.past.length > 0, actions };
}
