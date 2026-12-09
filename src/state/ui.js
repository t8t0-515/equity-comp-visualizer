// How the reader looks at the scenario: the view, the open lenses, the lens in
// focus and the selection (CLAUDE.md section 4, "View, focus and lenses never
// change a number"). Pure transitions on state.ui; the engine never reads it.

export const VIEWS = ['participant', 'admin'];

// Display order of the lens buttons and bands.
export const LENSES = ['tax', 'filings', 'accounting', 'whatIf'];

// At most three bands are open at once (CLAUDE.md 7.8.5).
export const MAX_OPEN_LENSES = 3;

const withUi = (state, changes) => ({ ...state, ui: { ...state.ui, ...changes } });

export function setView(state, view) {
  if (!VIEWS.includes(view) || state.ui.view === view) return state;
  return withUi(state, { view });
}

/**
 * Turns a lens on or off. ui.lenses keeps the order lenses were turned on.
 * Turning one on moves focus to it (CLAUDE.md 7.8.6); with three open, a
 * fourth stays off. Turning off the lens in focus moves focus to the lens
 * turned on most recently of those still open, or to none.
 */
export function toggleLens(state, lens) {
  if (!LENSES.includes(lens)) return state;
  const { lenses, focus } = state.ui;
  if (lenses.includes(lens)) {
    const rest = lenses.filter((l) => l !== lens);
    return withUi(state, { lenses: rest, focus: focus === lens ? (rest.at(-1) ?? null) : focus });
  }
  if (lenses.length >= MAX_OPEN_LENSES) return state;
  return withUi(state, { lenses: [...lenses, lens], focus: lens });
}

/** Clicking an open lens's band label, chip or bar gives it focus (CLAUDE.md 7.8.6). */
export function focusLens(state, lens) {
  if (!state.ui.lenses.includes(lens) || state.ui.focus === lens) return state;
  return withUi(state, { focus: lens });
}

export function select(state, selection) {
  return state.ui.selection === selection ? state : withUi(state, { selection });
}

/** Whether a lens button can be turned on: it is open already, or fewer than three are. */
export const canOpenLens = (ui, lens) => ui.lenses.includes(lens) || ui.lenses.length < MAX_OPEN_LENSES;

/** True for a ui object this app could have written. Used to check share links. */
export function isValidUi(ui) {
  const { view, lenses, focus, dismissed } = ui;
  if (!VIEWS.includes(view)) return false;
  if (!Array.isArray(lenses) || lenses.length > MAX_OPEN_LENSES) return false;
  if (new Set(lenses).size !== lenses.length || !lenses.every((l) => LENSES.includes(l))) return false;
  if (lenses.length === 0 ? focus !== null : !lenses.includes(focus)) return false;
  return Array.isArray(dismissed) && dismissed.every((d) => typeof d === 'string');
}
