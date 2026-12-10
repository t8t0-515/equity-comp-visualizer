// The Settings editor's draft (CLAUDE.md section 4, "The editor works on a
// draft"). Pure: the live state and the draft in, change maps and counts out.
//
// The draft is a full copy of state. Only the scenario differs from the live
// state: ui follows the screen (switching the view keeps the draft), and Apply
// writes only the scenario, as one change map, so it's one Undo step.

import { settings } from '../../fields/registry.js';
import { changedPaths, getPath, isEqual, setPath } from '../../state/changes.js';
import { defaults } from '../../state/defaults.js';

// The setting a changed leaf belongs to. A duration is one setting with its
// unit inside ({ days: 90 } → { months: 12 }), so its leaves map back to it.
const settingOf = (path) => settings.find((e) => path === e.path || path.startsWith(`${e.path}.`))?.path ?? path;

/** The scenario's settings that differ: registry paths, and 'events' (the array is one leaf). */
const scenarioPaths = (from, to) => [...new Set(changedPaths({ ...from, ui: null }, { ...to, ui: null }).map(settingOf))];

/**
 * The change map Apply writes: every scenario path the draft changed, with
 * its draft value. applyChanges(state, draftChanges(state, draft)) is the
 * draft's scenario with the live ui.
 */
export function draftChanges(state, draft) {
  return Object.fromEntries(scenarioPaths(state, draft).map((path) => [path, getPath(draft, path)]));
}

/** Opening the editor copies state: the draft starts equal to it. */
export const openDraft = (state) => state;

/** The draft after a change from a field, a fix or a reset arrow. */
export function editDraft(draft, changes) {
  return Object.entries(changes).reduce((d, [path, value]) => setPath(d, path, value), draft);
}

/** The draft following the screen's ui (the view, after "Edit as Administrator"), keeping its edits. */
export const followUi = (draft, state) => (draft.ui === state.ui ? draft : { ...draft, ui: state.ui });

// Events are matched by id: an added, removed or edited event is one change.
function eventChanges(from, to) {
  const before = new Map(from.map((e) => [e.id, e]));
  const after = new Map(to.map((e) => [e.id, e]));
  const ids = new Set([...before.keys(), ...after.keys()]);
  return [...ids].filter((id) => !isEqual(before.get(id), after.get(id))).length;
}

/**
 * How many settings differ between two states: one per registry setting, and
 * one per event added, removed or edited. The header counts from the
 * defaults ("3 changes from the defaults"); Apply counts from the live state
 * ("Apply 3 changes").
 */
export function changeCount(from, to) {
  return changedSettings(from, to).length + eventChanges(from.events, to.events);
}

/** The registry paths whose values differ between two states, in registry order. */
export const changedSettings = (from, to) => settings.filter((e) => !isEqual(getPath(from, e.path), getPath(to, e.path))).map((e) => e.path);

/** Whether a setting differs from the default example: its row is tinted and offers Reset. */
export const changedFromDefault = (draft, path) => !isEqual(getPath(draft, path), getPath(defaults, path));

/** The change a row's reset arrow makes: back to the default example's value. */
export const resetChange = (path) => ({ [path]: getPath(defaults, path) });

/** Whether the draft differs from the live state at all: Cancel and Escape ask first when it does. */
export const isDirty = (state, draft) => scenarioPaths(state, draft).length > 0;
