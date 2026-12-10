// The Settings editor's links and marks on the main screen (Settings editor
// screens 1 and 4): strip parts open their setting, and after Apply a green
// note, "Updated" bands and dots on closed lenses say what moved.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AppliedNote } from '../../src/components/SettingsEditor/AppliedNote.jsx';
import { appliedNote } from '../../src/components/SettingsEditor/impact.js';
import { GrantStrip } from '../../src/components/GrantStrip/GrantStrip.jsx';
import { stripParts } from '../../src/components/GrantStrip/phrases.js';
import { LensBar } from '../../src/components/LensBar/LensBar.jsx';
import { Timeline } from '../../src/components/Timeline/Timeline.jsx';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const noop = () => {};
const text = (markup) => markup.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
const shownFor = (state) => ({ state, results: compute(state) });

describe('the grant strip as links into the editor (screen 1)', () => {
  it('opens each part at its own setting', () => {
    expect(Object.fromEntries(stripParts(defaults, compute(defaults)).map((p) => [p.id, p.field]))).toEqual({
      grant: 'grant.options',
      granted: 'grant.date',
      vesting: 'vesting.schedule',
      exercise: 'plan.exercise.date',
      sale: 'plan.sale.date',
      holder: 'holder.type',
    });
    const noExercise = applyChanges(defaults, { 'plan.exercise.enabled': false });
    expect(stripParts(noExercise, compute(noExercise)).find((p) => p.id === 'exercise').field).toBe('plan.exercise.enabled');
  });

  it('draws the parts as buttons, and the accounting pill as one only for the administrator', () => {
    const props = { lenses: ['accounting'], shown: shownFor(defaults), currentState: defaults, current: compute(defaults), onEdit: noop, onFixField: noop };
    const participant = renderToStaticMarkup(<GrantStrip view="participant" {...props} />);
    expect(participant).toContain('<button type="button" class="strip-part" aria-describedby="strip-part-hint">Exercise 2,000 at $25.00 · Mar 2, 2028</button>');
    expect(participant).toContain('<span class="pill accounting">');
    const admin = renderToStaticMarkup(<GrantStrip view="admin" {...props} />);
    expect(admin).toContain('<button type="button" class="pill accounting"');
  });
});

describe('after Apply (screen 4)', () => {
  const after = applyChanges(defaults, { 'plan.exercise.shares': 2083, 'plan.sale.date': '2029-05-01' });
  const note = appliedNote({ before: defaults, after, beforeResults: compute(defaults), afterResults: compute(after), view: 'participant' });

  it('says what was applied and what it cleared', () => {
    expect(note.lead).toBe('Applied 2 changes:');
    expect(note.items).toEqual(['Shares exercised 2,000 → 2,083', 'Sale date Apr 10, 2029 → May 1, 2029']);
    expect(note.cleared).toEqual(['Clears the blackout conflict']);
    const markup = renderToStaticMarkup(<AppliedNote view="participant" note={note} onUndo={noop} onEditAgain={noop} onDismiss={noop} />);
    expect(text(markup)).toBe(
      'Applied 2 changes: Shares exercised 2,000 → 2,083 · Sale date Apr 10, 2029 → May 1, 2029. Clears the blackout conflict. Undo Edit again ×',
    );
  });

  it('names the bands that moved: the Events row, Tax, Filings and Accounting', () => {
    expect(note.lenses).toEqual(['timeline', 'tax', 'filings', 'accounting']);
  });

  it('dots the closed lenses that moved, not the open ones', () => {
    const markup = renderToStaticMarkup(<LensBar view="participant" ui={defaults.ui} eventCount={0} changed={note.lenses} onToggle={noop} />);
    expect(markup.match(/lens-changed-dot/g)).toHaveLength(3); // Filings, Accounting and the legend
    expect(markup).toContain('aria-label="Filings, Something in this band changed. Open it to see what."');
    expect(markup).toContain('aria-label="Tax · in focus"');
    expect(text(markup)).toContain('band changed');
  });

  it('marks the open bands that moved as Updated', () => {
    const markup = renderToStaticMarkup(<Timeline view="participant" shown={shownFor(after)} dimmed={false} ui={after.ui} updated={note.lenses} />);
    expect(markup.match(/class="updated-tag"/g)).toHaveLength(2); // the Events row and Tax
  });
});
