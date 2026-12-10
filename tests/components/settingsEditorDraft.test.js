import { describe, expect, it } from 'vitest';
import { compute } from '../../src/engine/compute.js';
import { applyChanges, getPath } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';
import { createStore, reduce } from '../../src/state/useAppState.js';
import {
  changeCount,
  changedFromDefault,
  changedSettings,
  draftChanges,
  editDraft,
  followUi,
  isDirty,
  resetChange,
} from '../../src/components/SettingsEditor/draft.js';
import { fieldNotes, findingField, impact } from '../../src/components/SettingsEditor/impact.js';

const termination = { id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' };

// Settings editor screen 2: exercise and sell all 2,083 vested, sale moved past the blackout.
const screen2 = { 'plan.exercise.shares': 2083, 'plan.sale.date': '2029-05-01' };

const preview = (state, changes, view = state.ui.view) => {
  const draft = editDraft(state, changes);
  return impact({ state, results: compute(state), draft, draftResults: compute(draft), changes: changeCount(state, draft), view });
};

const rowText = (row) => [row.prefix, row.from, '→', row.to, row.unit].filter(Boolean).join(' ');
const card = (result, lens) => result.cards.find((c) => c.lens === lens);
const rows = (result, lens) => Object.fromEntries([...card(result, lens).rows, ...(card(result, lens).more?.rows ?? [])].map((r) => [r.label, rowText(r)]));

describe('the draft (CLAUDE.md section 4)', () => {
  it('lists only what the draft changed, and Apply is one Undo step equal to the changes made one at a time', () => {
    const draft = editDraft(defaults, screen2);
    const changes = draftChanges(defaults, draft);
    expect(changes).toEqual(screen2);

    const applied = reduce(createStore(defaults), { type: 'change', changes });
    const oneAtATime = Object.entries(screen2).reduce((store, [path, value]) => reduce(store, { type: 'change', changes: { [path]: value } }), createStore(defaults));
    expect(applied.state).toEqual(oneAtATime.state);
    expect(compute(applied.state)).toEqual(compute(oneAtATime.state));
    expect(applied.past).toHaveLength(1);
    expect(reduce(applied, { type: 'undo' }).state).toEqual(defaults);
  });

  it('keeps a duration as one setting when its unit changes', () => {
    const path = 'settings.whatIf.windows.voluntaryOrWithoutCause';
    const draft = editDraft(defaults, { [path]: { months: 12 } });
    expect(draftChanges(defaults, draft)).toEqual({ [path]: { months: 12 } });
    expect(getPath(applyChanges(defaults, draftChanges(defaults, draft)), path)).toEqual({ months: 12 });
    expect(changeCount(defaults, draft)).toBe(1);
  });

  it('writes events as one array, and counts each event added, removed or edited once', () => {
    const one = editDraft(defaults, { events: [termination] });
    expect(draftChanges(defaults, one)).toEqual({ events: [termination] });
    expect(changeCount(defaults, one)).toBe(1);
    const moved = editDraft(one, { 'events.0.date': '2027-11-01' });
    expect(changeCount(one, moved)).toBe(1);
    expect(changeCount(defaults, editDraft(one, { 'plan.sale.date': '2029-05-01' }))).toBe(2);
  });

  it('ignores the view, lenses and focus: switching to the Administrator view keeps the draft (screen 5)', () => {
    const draft = editDraft(defaults, { 'settings.tax.participant.bracket': 0.35 });
    const admin = applyChanges(defaults, { 'ui.view': 'admin' });
    const followed = followUi(draft, admin);
    expect(followed.ui.view).toBe('admin');
    expect(followed.settings.tax.participant.bracket).toBe(0.35);
    expect(draftChanges(admin, followed)).toEqual({ 'settings.tax.participant.bracket': 0.35 });
    expect(isDirty(admin, applyChanges(admin, { 'ui.lenses': ['tax', 'filings'] }))).toBe(false);
  });

  it('counts from the defaults for the header and from the live state for Apply', () => {
    const live = applyChanges(defaults, { 'plan.sale.date': '2029-05-01' });
    const draft = editDraft(live, { 'plan.exercise.shares': 2083 });
    expect(changeCount(defaults, draft)).toBe(2);
    expect(changeCount(live, draft)).toBe(1);
    expect(changedSettings(defaults, draft)).toEqual(['plan.exercise.shares', 'plan.sale.date']);
    expect(changedFromDefault(draft, 'plan.sale.date')).toBe(true);
    expect(changedFromDefault(draft, 'plan.sale.price')).toBe(false);
    expect(editDraft(draft, resetChange('plan.sale.date')).plan.sale.date).toBe('2029-04-10');
  });
});

describe('the impact preview (Settings editor screens 2, 5 and 6)', () => {
  it('waits for nothing until something changes', () => {
    expect(preview(defaults, {})).toEqual({ status: 'none', text: 'No changes yet. Edit any field to see what it would move.' });
  });

  it('lists what screen 2 changes, by lens, old to new', () => {
    const result = preview(defaults, screen2);
    expect(result.status).toBe('ok');
    expect(result.cards.map((c) => c.lens)).toEqual(['tax', 'filings', 'accounting']);

    const tax = card(result, 'tax');
    expect(tax.rows.map((r) => [r.label, rowText(r)])).toEqual([
      ['Ordinary income', '$30,000 → $31,245'],
      ['Withheld at exercise', '$8,895 → $9,264'],
      ['Long-term gain', '$14,000 → $14,581'],
      ['Net to you', '$29,473 → $30,697'],
    ]);
    expect(tax.more.text).toBe('+ 2 more: extra at filing, cash needed');
    expect(tax.note).toBeNull();

    const filings = card(result, 'filings');
    expect(filings.rows.map((r) => [r.label, rowText(r)])).toEqual([
      ['Form 4 for the exercise', '2,000 → 2,083 shares'],
      ['Form 4 for the sale', 'due Apr 12 → May 3, 2029'],
    ]);
    expect(filings.findings).toEqual([{ id: 'saleInBlackout', level: 'conflict', change: 'cleared', name: 'Blackout conflict', text: 'Cleared' }]);

    const accounting = card(result, 'accounting');
    expect(accounting.note).toBe('Expense unchanged');
    expect(accounting.rows.map((r) => [r.label, rowText(r)])).toEqual([
      ['Excess tax benefit', '$4,389 → $4,571'],
      ['Exercise entry, cash', '$20,000 → $20,830'],
    ]);

    expect(result.parts.map((p) => p.text)).toEqual(['9 values change', '1 date moves', '1 conflict clears']);
    expect(result.unchangedCard).toBeNull();
    expect(result.note).toBeNull();
  });

  it("shows a participant's own rate moving the estimates, not withholding (screen 5)", () => {
    const result = preview(defaults, { 'settings.tax.participant.bracket': 0.35 });
    expect(rows(result, 'tax')).toEqual({ 'Extra federal tax at filing': '$3,000 → $3,900', 'Net to you': '$29,473 → $28,573' });
    expect(card(result, 'tax').note).toBe('Withholding unchanged');
    expect(result.unchangedCard).toEqual({ lenses: ['filings', 'accounting'], title: 'Filings and Accounting', text: 'No change' });
    expect(result.parts.map((p) => p.text)).toEqual(['2 values change']);
    expect(result.note).toBe('Withholding stays $8,895: the company sets it');
  });

  it('moves expense forward under IFRS 2 and sends the excess to equity (screen 6)', () => {
    const admin = applyChanges(defaults, { 'ui.view': 'admin' });
    const result = preview(admin, { 'settings.accounting.standard': 'ifrs2' });
    expect(result.cards.map((c) => c.lens)).toEqual(['accounting']);
    const all = rows(result, 'accounting');
    expect(all['2026 expense']).toBe('$4,372 → $9,460');
    expect(all['Excess tax benefit goes to']).toBe('income tax expense → equity (IAS 12)');
    expect(all['Total cost']).toBeUndefined();
    expect(result.unchangedCard.title).toBe('Tax and Filings');
    expect(result.note).toBe('Tax and Filings unchanged');
  });

  it('reads None for what one side no longer has', () => {
    const result = preview(defaults, { 'plan.sale.enabled': false });
    expect(rows(result, 'tax')['Long-term gain']).toBe('$14,000 → None');
    expect(rows(result, 'filings')['Form 4 for the sale']).toBe('due Apr 12, 2029 → None');
    expect(rows(result, 'filings')['Form 144']).toBe('Required → None');
  });

  it('adds a What-if card when either side has an event', () => {
    const result = preview(defaults, { events: [termination] });
    expect(rows(result, 'whatIf')).toEqual({ 'Options kept': '4,000 → 1,666', Forfeited: '0 → 2,334', 'Last day to exercise': 'None → Dec 30, 2027' });
    expect(rows(result, 'accounting')['Reversal on termination']).toBe('None → $193');
  });

  it('waits while the draft has an input error (screen 3)', () => {
    const result = preview(defaults, { 'plan.exercise.shares': 2100 });
    expect(result).toMatchObject({ status: 'waiting', errors: 1, fixFirst: 'Fix the error to see the impact.' });
  });
});

describe('notes under fields (screens 1 and 2)', () => {
  const notes = (state, changes) => {
    const draft = editDraft(state, changes);
    return fieldNotes({ state, results: compute(state), draftResults: compute(draft), view: state.ui.view });
  };

  it('puts a conflict under the field its fix changes', () => {
    expect(notes(defaults, {}).get('plan.sale.date')).toEqual([
      { id: 'saleInBlackout', level: 'conflict', kind: 'open', text: 'Falls in the blackout, Mar 15 – Apr 25' },
    ]);
  });

  it('says when the draft clears it', () => {
    expect(notes(defaults, screen2).get('plan.sale.date')).toEqual([{ id: 'saleInBlackout', level: 'conflict', kind: 'cleared', text: 'Clears the blackout conflict' }]);
  });

  it('finds the field from the fix, or else from the item', () => {
    expect(findingField({ fix: { change: { 'grant.strike': 10 } }, items: ['grant'] })).toBe('grant.strike');
    expect(findingField({ fix: null, items: ['exercise'] })).toBe('plan.exercise.shares');
    expect(findingField({ fix: null, items: ['window'] })).toBeNull();
  });
});
