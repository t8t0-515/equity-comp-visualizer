import { describe, expect, it } from 'vitest';
import { defaults } from '../../src/state/defaults.js';
import { canOpenLens, focusLens, isValidUi, select, setView, toggleLens } from '../../src/state/ui.js';
import { compute } from '../../src/engine/compute.js';

const withLenses = (lenses, focus) => ({ ...defaults, ui: { ...defaults.ui, lenses, focus } });

describe('lenses (CLAUDE.md 7.8.5 and 7.8.6)', () => {
  it('turns a lens on and gives it focus', () => {
    const next = toggleLens(defaults, 'filings');
    expect(next.ui.lenses).toEqual(['tax', 'filings']);
    expect(next.ui.focus).toBe('filings');
  });

  it('keeps a fourth lens off while three are open', () => {
    const three = withLenses(['tax', 'filings', 'accounting'], 'accounting');
    expect(toggleLens(three, 'whatIf')).toBe(three);
    expect(canOpenLens(three.ui, 'whatIf')).toBe(false);
    expect(canOpenLens(three.ui, 'tax')).toBe(true);
  });

  it('moves focus to the lens turned on most recently when the focused one closes', () => {
    const three = withLenses(['tax', 'accounting', 'filings'], 'filings');
    expect(toggleLens(three, 'filings').ui).toMatchObject({ lenses: ['tax', 'accounting'], focus: 'accounting' });
    expect(toggleLens(three, 'tax').ui).toMatchObject({ lenses: ['accounting', 'filings'], focus: 'filings' });
    expect(toggleLens(defaults, 'tax').ui).toMatchObject({ lenses: [], focus: null });
  });

  it('moves focus only to an open lens', () => {
    const two = withLenses(['tax', 'filings'], 'filings');
    expect(focusLens(two, 'tax').ui.focus).toBe('tax');
    expect(focusLens(two, 'accounting')).toBe(two);
  });

  it('ignores names that aren\'t lenses or views', () => {
    expect(toggleLens(defaults, 'vesting')).toBe(defaults);
    expect(setView(defaults, 'auditor')).toBe(defaults);
  });
});

describe('view and selection', () => {
  it('switches the view without touching anything else', () => {
    const admin = setView(defaults, 'admin');
    expect(admin.ui.view).toBe('admin');
    expect({ ...admin, ui: defaults.ui }).toEqual(defaults);
  });

  it('never changes a number (CLAUDE.md section 8 invariant)', () => {
    const views = [defaults, setView(defaults, 'admin'), toggleLens(toggleLens(defaults, 'filings'), 'accounting'), select(defaults, 'sale')];
    for (const state of views) expect(compute(state)).toEqual(compute(defaults));
  });
});

describe('isValidUi', () => {
  it('accepts what the app writes', () => {
    expect(isValidUi(defaults.ui)).toBe(true);
    expect(isValidUi(withLenses([], null).ui)).toBe(true);
    expect(isValidUi(toggleLens(defaults, 'whatIf').ui)).toBe(true);
  });

  it('rejects what it couldn\'t write', () => {
    expect(isValidUi({ ...defaults.ui, view: 'auditor' })).toBe(false);
    expect(isValidUi({ ...defaults.ui, lenses: ['tax', 'tax'] })).toBe(false);
    expect(isValidUi({ ...defaults.ui, lenses: ['tax', 'filings', 'accounting', 'whatIf'] })).toBe(false);
    expect(isValidUi({ ...defaults.ui, focus: 'filings' })).toBe(false);
    expect(isValidUi({ ...defaults.ui, lenses: [], focus: 'tax' })).toBe(false);
    expect(isValidUi({ ...defaults.ui, dismissed: [1] })).toBe(false);
  });
});
