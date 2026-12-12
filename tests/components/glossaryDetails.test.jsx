// Glossary entries in Details (CLAUDE.md 7.12.3, How It Works sheet 15): a
// linked term opens its entry, with a link back to the topic it came from.
// Opening one is a selection, so it isn't an Undo step, isn't saved in the
// link, and doesn't move the lens focus.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import content from '../../src/content/content.json';
import { DetailsPanel } from '../../src/components/DetailsPanel/DetailsPanel.jsx';
import { detailsFor, glossarySelection } from '../../src/components/DetailsPanel/details.js';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';
import { createStore, reduce } from '../../src/state/useAppState.js';
import { hashFor } from '../../src/state/urlSync.js';

const results = compute(defaults);
const open = (selection, view = 'participant', lenses = ['tax', 'filings']) => detailsFor(selection, defaults, results, view, lenses);

describe('the glossary selection', () => {
  it('names the term and the selection it was opened from', () => {
    expect(glossarySelection('Form 4', 'filings:form4Exercise')).toBe('glossary:Form 4@filings:form4Exercise');
    expect(glossarySelection('Form 4')).toBe('glossary:Form 4@');
  });

  it('keeps the first origin when one entry links to another', () => {
    const fromTopic = glossarySelection('Affiliate', 'tax:income');
    expect(glossarySelection('Rule 144', fromTopic)).toBe('glossary:Rule 144@tax:income');
  });
});

describe('a glossary entry in Details', () => {
  it('shows the term, its lens and its short definition', () => {
    const d = open(glossarySelection('Form 4'));
    expect(d).toMatchObject({
      lens: 'filings',
      eyebrow: 'Glossary · Filings',
      heading: 'Form 4',
      body: [content.glossary.terms['Form 4'].text],
      back: null,
      actions: [],
      rule: null,
    });
  });

  it('names every lens, the timeline included', () => {
    expect(open(glossarySelection('Cliff')).eyebrow).toBe('Glossary · Timeline');
    for (const term of Object.keys(content.glossary.terms)) {
      expect(open(glossarySelection(term)).eyebrow, term).toMatch(/^Glossary · \S/);
    }
  });

  it('links back to the topic it was opened from, by that topic\'s heading', () => {
    const d = open(glossarySelection('Spread', 'tax:income'));
    expect(d.back).toEqual({ selection: 'tax:income', label: 'Back to The withholding gap' });
  });

  it('links back to a spine marker too', () => {
    expect(open(glossarySelection('Cliff', 'spine:cliff')).back.selection).toBe('spine:cliff');
  });

  it('drops the back link when the topic is gone, such as a band now closed', () => {
    expect(open(glossarySelection('Spread', 'tax:income'), 'participant', ['filings']).back).toBeNull();
  });

  it('is null for a term the glossary lacks', () => {
    expect(open(glossarySelection('Not a term'))).toBeNull();
  });
});

describe('opening an entry (CLAUDE.md 7.12.3)', () => {
  const opened = [{ type: 'select', selection: 'tax:income' }, { type: 'select', selection: glossarySelection('Spread', 'tax:income') }].reduce(
    reduce,
    createStore(defaults),
  );

  it("isn't an Undo step and doesn't move the lens focus", () => {
    expect(opened.past).toEqual([]);
    expect(opened.state.ui.focus).toBe(defaults.ui.focus);
    expect(opened.state.ui.lenses).toEqual(defaults.ui.lenses);
  });

  it("isn't saved in the share link", () => {
    expect(hashFor(opened.state)).toBe(hashFor(defaults));
    const changed = applyChanges(opened.state, { 'grant.options': 5000 });
    expect(hashFor(changed)).toBe(hashFor(applyChanges(defaults, { 'grant.options': 5000 })));
  });
});

describe('links in Details text', () => {
  const details = {
    lens: 'tax',
    eyebrow: 'Selected · Tax · Mar 2, 2028',
    heading: 'The withholding gap',
    body: ['The [[Spread|spread]] is wages, reported with [[W-2 Box 12 code V|code V]].'],
    math: null,
    mathTitle: null,
    rule: null,
    source: null,
    commonMistake: 'the [[Cost basis]] is not the 1099-B basis.',
    facts: [],
    notModeled: null,
    actions: [],
    related: [],
  };
  const markup = renderToStaticMarkup(<DetailsPanel view="participant" dimmed={false} details={details} selection="tax:income" />);

  it('draws each link as an underlined button with its visible words as its name', () => {
    expect(markup).toContain('<button type="button" class="term-link">spread</button>');
    expect(markup).toContain('<button type="button" class="term-link">code V</button>');
    expect(markup).toContain('<button type="button" class="term-link">Cost basis</button>');
  });

  it('never shows the markup', () => {
    expect(markup).not.toMatch(/\[\[|\]\]/);
  });

  it('shows "Back to" on an entry opened from a topic', () => {
    const entry = open(glossarySelection('Spread', 'tax:income'));
    const page = renderToStaticMarkup(<DetailsPanel view="participant" dimmed={false} details={entry} selection={glossarySelection('Spread', 'tax:income')} />);
    expect(page).toContain('>Back to The withholding gap</button>');
  });
});
