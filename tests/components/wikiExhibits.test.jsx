// Form exhibits (CLAUDE.md 7.12.6): the sample W-2 is filled from the
// scenario's results, matches the section 8 figures, says "Sample, not a
// filing", and says why when there's no W-2 to show.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ArticleDialog } from '../../src/components/Wiki/ArticleDialog.jsx';
import { articleFor } from '../../src/components/Wiki/article.js';
import { exhibitFor, w2Exhibit } from '../../src/components/Wiki/exhibits.js';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const exhibit = (changes = {}, view = 'participant') => {
  const state = applyChanges(defaults, changes);
  return w2Exhibit(state, compute(state), view);
};
const amounts = (e) => Object.fromEntries(e.boxes.map((b) => [b.box, b.amount]));

const TERMINATION = { events: [{ id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' }], 'plan.exercise.date': '2027-12-01', 'plan.exercise.shares': 1666 };

describe('the sample W-2', () => {
  it('belongs to the W-2 article only', () => {
    const state = defaults;
    const results = compute(state);
    expect(exhibitFor('W-2 Box 12 code V', state, results, 'participant').kind).toBe('w2');
    expect(exhibitFor('Spread', state, results, 'participant')).toBeNull();
    expect(articleFor('Spread', state, results, 'participant').exhibit).toBeNull();
    expect(articleFor('W-2 Box 12 code V', state, results, 'participant').exhibit.kind).toBe('w2');
  });

  it('default: $30,000 in boxes 1, 3, 5 and 12 code V; $6,600, $1,860 and $435 withheld', () => {
    const e = exhibit();
    expect(amounts(e)).toEqual({ 1: '$30,000', 2: '$6,600', 3: '$30,000', 4: '$1,860', 5: '$30,000', 6: '$435', '12a': '$30,000' });
    expect(e.boxes.find((b) => b.box === '12a').code).toBe('V');
    expect(e.year).toBe('2028');
    expect(e.label).toBe('Sample Form W-2 for 2028, filled from this scenario');
    expect(e.stamp).toBe('Sample, not a filing');
  });

  it('termination, exercise Dec 1, 2027: $24,990 and $5,498 + $1,549 + $362', () => {
    const e = exhibit(TERMINATION);
    expect(amounts(e)).toMatchObject({ 1: '$24,990', 2: '$5,498', 4: '$1,549', 6: '$362', '12a': '$24,990' });
    expect(e.year).toBe('2027');
  });

  it('box 3 and box 4 add nothing once wages passed the Social Security wage base', () => {
    const e = exhibit({ 'settings.tax.underSSWageBase': false });
    expect(amounts(e)).toMatchObject({ 1: '$30,000', 3: 'Adds nothing', 4: 'Adds nothing', 5: '$30,000' });
    expect(e.boxes.find((b) => b.box === '3').callout).toContain('already passed the Social Security wage base');
  });

  it('box 6 includes Additional Medicare Tax and says so', () => {
    const e = exhibit({ 'settings.tax.additionalMedicare': true });
    expect(amounts(e)[6]).toBe('$705');
    expect(e.boxes.find((b) => b.box === '6').callout).toBe('Box 6 adds the $705 of Medicare tax withheld, which includes $270 of Additional Medicare Tax.');
  });

  it('labels rates from a projected year, and names the form edition', () => {
    expect(exhibit().projected).toBe('Withholding for 2028 uses rates projected from 2026.');
    expect(exhibit().edition).toMatch(/^Box titles follow the 2026 Form W-2\./);
    expect(exhibit().edition).toContain("the rest of the year's wages and withholding aren't modeled");
  });

  it('reads "Sample" for every name and identifier, and leaves the control number empty', () => {
    const e = exhibit();
    expect(e.identity.map((f) => f.box)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(e.identity.filter((f) => f.box !== 'd').every((f) => f.value === 'Sample')).toBe(true);
    expect(e.identity.find((f) => f.box === 'd').value).toBe('');
  });

  it('explains every filled box in the form\'s order', () => {
    const e = exhibit();
    expect(e.boxes.map((b) => b.box)).toEqual(['1', '2', '3', '4', '5', '6', '12a']);
    expect(e.boxes.map((b) => b.callout)[0]).toBe('Box 1 adds the $30,000 spread as wages.');
  });

  it('says why instead of an empty form', () => {
    expect(exhibit({ 'plan.exercise.enabled': false }).none).toMatch(/^No exercise is planned/);
    expect(exhibit({ 'holder.type': 'director' }).none).toMatch(/Form 1099-NEC instead\.$/);
    expect(exhibit({ 'holder.type': 'consultant' }).none).toMatch(/isn't an employee/);
    // A spread that crosses $1M isn't modeled: no number (section 4).
    const big = exhibit({ 'plan.exercise.fmv': 600 });
    expect(big.none).toMatch(/doesn't model this exercise's withholding/);
    expect(big.boxes).toBeUndefined();
    // An input error shows no numbers either.
    expect(exhibit({ 'plan.exercise.shares': 9000 }).none).toMatch(/error to fix first/);
  });

  it('is the same in both views', () => {
    expect(exhibit({}, 'admin')).toEqual(exhibit({}, 'participant'));
  });
});

describe('articles on the exercise when its withholding is not modeled', () => {
  it('Spread and W-2 show no number (section 4)', () => {
    const state = applyChanges(defaults, { 'plan.exercise.fmv': 600 });
    const results = compute(state);
    for (const term of ['Spread', 'W-2 Box 12 code V']) {
      const text = articleFor(term, state, results, 'participant').sections.find((s) => s.id === 'scenario').paragraphs.join(' ');
      expect(text, term).toMatch(/^The tool doesn't model this exercise's withholding/);
      expect(text, term).not.toMatch(/\$\d/);
    }
  });
});

describe('the exhibit in the article dialog', () => {
  const html = (changes = {}) => {
    const state = applyChanges(defaults, changes);
    const article = articleFor('W-2 Box 12 code V', state, compute(state), 'participant');
    return renderToStaticMarkup(<ArticleDialog view="participant" article={article} onClose={() => {}} onTerm={() => {}} />);
  };

  it('draws the form with its stamp, labeled, before the sources', () => {
    const out = html();
    expect(out).toContain('<h3 id="article-exhibit">Sample form</h3>');
    expect(out).toContain('aria-label="Sample Form W-2 for 2028, filled from this scenario"');
    expect(out).toContain('Sample, not a filing');
    expect(out).toContain('Form W-2 Wage and Tax Statement');
    expect(out.indexOf('article-exhibit')).toBeLessThan(out.indexOf('article-sources'));
    expect(out).toContain('<ol><li>Box 1 adds the $30,000 spread as wages.</li>');
    expect(out).not.toContain('[[');
  });

  it('cites the 2026 Form W-2 for its box titles', () => {
    expect(html()).toContain('href="https://www.irs.gov/pub/irs-pdf/fw2.pdf"');
  });

  it('shows the reason, not a form, for a director', () => {
    const out = html({ 'holder.type': 'director' });
    expect(out).toContain('class="exhibit-none"');
    expect(out).not.toContain('w2-form');
  });
});
