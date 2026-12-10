// The Settings editor and the side panel draw every setting from one registry
// entry (CLAUDE.md section 4), so a label, limit or lock can't differ between
// them; and an applied draft is one Undo step equal to the same changes made
// one at a time.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SettingsEditor } from '../../src/components/SettingsEditor/SettingsEditor.jsx';
import { changeCount, draftChanges, editDraft } from '../../src/components/SettingsEditor/draft.js';
import { Field } from '../../src/components/SettingsPanel/Field.jsx';
import { compute } from '../../src/engine/compute.js';
import { groups } from '../../src/fields/groups.js';
import { fieldAt, inSidePanel, isShown, READ_ONLY_CONTROLS } from '../../src/fields/registry.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';
import { VIEWS } from '../../src/state/ui.js';
import { createStore, reduce } from '../../src/state/useAppState.js';

const noop = () => {};
const first = (markup, cls) => new RegExp(`class="${cls}"[^>]*>([^<]*)<`).exec(markup)?.[1] ?? null;

const editorFor = (state, group) =>
  renderToStaticMarkup(
    <SettingsEditor
      view={state.ui.view}
      state={state}
      base={{ state, results: compute(state) }}
      start={{ group, field: null }}
      onApply={noop}
      onClose={noop}
      onSetView={noop}
    />,
  );

describe('the side panel and the editor (CLAUDE.md section 4)', () => {
  const ifrs = applyChanges(defaults, { 'settings.accounting.standard': 'ifrs2' });
  const states = VIEWS.flatMap((view) => [defaults, ifrs].map((s) => applyChanges(s, { 'ui.view': view })));

  it('render the same label, limits and lock for each field', () => {
    let compared = 0;
    for (const state of states) {
      const results = compute(state);
      for (const group of groups) {
        const editor = editorFor(state, group.id);
        const entries = group.sections.flatMap((s) => s.fields).map(fieldAt);
        for (const entry of entries) {
          if (!inSidePanel(entry) || !isShown(entry, state)) continue;
          const panel = renderToStaticMarkup(<Field entry={entry} view={state.ui.view} state={state} results={results} onChange={noop} />);
          const label = first(panel, 'field-label');
          expect(editor, `${entry.path} label`).toContain(`>${label}<`);
          if (READ_ONLY_CONTROLS.includes(entry.control)) continue;
          // The side panel's hint is the lock's reason while locked; the editor
          // shows the reason under the control and the field's hint beside it.
          const hint = first(panel, 'field-hint');
          if (hint) expect(editor, `${entry.path} hint`).toContain(`>${hint}<`);
          const lock = first(panel, 'read-only locked');
          if (lock) expect(editor, `${entry.path} lock`).toContain(`>${lock}<`);
          compared += 1;
        }
      }
    }
    expect(compared).toBeGreaterThan(100);
  });

  it('opens on the group asked for, with nothing changed', () => {
    const markup = editorFor(defaults, 'plan');
    expect(markup).toContain('<h3>Exercise and sale</h3>');
    expect(markup).toContain('No changes');
    expect(markup).toContain('No changes yet. Edit any field to see what it would move.');
    expect(markup).toContain('aria-disabled="true">Apply</button>');
  });

  it('gives the editor its own ids, apart from the side panel', () => {
    const markup = editorFor(defaults, 'plan');
    expect(markup).toContain('id="editor-field-plan-exercise-date"');
    expect(markup).not.toContain('id="field-plan-exercise-date"');
  });
});

describe('applying a draft (CLAUDE.md section 4)', () => {
  const edits = [
    { 'grant.options': 5000 },
    { 'vesting.lengthMonths': 36 },
    { 'plan.sale.price': 40 },
    { 'settings.tax.participant.bracket': 0.24 },
    { 'settings.filings.windowCloseDay': 10 },
    { 'settings.accounting.volatility': 0.5 },
    { 'settings.whatIf.windows.voluntaryOrWithoutCause': { months: 3 } },
    { events: [{ id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' }] },
  ];
  const live = applyChanges(defaults, { 'ui.lenses': ['tax', 'accounting'], 'ui.focus': 'accounting' });
  const draft = edits.reduce(editDraft, live);

  it('equals making the same changes one at a time', () => {
    const changes = draftChanges(live, draft);
    expect(changeCount(live, draft)).toBe(edits.length);
    const applied = reduce(createStore(live), { type: 'change', changes });
    const oneByOne = edits.reduce((store, change) => reduce(store, { type: 'change', changes: change }), createStore(live));
    expect(applied.state).toEqual(oneByOne.state);
    expect(compute(applied.state)).toEqual(compute(oneByOne.state));
  });

  it('is one Undo step, and Undo restores the state before Apply exactly', () => {
    const applied = reduce(createStore(live), { type: 'change', changes: draftChanges(live, draft) });
    expect(applied.past).toHaveLength(1);
    expect(reduce(applied, { type: 'undo' }).state).toEqual(live);
  });
});
